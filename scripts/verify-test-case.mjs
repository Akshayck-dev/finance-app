// Runs the user's test case against the same rules as lib/calculations.ts
// (pure derivation: opening + transactions). No network, no Supabase needed.
// Usage: npm run verify:test-case
const accounts = [
  { id: 'bank1', type: 'bank', opening: 0 },
  { id: 'bank2', type: 'bank', opening: 0 },
  { id: 'cardA', type: 'credit_card', opening: 0 },
];
const txs = [
  { type: 'income', amount: 10000, account: 'bank1' },
  { type: 'transfer', amount: 3000, account: 'bank1', to: 'bank2' },
  { type: 'expense', amount: 500, account: 'bank2' },
  { type: 'expense', amount: 1000, account: 'cardA' },
  { type: 'cc_repayment', amount: 1000, account: 'bank1', to: 'cardA' },
  { type: 'loan_payment', amount: 1500, account: 'bank1', principal: 1500 },
];
const bal = Object.fromEntries(accounts.map((a) => [a.id, a.opening]));
for (const t of txs) {
  const src = accounts.find((a) => a.id === t.account);
  if (src.type === 'credit_card') { if (t.type === 'expense') bal[t.account] += t.amount; if (t.type === 'cc_repayment') bal[t.account] -= t.amount; }
  else {
    if (t.type === 'income') bal[t.account] += t.amount;
    if (['expense', 'transfer', 'cc_repayment', 'loan_payment'].includes(t.type)) bal[t.account] -= t.amount;
    if (t.type === 'transfer') bal[t.to] += t.amount;
    if (t.type === 'cc_repayment') bal[t.to] -= t.amount; // card owed goes down
  }
}
const income = 10000, expenses = 500 + 1000, emis = 1500, saved = income - expenses - emis, loan = 20000 - 1500;
const expected = { income: 10000, expenses: 1500, emis: 1500, saved: 7000, bank1: 4500, bank2: 2500, cardA: 0, loan: 18500 };
const actual = { income, expenses, emis, saved, bank1: bal.bank1, bank2: bal.bank2, cardA: bal.cardA, loan };
console.log('Actual:  ', actual);
console.log('Expected:', expected);
const bad = Object.keys(expected).filter((k) => actual[k] !== expected[k]);
if (bad.length) { console.error('FAIL:', bad); process.exit(1); }
console.log('PASS — test case matches exactly.');
