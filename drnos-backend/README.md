# Dr No Comics - Backend API

A small Node.js + Express server with **one job**: take a finished order (or a standing-order cancellation) from the
front end, check it against the catalog CSV, and email it. **It stores nothing**: no database, no accounts, no customer data, no order history.
The emails are the only record of an order (Buck's requirement).

## Setup

Needs Node.js 20 or newer. No database.

```bash
cd drnos-backend
npm install
cp .env.example .env      # Windows Command Prompt: copy .env.example .env
npm run dev               # http://localhost:4000
```

Open http://localhost:4000/api/health: it should show `{"status":"ok","email":"test"}` (or `"real"`).
With `SMTP_HOST` empty (development), emails go to a free Ethereal test inbox, and the console prints a preview link
for each one. Nothing reaches a real mailbox.

At startup the console prints one `Email:` line, e.g. `Email: real mail via smtp.gmail.com:465 (login OK).` or a
plain reason such as `Email: Gmail refused the login. Check SMTP_USER and SMTP_PASS (must be an App Password).`

## Real email through Gmail

1. Turn on 2-Step Verification for the Gmail account (https://myaccount.google.com/security).
2. Create an App Password at https://myaccount.google.com/apppasswords. It is 16 characters and it is **not** the
   normal Gmail password.
3. In `.env`: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER` = the Gmail address,
   `SMTP_PASS` = the App Password (no spaces), `STORE_EMAIL` = the shop's inbox, `MAIL_FROM` optional.
4. `npm run test:email` sends one test email to `STORE_EMAIL` and prints `Test email sent to the shop inbox`.
5. `npm run dev`: the startup line must say `Email: real mail via smtp.gmail.com:465 (login OK).`

With `SMTP_HOST` set, the server refuses to start if `SMTP_USER`, `SMTP_PASS` or `STORE_EMAIL` is empty (it prints
the missing names only). Every order and cancellation goes to `STORE_EMAIL`, and a copy goes to the address the
customer typed. Gmail sends every email from the Gmail account itself; the shop email has Reply-To set to the
customer, so "Reply" in the shop's inbox answers the customer. Never commit `.env`.

## Settings (`.env`)

| Variable | What it is for |
|---|---|
| `PORT` | Port the API listens on (default 4000) |
| `FRONTEND_URL` | The only browser address allowed to call the API (CORS). Must match the front end exactly, default `http://localhost:3000` |
| `STORE_EMAIL` | Where orders and cancellations are emailed (the shop's inbox). Required when `SMTP_HOST` is set |
| `SMTP_HOST`, `SMTP_PORT` | The mail server. Gmail: `smtp.gmail.com`, `465`. Leave `SMTP_HOST` empty in development |
| `SMTP_USER`, `SMTP_PASS` | The Gmail address and its App Password. Required when `SMTP_HOST` is set |
| `MAIL_FROM` | (optional) Sender shown on the emails. Empty = `SMTP_USER` (Gmail rewrites any other From) |
| `CATALOG_FILE` | (optional) Path to the catalog CSV. Default: the first `.csv` in `data/` |

## The catalog

`data/NOV26_App.csv` (no header row; column 0 = SKU, 2 = title, 8 = price, `PI` or blank = price inquiry).
The front end reads this same file, and the server re-reads it whenever it changes, so a new month's catalog is just
a replaced file. Rows without a SKU or title are ignored; if a SKU appears twice, the last row wins.

## API

### GET /api/health
`{ "status": "ok", "email": "real" | "test" }`: `real` = Gmail/SMTP, `test` = Ethereal. No addresses.

### POST /api/orders
```json
{
  "email": "name@example.com",
  "name": "Optional Name",
  "items": [
    { "id": "1126AZ0486", "quantity": 2 },
    { "id": "1126DC0092", "quantity": 1, "standingOrder": true }
  ]
}
```
- `email` required (valid address). `name` optional, up to 100 characters.
- `items`: 1 to 100 lines. `id` is the SKU. `quantity` is a whole number of 1 or more; at most 99 of one SKU in total
  (repeated SKUs are merged).
- Title and price are **looked up in the CSV**. Anything the browser sends for them is ignored.
- `standingOrder` (optional, `true`/`false` only): "also order every next issue of this series" (a recurring order).
  The comic itself is still ordered now. The series and next issue are worked out from the **catalog title**
  (`src/services/series.js`), never taken from the browser. Two covers of the same series become one standing order.
  Rejected (`400`) if the item is not a numbered series issue (trades, books, one-shots...) or is the last issue of a
  limited series (`#5 (OF 5)`). At most 20 standing orders per order.
- Emails the shop (`STORE_EMAIL`, with Reply-To set to the customer), then emails the customer a copy. **Both emails
  list every comic ordered** and, if there are any, the standing orders: the shop's copy has a
  "STANDING ORDERS (add to pull list)" section and "(has standing orders)" in the subject; the customer's copy has
  "Your standing orders". Standing orders are **not stored**: the shop's inbox / pull list is the record.

Response `201`:
```json
{
  "reference": "DN-261106-7QK2",
  "receipt_sent": true,
  "items": [
    { "id": "1126AZ0486", "title": "ALANDAL HC", "quantity": 2, "unit_price": 29.99 },
    { "id": "1126DC0092", "title": "CATWOMAN #95 CVR D CHLOE BRAILSFORD CARD STOCK VAR", "quantity": 1, "unit_price": 4.99 }
  ],
  "standing_orders": [ { "series_title": "CATWOMAN", "series_key": "CATWOMAN", "starts_with_issue": 96 } ],
  "total": 64.97
}
```
- `unit_price: null` is a PI item. It is left out of `total` and the shop confirms the price by email.
- `standing_orders` is `[]` for a normal order. Standing orders are always for the standard cover (Cover A).
- `reference` is only a label printed in both emails. It is not stored, so it is not guaranteed unique forever.
- `receipt_sent: false` means the shop got the order but the customer's copy failed.

Errors are `{ "error": "message for the customer" }`:
`400` invalid input, an SKU not in the catalog, or a standing order on an item that cannot have one,
`429` more than 10 valid orders from one address in 15 minutes (only orders that pass validation and would send
email are counted), `502` the shop's email could not be sent (**nothing was ordered**, the customer should try again).

### POST /api/standing-orders/cancel
Cancels standing orders. They were never stored, so cancelling **only sends emails**: the shop (`STORE_EMAIL`,
Reply-To = customer) is asked to remove the series from the customer's pull list, then the customer gets a copy.
```json
{ "email": "name@example.com", "name": "Optional Name", "series": [ { "seriesKey": "CATWOMAN", "seriesTitle": "CATWOMAN" } ] }
```
- `email` and `name`: same rules as orders.
- `series`: 1 to 20 entries, from the copy kept in the customer's browser. `seriesKey` and `seriesTitle` are required
  strings of at most 120 characters; line breaks are replaced with spaces. Duplicates are merged by `seriesKey`
  (compared in upper case, spaces collapsed). They cannot be checked against the CSV (SKUs change every month), so the
  shop reads the request before acting on it; all text is escaped in the emails.

Response `201`:
```json
{
  "reference": "DN-C-261115-7QK2",
  "receipt_sent": true,
  "cancelled": [ { "series_key": "CATWOMAN", "series_title": "CATWOMAN" } ]
}
```
Errors: `400` invalid input, `429` more than 10 valid cancellations from one address in 15 minutes (its own counter,
separate from orders), `502` the shop's email could not be sent (**nothing was cancelled**, try again).

Every error message is written to be shown to the customer directly.

## Test

With the server running (development setup, `SMTP_HOST` empty), in a second terminal:
```bash
npm run test:smoke
```
It places test orders and cancellations, so it stops if `/api/health` says `"email":"real"`. Add `--real` only if you
really want to email the shop: `node scripts/smoke-test.js --real`.

Real email: `npm run test:email` logs in and sends one test email to `STORE_EMAIL` only.

The series parser (no server needed): `npm run test:series`.

## Privacy notes
- The server logs only the order/cancellation reference and the counts (items, standing orders), never the
  customer's email or name. Mail errors are logged as an error code only (e.g. `EAUTH 535`), because a mail
  server's message can contain an address. SMTP settings are never logged.
- The mail provider and the shop's inbox will of course hold the emails.
