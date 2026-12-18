# End-to-end tests (Playwright)

Realistic tests of each team's work, from `docs/use-cases.md`. They need the server running (API at
`http://localhost:3001/api/v1`) and the app at `http://localhost:5173`.

Every run adds records (accounts, suppliers, orders, invoices, stock) to the database the server uses. Nothing is
deleted.

## Run everything

```bash
npm run test:e2e
```

To run one folder together with everything it depends on, name its project:

```bash
npm run test:e2e -- --project "10 goods in"
```

## Run the folders one by one

With `--no-deps` Playwright runs only what you name, so run them in this order. The setup files are needed too: they
sign in, create the test accounts (with their saved sign-ins in `e2e/.auth/`) and the test products.

```bash
npm run test:e2e -- e2e/auth.setup.ts --no-deps          # 1 Super Admin sign-in
npm run test:e2e -- e2e/accounts.setup.ts --no-deps      # 2 test accounts, roles, approvals on
npm run test:e2e -- e2e/super-admin --no-deps            # 3
npm run test:e2e -- e2e/system-admin --no-deps           # 6 (needs only 3)
npm run test:e2e -- e2e/master-data.setup.ts --no-deps   # 4 test products and customers
npm run test:e2e -- e2e/quotations --no-deps             # 5 sales, sales manager, finance
npm run test:e2e -- e2e/invoices --no-deps               # 7
npm run test:e2e -- e2e/warehouse --no-deps              # 8 (builds on the invoices)
npm run test:e2e -- e2e/procurement --no-deps            # 9
npm run test:e2e -- e2e/goods-in --no-deps               # 10
```

The numbers are the project names in `playwright.config.ts`. Procurement and goods in need only master data (step 4),
so they can run any time after it; goods in makes its orders through the API, so procurement's screens are tested
first by convention, not need.

`E2E_SLOWMO=0` before the command runs at full speed (the default slows each step down so it can be watched).
