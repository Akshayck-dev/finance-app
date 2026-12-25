import { NextResponse } from 'next/server';
import { generateDueRecurring } from '../../../../lib/generate-recurring';
export const dynamic = 'force-dynamic';
export async function POST() {
  const result = await generateDueRecurring();
  return NextResponse.json(result);
}
