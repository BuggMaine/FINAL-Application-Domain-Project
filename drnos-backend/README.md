# Dr No Comics - Backend API

A small Node.js + Express server with **one job**: take a finished order from the front end, check it against the
catalog CSV, and email it. **It stores nothing**: no database, no accounts, no customer data, no order history.
The emails are the only record of an order (Buck's requirement).

## Setup

Needs Node.js 20 or newer. No database.

```bash
cd drnos-backend
npm install
cp .env.example .env      # Windows Command Prompt: copy .env.example .env
npm run dev               # http://localhost:4000
```

Open http://localhost:4000/api/health: it should show `{"status":"ok"}`.
With `SMTP_HOST` empty (development), emails go to a free Ethereal test inbox, and the console prints a preview link
for each one. Nothing reaches a real mailbox.

## Settings (`.env`)

| Variable | What it is for |
|---|---|
| `PORT` | Port the API listens on (default 4000) |
| `FRONTEND_URL` | The only browser address allowed to call the API (CORS). Must match the front end exactly, default `http://localhost:3000` |
| `STORE_EMAIL` | Where orders are emailed (the shop's inbox). Required when `SMTP_HOST` is set |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | A real mail server. Leave `SMTP_HOST` empty in development |
| `MAIL_FROM` | Sender shown on the emails, e.g. `"Dr No Comics <orders@drnos.com>"` |
| `CATALOG_FILE` | (optional) Path to the catalog CSV. Default: the newest `.csv` in the website's `public/Catalogs/` folder, else in `data/` |

## The catalog

The catalog is the CSV the website shows (the newest `.csv` in the project's `public/Catalogs/` folder). No header row; column 0 = SKU,
1 = title, 9 = price, `PI` or blank = price inquiry (the full column list is in `app/data/catalog.ts`).
The server re-reads the file whenever it changes. Rows without a SKU or title are ignored; if a SKU appears twice, the last row wins.

> This Node server is for development on your own computer. On Buck's website orders are sent by `php/orders.php` (see `php/DEPLOY.md`).

## API

### GET /api/health
`{ "status": "ok" }`

### POST /api/orders
```json
{ "email": "name@example.com", "name": "Optional Name", "items": [ { "id": "1126AZ0486", "quantity": 2 } ] }
```
- `email` required (valid address). `name` optional, up to 100 characters.
- `items`: 1 to 100 lines. `id` is the SKU. `quantity` is a whole number of 1 or more; at most 99 of one SKU in total
  (repeated SKUs are merged).
- Title and price are **looked up in the CSV**. Anything the browser sends for them is ignored.
- Emails the shop (`STORE_EMAIL`, with Reply-To set to the customer), then emails the customer a copy.

Response `201`:
```json
{
  "reference": "DN-261106-7QK2",
  "receipt_sent": true,
  "items": [ { "id": "1126AZ0486", "title": "ALANDAL HC", "quantity": 2, "unit_price": 29.99 } ],
  "total": 59.98
}
```
- `unit_price: null` is a PI item. It is left out of `total` and the shop confirms the price by email.
- `reference` is only a label printed in both emails. It is not stored, so it is not guaranteed unique forever.
- `receipt_sent: false` means the shop got the order but the customer's copy failed.

Errors are `{ "error": "message for the customer" }`:
`400` invalid input or an SKU not in the catalog, `429` more than 10 orders from one address in 15 minutes,
`502` the shop's email could not be sent (**nothing was ordered**, the customer should try again).

Every error message is written to be shown to the customer directly.

## Test

With the server running (development setup), in a second terminal:
```bash
npm run test:smoke
```

## Privacy notes
- The server logs only the order reference and item count, never the customer's email or name.
- The mail provider and the shop's inbox will of course hold the emails.
