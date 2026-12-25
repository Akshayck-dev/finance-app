import { NextResponse } from 'next/server';
import { getUser } from '../../../lib/supabase/server';
import { buildAccountsCsv, buildTransactionsCsv } from '../../../lib/csv';

// GET /api/export?type=transactions&from=YYYY-MM-DD&to=YYYY-MM-DD
// GET /api/export?type=accounts
// Authenticated via Supabase session cookies; RLS limits rows to the caller.
export async function GET(req: Request) {
  const { supabase, user } = await getUser();
  if (!supabase || !user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const url = new URL(req.url);
  const type = url.searchParams.get('type') || 'transactions';
  const from = url.searchParams.get('from') || '2000-01-01';
  const to = url.searchParams.get('to') || '2999-12-31';
  const [a, c, l] = await Promise.all([
    supabase.from('accounts').select('*').eq('user_id', user.id),
    supabase.from('categories').select('*').eq('user_id', user.id),
    supabase.from('loans').select('*').eq('user_id', user.id),
  ]);
  const accounts = (a.data ?? []) as any[];
  const categories = (c.data ?? []) as any[];
  const loans = (l.data ?? []) as any[];
  const { data: profile } = await supabase.from('profiles').select('main_currency').eq('id', user.id).single();
  const mainCurrency = (profile as any)?.main_currency || 'INR';

  if (type === 'accounts') {
    const { data: txs } = await supabase.from('transactions').select('*').eq('user_id', user.id);
    const csv = buildAccountsCsv(accounts, (txs ?? []) as any[]);
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="personal-finance-accounts.csv"` } });
  }
  const { data: txs, error } = await supabase.from('transactions').select('*').eq('user_id', user.id).gte('date', from).lte('date', to).order('date', { ascending: true }).limit(5000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const csv = buildTransactionsCsv((txs ?? []) as any[], accounts, categories, loans, mainCurrency);
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="personal-finance-transactions-${from}-to-${to}.csv"` } });
}
