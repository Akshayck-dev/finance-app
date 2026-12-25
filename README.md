# Personal Finance — Phase 3

Mobile-first personal finance PWA for iPhone. Next.js + TypeScript + Tailwind + Supabase.
Main currency: **INR (₹)** — changeable in Settings (12 currencies). App name: **Personal Finance** (easy to change in `public/manifest.webmanifest` and `app/layout.tsx`).

> **No real bank/card names or balances are in this code.** Only test labels: Bank 1, Bank 2, Card A, Test Loan. Never enter full card numbers, CVVs, PINs or bank logins — the app never asks for them, and there is no column for them in the database.

## What is Phase 1 / 2 / 3

- **Phase 1 (built):** Supabase Auth (sign up, log in, log out, reset password, delete account), accounts (cash / bank / wallet / credit card, debit card linked to its bank account), categories (16 defaults), transactions (income, expense, transfer, credit-card repayment, refund — all editable, deletable, searchable, filterable), Home, monthly Reports, Quick Add with number keypad, Settings (profile, main currency, dark mode), PWA for iPhone Home Screen.
- **Phase 2 (this zip — built and tested):** Loans/EMIs UI, multi-currency, CSV export, plus the Phase 1 gaps. Loans screen with paid-so-far, remaining balance, instalments left and progress; “Mark EMI as paid” creates the matching `loan_payment` transaction with a principal/interest split; receiving a loan is not income. Every account can have its own currency; Quick Add, the transaction edit form and EMI payments all take an editable exchange rate, and the converted `amount_main` is frozen at entry — changing rates later never rewrites old reports. CSV export (Settings, or `GET /api/export`) for transactions (date-range filter) and an accounts summary. Category editor (add/rename/icon/color/archive) and account edit/archive are now in the UI.
- **Phase 3 (this zip — built and tested):** Recurring transactions, budgets, bill reminders. Recurring rules (income, expense, transfer, card repayment, loan EMI) generate one transaction per due date, idempotently, when you open Home — plus a manual “Generate due now” button. Monthly budgets per category with spent-vs-limit, % used and over/near-limit warnings, in Home and Reports. A Bills screen combining card bills, loan EMIs and your own bill reminders, with Mark as paid / Snooze / Dismiss per occurrence.

## Calculation rules (in `lib/calculations.ts` — one shared lib, used everywhere)

- Card purchase = expense on purchase date, increases amount owed.
- Card repayment is **not** an expense. It reduces bank balance and amount owed.
- Transfer between your own accounts is **not** income or expense.
- Card interest, bank fees, transfer fees **are** expenses (category: Fees).
- Receiving a loan is **not** income.
- Loan/EMI payments are separate from everyday expenses, split principal/interest when known.
- An instalment purchase counts the full purchase once; instalments are never counted again.
- Saved this month = income − expenses − loan/EMI payments. Savings rate = saved ÷ income; with zero income it shows “—”.
- Balances are **derived** from opening balance + transactions. Editing/deleting a transaction recalculates everything.

## Test case — verified ✅ (re-run after Phase 3)

Start: Bank 1 = 0, Bank 2 = 0, Card A owes 0, Loan = 20,000.
1. Salary 10,000 into Bank 1
2. Transfer 3,000 Bank 1 → Bank 2
3. Groceries 500 from Bank 2
4. Shopping 1,000 on Card A
5. Repay Card A 1,000 from Bank 1
6. Loan EMI 1,500 from Bank 1 (all principal)

**Expected and verified:** income 10,000; expenses 1,500; EMIs 1,500; saved 7,000; Bank 1 = 4,500; Bank 2 = 2,500; Card A owes 0; Loan = 18,500.

Run it yourself: `npm run verify:test-case` and `npm test` (Vitest, `lib/calculations.test.ts` + `lib/csv.test.ts` + `lib/recurring.test.ts` + `lib/bills.test.ts`).

Phase 2 tests (`npm test`, 8 tests at the time):
- EMI split: EMI 1,500 = 1,200 principal + 300 interest → loan drops by 1,200 only (20,000 → 18,800), EMI total still 1,500, 13 instalments left.
- Loan received: receiving ₹20,000 adds ₹0 to income and does not double the amount owed.
- Multi-currency: $10 at rate 83 = ₹830 frozen; a later rate of 90 would only affect new transactions.
- CSV: headers, one row per transaction, original + rate + frozen main amount, principal/interest columns, quoted-note escaping, accounts summary with derived balances and card available credit.

Phase 3 tests added (`npm test`, 22 tests total, all passing):
- Recurring: monthly rule from 1 Nov generates 1 Nov + 1 Dec by 15 Dec; generating twice creates zero duplicates; paused rules generate nothing; skipped dates are never generated; monthly advance clamps 31 Jan → 28 Feb.
- Budgets: ₹1,000 groceries budget, ₹500 spent = 50% / ₹500 remaining; ₹100 refund → ₹400 spent; transfers, card repayments and EMIs ignored; card purchases count; 90% = near, over 100% = over.
- Bills: card bill due in 3 days shows due_soon and is cleared by a repayment in that month (the unpaid November occurrence correctly stays overdue); custom bill cleared by its linked payment; snooze moves the due date; dismiss hides that occurrence only; overdue loan EMI cleared by a loan_payment in that month.
- Recurring month attribution: a monthly ₹500 expense generated for Nov and Dec counts ₹500 in each month, not double in one.

You can also load the same example in the app: **Settings → Load test example**. It is clearly labelled “Test example” and you can delete it.

## How Phase 2 works

- **Loans:** Loans screen lists every loan with a progress bar. Open a loan to see paid-so-far (principal), interest paid, remaining, instalments left, and its payment history. “Mark EMI as paid” records a `loan_payment` from the loan's payment account; principal reduces the loan, interest does not. Editing or deleting an EMI payment recalculates the loan balance. Adding a loan can also record “money received” — that creates a `loan_received` transaction that credits the chosen account, is **not** counted as income, and does not increase the amount owed (the original amount is what is owed; a top-up is done by editing the loan's original amount). `loans.remaining_balance` in the database is a cached copy of the derived value (original − principal paid) — the app always derives it from transactions.
- **Multi-currency:** Main currency in Settings (INR, USD, EUR, GBP, AED, SGD, AUD, CAD, JPY, CHF, CNY, SAR). Each account has its own currency (Accounts → Edit). When a transaction's currency differs from the main currency, enter the rate (e.g. 1 USD = 83 INR); the app shows the converted amount before saving and freezes `amount_main` on the transaction. Home, Reports and the transaction list all show amounts in the main currency, with the original amount + rate shown underneath when they differ. There is no live exchange-rate feed — rates are entered by you, which is also why old reports can never change.
- **CSV export:** Settings → CSV export, pick a date range, download transactions CSV (date, type, category, account, to-account, loan, original amount, currency, exchange rate, amount in main currency, principal, interest, note) or the accounts summary CSV. Also available as `GET /api/export?type=transactions&from=2026-12-01&to=2026-12-31` (logged-in only, max 5,000 rows).
- **Categories & accounts:** Settings → Categories now has add / rename / icon / colour / archive. Accounts → Edit / Archive on every account; archived accounts keep their history but are hidden from Quick Add and new transactions.

## How Phase 3 works

- **Recurring transactions:** Recurring screen — create income, expense, transfer, card repayment or loan EMI rules with amount (currency + editable rate, frozen per instance), category/account, frequency (daily / weekly / monthly / yearly), start date and optional end date. Due instances are generated when you open Home (server-side, via `lib/generate-recurring.ts`) and by the “Generate due now” button (`POST /api/recurring/generate`). Generation is idempotent two ways: the planner (`lib/recurring.ts`) skips due dates that already have an instance, and the database enforces a unique index on `(user_id, recurring_id, recurring_due_date)` — generating twice can never duplicate a transaction. Pause stops future instances; “Skip next” adds that date to the skipped list and moves the next due date past it, so it is never created later. Deleting a rule keeps the transactions it already generated. Recurring expenses count as expenses in the month they fall due, using the same calculation lib as everything else. There is no background cron — generation happens on login/Home load. (Optional: a Vercel Cron hitting `POST /api/recurring/generate` would do the same for users who rarely open the app; it is not required and not configured.)
- **Budgets:** Budgets screen (month picker, same as Reports) — set/edit/delete a monthly limit per category in your main currency, or copy last month’s budgets. Spent uses the same rules as Reports: card purchases count, transfers and card repayments do not, refunds reduce spending, loan/EMI payments are separate and do not count toward everyday budgets. Home shows budgets that are near (80%+) or over their limit; Reports has a Budgets vs actual section for the selected month.
- **Bills:** Bills screen — one list built from credit-card due dates (amount owed), loan EMI due dates, and your own bill reminders (expense, card bill or loan EMI; monthly or one-off; currency + rate). Each instance shows due in X days / overdue. “Mark as paid” creates the matching transaction (expense, `cc_repayment` from the bank account you pick, or `loan_payment` with a principal/interest split for EMIs) and clears that instance — a paid instance is detected by the matching transaction in that month. “Snooze 7 days” moves that occurrence; “Dismiss” hides that occurrence only. Neither deletes the recurring bill. Card/loan bills are derived, not stored — set the due day on the card (Accounts) or loan (Loans) and they appear automatically.

## Step-by-step: put it online (non-developer version)

### 1. Create a free Supabase project (about 5 minutes)
1. Go to https://supabase.com and sign up / log in (use Google if you like).
2. **New project** → name it `personal-finance` → set a database password (save it somewhere safe) → pick the closest region → Create.
3. Wait for it to finish, then in the left menu go to **SQL Editor → New query**.
4. Open the file `supabase/migrations/001_init.sql` from this project, copy all of it, paste it into the SQL Editor, and press **Run**. It should say “Success. No rows returned.” Then do the same with `supabase/migrations/002_phase2_indexes.sql` and `supabase/migrations/003_phase3.sql` (indexes + recurring/bill columns — safe to run after 001, safe to re-run).
5. In the left menu go to **Project Settings → API**. Copy two things:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **anon / public key** (a long string starting `eyJ…`)
6. In **Authentication → Providers → Email**, make sure Email is enabled. (Password sign-up is on by default.)

### 2. Deploy to Vercel (about 5 minutes)
1. Put this folder in a GitHub repo (GitHub → New repository → upload these files, or `git push` if you use the terminal).
2. Go to https://vercel.com, sign up / log in, **Add New → Project → Import** your repo.
3. When it asks for **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Project URL from step 1
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your anon key from step 1
4. Press **Deploy**. When it finishes, Vercel gives you a link like `https://personal-finance.vercel.app`. Open it — you should see the login page.

### 3. Install on your iPhone (about 1 minute)
1. On your iPhone, open the Vercel link in **Safari** (not Chrome).
2. Tap **Share** (the square with an arrow) → **Add to Home Screen** → **Add**.
3. Tap the new **Personal Finance** icon on your Home Screen. It opens full-screen, like a real app.
4. Sign up with your email, then log in. Add your accounts in **Accounts**, then use the big **+** button to add expenses.

### If login fails
- **“Supabase is not configured” / setup page:** the two environment variables are missing or have a typo. In Vercel: Project → Settings → Environment Variables → check them, then **Deployments → Redeploy**.
- **“Invalid login credentials”:** the email/password are wrong, or the account was never confirmed. Try **Forgot password?** on the login page, or sign up again with the same email.
- **“Email not confirmed”:** check your inbox/spam for the Supabase confirmation email. (You can turn off email confirmation in Supabase → Authentication → Providers → Email → Confirm email, for testing.)
- **“Failed to fetch” / blank page after login:** the SQL migrations in step 1 probably did not run. Re-run `001_init.sql`, `002_phase2_indexes.sql` and `003_phase3.sql` in the SQL Editor and check for errors.
- **Delete account button says the Auth user remains:** your data is deleted, but deleting the login itself needs a service-role key. Add `SUPABASE_SERVICE_ROLE_KEY` in Vercel (Supabase → Settings → API → service_role key — keep it secret, never put it in the code), or delete the user manually in Supabase → Authentication → Users.

## Run it on your computer (optional)

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL + anon key
npm run dev                  # open http://localhost:3000
npm run build                # production build check
npm test                     # unit tests (test case above)
npm run verify:test-case     # plain-Node check of the same test case
```

## Files

- `app/` — Home (recurring generation on load, budgets widget, upcoming bills), Accounts (edit/archive), Transactions (+ edit page), Reports (budgets vs actual), Loans (list + detail + EMI payment), Bills, Budgets, Recurring, Settings (currency, categories, CSV export), login/signup/reset, auth callback, delete-account + CSV export + recurring-generate APIs
- `components/` — bottom nav (6 items; Bills/Budgets/Recurring are linked from Home and Settings), Quick Add, transaction list, account/category/loan/EMI/export forms, plus RecurringForm, BudgetForm/BudgetsClient, BillReminderForm/BillPayForm/BillsClient, GenerateDueButton
- `lib/calculations.ts` — all money math, one place (incl. `deriveLoanStats`, `budgetStatuses`)
- `lib/recurring.ts` — pure recurring engine: due dates, idempotent generation planner (`lib/recurring.test.ts`)
- `lib/bills.ts` — pure bill-instance builder: card bills, loan EMIs, custom reminders, snooze/dismiss (`lib/bills.test.ts`)
- `lib/generate-recurring.ts` — server-side generation on Home load / API route
- `lib/csv.ts` — CSV builders for transactions + accounts summary
- `lib/supabase/` — browser + server clients (`@supabase/ssr`), `middleware.ts` protects app routes
- `supabase/migrations/001_init.sql` + `002_phase2_indexes.sql` + `003_phase3.sql` — full schema + RLS for Phases 1–3
- `scripts/verify-test-case.mjs` — the test case, runnable without Supabase
