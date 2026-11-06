# Front end + back end merge

Based on Buck's latest requirement: **nothing from customers is saved on the server**. Customers type their email
again at every order. This replaces the earlier zip (the one with accounts, passwords and order history): do not use that one.

## How it works
1. The existing pages and Reese's CSV feed (`app/api/catalog/route.ts`) are unchanged. Catalog, search results and featured items still come from the CSV.
2. "Add to Cart" now really adds to a cart (it used to only `console.log`). The top strip shows Items / Qty / Total. The cart icon opens `/cart`.
3. `/cart` asks for the customer's email (required) and name (optional), and "Complete Order" sends the cart to the back end.
4. The back end re-prices every item from the CSV, emails the order to the shop (`STORE_EMAIL`), emails a copy to the customer, and returns a reference like `DN-261106-7QK2`. It writes nothing.

The cart is kept only in the customer's own browser (localStorage) so it survives a reload, and is emptied after the order. The email and name typed at checkout are never stored, not even in the browser.

## Files
**New:** `app/cart/page.tsx`, `app/context/AppContext.tsx`, `app/lib/api.ts`, `.env.local.example`
**Changed:** `app/layout.tsx` (wraps the app in the cart provider), `app/mainMenu/page.tsx` and `app/product/[id]/page.tsx` (cart wiring only), `.gitignore` (so `.env.local.example` can be committed)
**Back end (`drnos-backend/`):** rewritten as a small email-only server: `src/app.js`, `src/server.js`, `src/routes/orders.js`, `src/services/catalogFile.js`, `src/services/emailService.js`, `src/utils/rateLimit.js`, `src/utils/validation.js`, `scripts/smoke-test.js`, `package.json`, `package-lock.json`, `.env.example`, `README.md`

**Delete these from `drnos-backend/`** (they are the database, accounts and admin code, which Buck's rule makes unnecessary; they stay in Git history if you ever need them):
`db/` (whole folder), `src/config/`, `src/middleware/`, `src/routes/auth.js`, `src/routes/comics.js`, `src/routes/adminComics.js`, `src/routes/adminOrders.js`, `src/services/importService.js`, `src/utils/catalogQuery.js`, `src/utils/comicInput.js`, `src/utils/orderItems.js`, `scripts/setup-db.js`, `scripts/seed-admin.js`, `scripts/import-csv.js`

## Run it
```bash
# terminal 1: back end
cd drnos-backend && npm install && cp .env.example .env && npm run dev      # http://localhost:4000
# terminal 2: front end (repository root)
cp .env.local.example .env.local && npm install && npm run dev              # http://localhost:3000
```

## Tested
Back end smoke test: 18 passed, 0 failed (validation, price taken from the CSV not the browser, PI items, repeated items merged, no login route exists). Emails were captured on a local test mail server: the shop's copy has Reply-To set to the customer and lists PI items; the customer's copy goes to the customer only. If the shop email fails the customer gets "Nothing was ordered, please try again". Front end `next build` succeeds, and a phone-size browser run went landing page, menu, add to cart (menu and product page), cart, reload, complete order, cart emptied, no email left in the browser.
Not tested: a real mail server (only a local test one), and the app deployed online.

## Things to know / decide
1. **Landing page email.** The first page still asks for an email, but nothing uses it now (checkout asks again). Reese may want to remove that field, or reword the page.
2. **PI items show `$0.00`** on the existing pages, because the CSV feed turns "PI" into 0. The emails say "Price to be confirmed". A small fix in the CSV route (return `null` for PI) plus showing "Price to be confirmed" would solve it. I left Reese's code alone.
3. **You need a real mail account** before going live (`SMTP_*`, `MAIL_FROM`) and the shop's address in `STORE_EMAIL`. Ask Buck which address should receive orders.
4. **Abuse:** the order route emails whatever address is typed in, so it allows 10 orders per 15 minutes per IP. If it is hosted behind a proxy, the IP seen may be the proxy's: tell me and I'll adjust.
5. **Hosting:** the front end reads `drnos-backend/data/*.csv` from disk, so both folders have to be deployed together (or the front end given its own copy of the file). Set `NEXT_PUBLIC_API_URL` and `FRONTEND_URL` for wherever each runs.
6. **Requirements:** this drops order history, accounts, reorder and recurring orders. Get Buck's answer in writing (copy Professor Murphy) so the documents match.
