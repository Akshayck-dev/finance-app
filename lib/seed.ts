// "Load test example" — demo/test data only, clearly labelled, deletable.
// Bank 1 = 0, Bank 2 = 0, Card A owes 0, Loan = 20,000 (schema; EMI is a loan_payment tx).
// Run from Settings. Uses the same calculation rules as the app.
export const TEST_EXAMPLE = {
  accounts: [
    { name: 'Bank 1', type: 'bank', currency: 'INR', opening_balance: 0 },
    { name: 'Bank 2', type: 'bank', currency: 'INR', opening_balance: 0 },
    { name: 'Card A', type: 'credit_card', currency: 'INR', opening_balance: 0, credit_limit: 50000 },
  ],
  loan: { name: 'Test Loan', lender: 'Test Bank', original_amount: 20000, remaining_balance: 20000, monthly_emi: 1500 },
  transactions: [
    { type: 'income', amount: 10000, category: 'Salary', note: 'Test example — Salary' },
    { type: 'transfer', amount: 3000, note: 'Test example — transfer' },
    { type: 'expense', amount: 500, category: 'Groceries', note: 'Test example — Groceries' },
    { type: 'expense', amount: 1000, category: 'Shopping', note: 'Test example — Shopping on Card A' },
    { type: 'cc_repayment', amount: 1000, note: 'Test example — repay Card A' },
    { type: 'loan_payment', amount: 1500, note: 'Test example — Loan EMI (all principal)' },
  ],
};
