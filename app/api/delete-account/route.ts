import { NextResponse } from 'next/server';
import { createClient } from '../../../lib/supabase/server';
import { createClient as createAdmin } from '@supabase/supabase-js';
export async function POST() {
  const { supabase, user } = await (await import('../../../lib/supabase/server')).getUser();
  if (!supabase || !user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  // Delete the user's rows first (RLS allows it; also covered by ON DELETE CASCADE from auth.users).
  for (const t of ['transactions', 'budgets', 'recurring_transactions', 'bill_reminders', 'loans', 'accounts', 'categories', 'profiles']) {
    await supabase.from(t).delete().eq('user_id', user.id);
  }
  await supabase.from('profiles').delete().eq('id', user.id);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && service) {
    const admin = createAdmin(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  // Without a service-role key the Auth user remains in Supabase Auth (data is gone);
  // the user can also delete it in Supabase Dashboard > Authentication > Users.
  return NextResponse.json({ ok: true, authUserDeleted: Boolean(service) });
}
