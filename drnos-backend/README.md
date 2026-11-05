# Dr No Comics - Backend API

Backend for the Dr No Comics ordering website: Node.js, Express and PostgreSQL.
The frontend (Next.js + Tailwind) is a separate project that calls this API.

What the API does:

- Customers register, log in, browse and search the comic catalog, and place orders.
- There is **no payment**. After an order is saved, the customer gets a confirmation email, and the
  shop contacts the customer **by email** about the order.
- One admin (the shop owner) manages the catalog (add, edit, hide, CSV import) and the orders.

Contents: [Setup](#setup-from-zero) · [Environment variables](#environment-variables) ·
[npm scripts](#npm-scripts) · [How the API works](#how-the-api-works) · [Route list](#route-list) ·
[Routes in detail](#routes-in-detail) · [Frontend notes](#notes-for-the-frontend) ·
[Troubleshooting](#troubleshooting)

---

## Setup from zero

### 1. Install the tools

- **Node.js 20 or newer**: https://nodejs.org (check with `node -v`)
- **PostgreSQL** (version 14 or newer is fine): https://www.postgresql.org/download/
  During installation you choose a password for the `postgres` user. Remember it.

### 2. Get the code and install packages

```bash
git clone <repository-url> drnos-backend
cd drnos-backend
npm install
```

### 3. Create the database

Create an empty database called `drnos`. Use one of these:

- **pgAdmin**: right-click *Databases* > *Create* > *Database...*, name it `drnos`, then save.
- **psql**:
  ```bash
  psql -U postgres -c "CREATE DATABASE drnos;"
  ```

### 4. Create the `.env` file

```bash
cp .env.example .env        # macOS / Linux / Git Bash
copy .env.example .env      # Windows Command Prompt
```

Open `.env` and set at least:

- `DATABASE_URL`: put your PostgreSQL password in place of `YOUR_PASSWORD`.
- `JWT_SECRET`: a long random string. Generate one with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: the shop owner's login.

Leave `SMTP_HOST` empty during development (see [Order emails](#order-emails)).
See [Environment variables](#environment-variables) for every setting.
**Never commit `.env`**; it is already listed in `.gitignore`.

### 5. Create the tables, the admin and the catalog

```bash
npm run db:setup      # creates all tables and indexes (db/schema.sql)
npm run seed:admin    # creates the admin account from ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD
npm run import:csv    # loads data/NOV26_App.csv into the catalog
```

Expected output of the import:

```
Added:   2128
Updated: 0
Skipped: 6
  row 850: missing title
  row 1012: missing SKU
  ...
```

All three commands are safe to run again:

- Re-running `db:setup` does not touch existing tables.
- Re-running `seed:admin` updates the admin's password.
- Re-running `import:csv` updates existing comics instead of creating duplicates.

### 6. Start the server

```bash
npm run dev     # development: restarts automatically when code changes
npm start       # plain node
```

```
Dr No Comics API running on http://localhost:4000
```

Check it: open http://localhost:4000/api/health in a browser. It should show `{"status":"ok"}`.

### 7. (Optional) Run the smoke test

With the server running, run this in a second terminal:

```bash
npm run test:smoke
```

It runs the whole flow: register, login, browse, search, order, my orders, admin catalog, admin
orders and CSV import. It ends with `55 passed, 0 failed`. It only uses its own test data
(`smoke-...@example.com`, SKUs starting with `SMOKE-`) and removes it again afterwards.

---

## Environment variables

All of these are in `.env.example`.

| Variable | Example | What it is for |
|---|---|---|
| `PORT` | `4000` | Port the API listens on |
| `DATABASE_URL` | `postgresql://postgres:YOUR_PASSWORD@localhost:5432/drnos` | PostgreSQL connection: `postgresql://USER:PASSWORD@HOST:PORT/DATABASE` |
| `JWT_SECRET` | *(long random string)* | Secret used to sign login tokens. Required, the server will not start without it. Changing it logs everybody out. |
| `JWT_EXPIRES_IN` | `7d` | How long a login token is valid (`7d`, `12h`, ...) |
| `ADMIN_NAME` | `Dr No Admin` | Admin's display name (used by `npm run seed:admin`) |
| `ADMIN_EMAIL` | `admin@drnos.com` | Admin's login email (used by `seed:admin` and the CSV import) |
| `ADMIN_PASSWORD` | `ChangeMe123` | Admin's password, at least 6 characters (used by `seed:admin`; run it again after changing) |
| `FRONTEND_URL` | `http://localhost:3000` | The only browser origin allowed to call the API (CORS) |
| `SMTP_HOST` | *(empty)* | Mail server. **Empty = development mode**: emails go to an Ethereal test inbox |
| `SMTP_PORT` | `587` | Mail server port (587 = STARTTLS, 465 = TLS) |
| `SMTP_USER` | | Mail server username |
| `SMTP_PASS` | | Mail server password |
| `MAIL_FROM` | `"Dr No Comics <orders@drnos.com>"` | Sender shown on order emails |

---

## npm scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the server with nodemon (auto-restart) |
| `npm start` | Start the server |
| `npm run db:setup` | Create all tables and indexes from `db/schema.sql` |
| `npm run seed:admin` | Create or update the admin account from `.env` |
| `npm run import:csv` | Import `data/NOV26_App.csv`. Another file: `npm run import:csv -- path/to/file.csv` |
| `npm run test:smoke` | Run the end-to-end smoke test against the running server |

---

## How the API works

- **Base URL:** `http://localhost:4000` (all routes start with `/api`).
- **JSON everywhere.** Send `Content-Type: application/json` with a JSON body. The CSV upload is
  the one exception: it uses `multipart/form-data`.
- **Field names are snake_case**, the same as the database columns (`catalog_id`, `cover_image_url`).
- **Logging in.** `POST /api/auth/login` returns a `token`. Send it on protected routes:
  ```
  Authorization: Bearer <token>
  ```
  Tokens expire after `JWT_EXPIRES_IN` (default 7 days). After that the API answers 401 and the
  user has to log in again.
- **Roles.** `user.role` is `"customer"` or `"admin"`.
  - Customer routes need a customer token.
  - `/api/admin/...` routes need the admin token.
  - An admin cannot place orders, and a customer cannot use admin routes.
- **Numbers.** `price`, `unit_price` and `issue_number` are JSON numbers (`29.99`), or `null`.
  - `price: null` means **"Price to be confirmed"** (price on request).
  - The API never formats prices. Do that on the frontend, e.g. `` `$${price.toFixed(2)}` ``.
- **Dates** are ISO strings in UTC, for example `"2026-11-04T14:58:37.200Z"`. Format them with `new Date(...)`.

### Errors

Every error has the same shape:

```json
{ "error": "Password must be at least 6 characters" }
```

| Status | Meaning | Typical cause |
|---|---|---|
| 400 | Bad request | Missing or invalid field; the message says which one |
| 401 | Not logged in | No token, invalid or expired token, wrong email or password |
| 403 | Wrong role | A customer calling an admin route, or the admin placing an order |
| 404 | Not found | Unknown id, or a hidden comic on a public route |
| 409 | Duplicate | Email already registered, SKU already used |
| 500 | Server error | A bug or a database problem; details are in the server console |

The `error` messages are written for people, so you can show them to the user directly.

---

## Route list

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | [/api/health](#get-apihealth) | Public | Is the API running? |
| POST | [/api/auth/register](#post-apiauthregister) | Public | Create a customer account |
| POST | [/api/auth/login](#post-apiauthlogin) | Public | Log in (customer or admin) |
| GET | [/api/comics](#get-apicomics) | Public | List / search / filter active comics (paginated) |
| GET | [/api/comics/:id](#get-apicomicsid) | Public | One active comic |
| GET | [/api/filters](#get-apifilters) | Public | Publishers and categories for filter dropdowns |
| GET | [/api/authors](#get-apiauthors) | Public | Author names for a searchable author picker |
| POST | [/api/orders](#post-apiorders) | Customer | Place an order (sends the confirmation email) |
| GET | [/api/orders/mine](#get-apiordersmine) | Customer | The customer's own orders |
| GET | [/api/admin/comics](#get-apiadmincomics) | Admin | List comics, including hidden ones |
| GET | [/api/admin/comics/:id](#get-apiadmincomicsid) | Admin | One comic, active or hidden |
| POST | [/api/admin/comics](#post-apiadmincomics) | Admin | Add a comic |
| PUT | [/api/admin/comics/:id](#put-apiadmincomicsid) | Admin | Edit a comic (only the fields sent) |
| DELETE | [/api/admin/comics/:id](#delete-apiadmincomicsid) | Admin | Hide a comic (soft delete) |
| POST | [/api/admin/comics/import](#post-apiadmincomicsimport) | Admin | Upload a distributor CSV |
| GET | [/api/admin/orders](#get-apiadminorders) | Admin | Orders with customer name, email and items |
| PATCH | [/api/admin/orders/:id/status](#patch-apiadminordersidstatus) | Admin | Change an order's status |

---

## Routes in detail

The examples use `curl`. In the frontend, use `fetch` with the same method, headers and body.

### GET /api/health

```bash
curl http://localhost:4000/api/health
```
```json
{ "status": "ok" }
```

### POST /api/auth/register

Creates a **customer** account and logs them in. Nobody can register as admin.

```bash
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{ "name": "Test Customer", "email": "test.customer@example.com", "password": "secret123" }'
```

Response `201`:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": 2, "name": "Test Customer", "email": "test.customer@example.com", "role": "customer" }
}
```

| Field | Rules |
|---|---|
| `name` | required, at most 100 characters |
| `email` | must look like an email, at most 150 characters; stored trimmed and lowercase |
| `password` | at least 6 characters |

Errors: `400` for an invalid field, `409` if the email is already registered.

### POST /api/auth/login

Works for both customers and the admin. Check `user.role` to decide which pages to show.

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "email": "admin@drnos.com", "password": "ChangeMe123" }'
```

Response `200`:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": 1, "name": "Dr No Admin", "email": "admin@drnos.com", "role": "admin" }
}
```

Errors: `400` if the email or password is missing, and `401` `"Invalid email or password"`.

### GET /api/comics

Lists **active** comics, 24 per page by default.

```bash
curl "http://localhost:4000/api/comics?search=batman&publisher=DC%20Comics&page=1&limit=24"
```

| Query param | How it matches | Notes |
|---|---|---|
| `search` | title **contains** the text, case-insensitive | `%` and `_` are matched literally |
| `author` | author **contains** the text, case-insensitive | partial names work: `author=moore` |
| `publisher` | **exact** match, case-insensitive | use a value from `/api/filters` |
| `category` | **exact** match, case-insensitive | use a value from `/api/filters` |
| `page` | default `1` | whole number of 1 or more, otherwise 400 |
| `limit` | default `24`, max `100` | above 100 becomes 100; 0 or not a number is 400 |

- Filters combine with AND.
- Results are sorted by title, then issue number.
- A page past the end returns an empty `data` array.

Response `200`:
```json
{
  "data": [
    {
      "catalog_id": 181,
      "sku": "1126DC0048",
      "title": "ABSOLUTE BATMAN #26 CVR A NICK DRAGOTTA",
      "issue_number": 26,
      "author": "Scott Snyder",
      "artist": "Cliff Chiang",
      "publisher": "DC Comics",
      "category": "New Comic",
      "description": "...",
      "price": 4.99,
      "cover_image_url": "https://media.lunardistribution.com/images/covers/large/1126DC0048.jpg",
      "is_active": true,
      "created_at": "2026-11-04T13:59:14.307Z"
    }
  ],
  "page": 1,
  "limit": 24,
  "total": 26,
  "totalPages": 2
}
```

Other fields that can be `null`: `issue_number`, `author`, `artist`, `publisher`, `description`,
`price` and `cover_image_url`. `category` is never null; comics without one have `"Uncategorized"`.

### GET /api/comics/:id

```bash
curl http://localhost:4000/api/comics/1
```

Response `200`: one comic object, the same shape as an item in `data` above.
Errors: `400` if the id is not a positive whole number, and `404` if the comic is unknown or hidden.

### GET /api/filters

Values for the publisher and category dropdowns. Only values used by active comics are included,
sorted alphabetically.

```bash
curl http://localhost:4000/api/filters
```
```json
{
  "publishers": ["ABLAZE", "Abrams", "Ahoy", "Archie Comics Publications", "..."],
  "categories": ["Apparel", "Book", "Collectible", "Games Other", "Magazine", "Misc", "New Comic", "Trade", "Uncategorized"]
}
```

### GET /api/authors

Author names for a **searchable author picker**. A comic's `author` field can hold several writers,
e.g. `"Todd McFarlane, Frank Miller, Alan Moore"`. This route lists each writer separately.

```bash
curl "http://localhost:4000/api/authors?search=moore&limit=20"
```
```json
{ "authors": ["Alan Moore"] }
```

| Query param | Notes |
|---|---|
| `search` | name contains the text, case-insensitive (optional) |
| `limit` | default 20, max 100 |

When the user picks a name, send it to `/api/comics?author=Alan%20Moore`. That also finds comics
he co-wrote.

### POST /api/orders

**Customer token required.** Places an order and emails the customer a confirmation.

```bash
curl -X POST http://localhost:4000/api/orders \
  -H "Authorization: Bearer <customer token>" \
  -H "Content-Type: application/json" \
  -d '{ "items": [ { "catalog_id": 1, "quantity": 3 }, { "catalog_id": 103, "quantity": 1 } ] }'
```

Response `201`:
```json
{
  "order_id": 1,
  "cus_id": 2,
  "order_date": "2026-11-04T14:58:37.200Z",
  "status": "pending",
  "receipt_sent": true,
  "items": [
    {
      "order_item_id": 1,
      "catalog_id": 1,
      "title": "ALANDAL HC",
      "issue_number": 1,
      "quantity": 3,
      "unit_price": 29.99,
      "cover_image_url": "https://media.lunardistribution.com/images/covers/large/1126AZ0486.jpg"
    },
    {
      "order_item_id": 2,
      "catalog_id": 103,
      "title": "Barbie #1 (CVR D) (1:25) (Paulina Ganucheau)",
      "issue_number": 1,
      "quantity": 1,
      "unit_price": null,
      "cover_image_url": "https://images.penguinrandomhouse.com/cover/76156801685700141?alt=image_coming.gif"
    }
  ]
}
```

Rules:

- **Items:** `items` must be a non-empty array. Each `quantity` is a whole number from 1 to 99.
- **Merging:** if the same `catalog_id` appears twice, the two lines are merged and their quantities added. The total must stay at or below 99.
- **Available comics only:** every comic must exist and be active. Otherwise you get a 400 naming the ids, e.g. `"Comic no longer available: catalog_id 415"`.
- **Price snapshot:** `unit_price` is the comic's price at the moment of ordering. Later price changes don't affect the order.
- **No total field:** calculate the total yourself (see [Frontend notes](#notes-for-the-frontend)).
- **Email failures:** `receipt_sent` is `false` if the confirmation email could not be sent. The order is still saved.
- **Response time:** the response waits for the email to be sent, about 1-2 seconds (up to 10 seconds if the mail server is down). Show a "Placing your order..." state.

### GET /api/orders/mine

**Customer token required.** The logged-in customer's orders, newest first.

```bash
curl http://localhost:4000/api/orders/mine -H "Authorization: Bearer <customer token>"
```

Response `200`: an **array** of orders with the same shape as the `POST /api/orders` response.
It's `[]` when the customer has no orders. Each item's `title`, `issue_number` and
`cover_image_url` come from the catalog, so items whose comic was hidden later still show.

`status` is one of `pending` (new), `contacted` (the shop has emailed the customer) or `completed`.

### GET /api/admin/comics

**Admin token required.** It takes the same query params as `GET /api/comics`, plus:

| Query param | Notes |
|---|---|
| `include_inactive` | `true` also returns hidden comics. `false` (the default) returns active comics only |

```bash
curl "http://localhost:4000/api/admin/comics?search=batman&include_inactive=true" \
  -H "Authorization: Bearer <admin token>"
```

Response: the same `{ data, page, limit, total, totalPages }` shape as the public list. Each comic
also has `staff_id`, the admin who added or imported it.

### GET /api/admin/comics/:id

**Admin token required.** One comic, whether it's active or hidden. `404` if it doesn't exist.

```bash
curl http://localhost:4000/api/admin/comics/1 -H "Authorization: Bearer <admin token>"
```

### POST /api/admin/comics

**Admin token required.** Adds one comic.

```bash
curl -X POST http://localhost:4000/api/admin/comics \
  -H "Authorization: Bearer <admin token>" \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "DRNO-0001",
    "title": "My Comic #1",
    "issue_number": 1,
    "author": "Writer Name",
    "artist": "Artist Name",
    "publisher": "Publisher",
    "category": "New Comic",
    "description": "Text...",
    "price": 4.99,
    "cover_image_url": "https://example.com/cover.jpg",
    "is_active": true
  }'
```

Response `201`: the new comic, including `catalog_id`, `staff_id` and `created_at`.

| Field | Rules |
|---|---|
| `sku` | **required**, at most 30 characters, unique (`409` if taken). Stored in uppercase: `1126az0486` is saved as `1126AZ0486` |
| `title` | **required**, at most 300 characters |
| `price` | positive number with at most 2 decimals, or `null` / `""` for "price to be confirmed". Numeric text such as `"4.99"` is accepted |
| `issue_number` | number of 0 or more, or `null` |
| `category` | empty or missing becomes `"Uncategorized"`; ALL CAPS becomes Capitalized (`BOOK` becomes `Book`) |
| `author`, `artist`, `publisher` | optional text (max 200 / 200 / 150 characters); `""` is saved as `null` |
| `description`, `cover_image_url` | optional text; `""` is saved as `null`. Covers are external image URLs; there are no uploads |
| `is_active` | `true` or `false` (default `true`) |

`catalog_id`, `staff_id` and `created_at` can't be set. `staff_id` is always the logged-in admin.

### PUT /api/admin/comics/:id

**Admin token required.** Changes **only the fields you send**. It takes the same fields and rules as
POST. For example, to change the price:

```bash
curl -X PUT http://localhost:4000/api/admin/comics/12 \
  -H "Authorization: Bearer <admin token>" \
  -H "Content-Type: application/json" \
  -d '{ "price": 5.99 }'
```

Send `{ "is_active": true }` to show a hidden comic again.

Response `200`: the updated comic.
Errors: `400` for an invalid field or no fields, `404` for an unknown id, and `409` if the new SKU is already used.

### DELETE /api/admin/comics/:id

**Admin token required.** This is a **soft delete**: it hides the comic by setting `is_active` to `false`.

- The comic disappears from the public catalog and can no longer be ordered.
- Old orders still show it.
- The row is never removed. Undo with `PUT { "is_active": true }`.

```bash
curl -X DELETE http://localhost:4000/api/admin/comics/12 -H "Authorization: Bearer <admin token>"
```

Response `200`: the comic, with `"is_active": false`.

### POST /api/admin/comics/import

**Admin token required.** Uploads a distributor CSV in the same format as `data/NOV26_App.csv`
(described below). Send it as `multipart/form-data` with the file in a field named **`file`**.

```bash
curl -X POST http://localhost:4000/api/admin/comics/import \
  -H "Authorization: Bearer <admin token>" \
  -F "file=@data/NOV26_App.csv"
```

```js
// Frontend: <input type="file" accept=".csv">
const form = new FormData();
form.append('file', fileInput.files[0]);
const res = await fetch(`${API_URL}/api/admin/comics/import`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` }, // do NOT set Content-Type yourself
  body: form,
});
```

Response `200`:
```json
{
  "added": 2,
  "updated": 1,
  "skipped": 2,
  "skipped_rows": [
    { "row": 1, "reason": "duplicate SKU in file" },
    { "row": 4, "reason": "missing title" }
  ]
}
```

- **New and existing SKUs:** new SKUs are added. Existing SKUs get their title, issue number, writer, artist, publisher, category, description, price and cover updated.
- **Hidden comics stay hidden.**
- **Row numbers:** `row` is the line in the file (first line = 1).
- **Skipped rows:** rows without a SKU or title are skipped. If a SKU appears twice, the last row wins and the earlier one is reported as skipped.
- **File checks:** the file must end in `.csv`, be a text file and be at most 10 MB. Otherwise you get a 400.
- **All or nothing:** if one row can't be saved, nothing is imported, and the 400 message names the row. For example:
  `"Row 3 (SKU ...): value too long for type character varying(30). Nothing was imported."`
- **Response time:** importing the full distributor file takes about 2 seconds.

**CSV format** (no header row, columns by position):

| Column | Meaning | Notes |
|---|---|---|
| 1 | SKU, e.g. `1126AZ0486` | unique key |
| 2 | Issue number | may be blank |
| 3 | Title | |
| 4 | Writer | stored as `author` |
| 5 | Artist | |
| 6 | Category | blank becomes `Uncategorized`, `BOOK` becomes `Book` |
| 7 | Publisher | |
| 8 | Description | may contain commas and quotes |
| 9 | Price | a number, or `PI` (price on request), which is stored as `null` |
| 10 | Image tag | `<img src=%%%https://...jpg%%% ...>`; only the URL is stored |

### GET /api/admin/orders

**Admin token required.** Orders with the customer's name and email, newest first.

| Query param | Notes |
|---|---|
| `status` | `pending` (default), `contacted`, `completed` or `all`. Anything else is 400 |

```bash
curl "http://localhost:4000/api/admin/orders?status=pending" -H "Authorization: Bearer <admin token>"
```

Response `200`: an **array**:
```json
[
  {
    "order_id": 1,
    "cus_id": 2,
    "customer_name": "Test Customer",
    "customer_email": "test.customer@example.com",
    "order_date": "2026-11-04T14:58:37.200Z",
    "status": "pending",
    "receipt_sent": true,
    "items": [
      { "order_item_id": 1, "catalog_id": 1, "title": "ALANDAL HC", "issue_number": 1,
        "quantity": 3, "unit_price": 29.99, "cover_image_url": "https://..." }
    ]
  }
]
```

### PATCH /api/admin/orders/:id/status

**Admin token required.**

```bash
curl -X PATCH http://localhost:4000/api/admin/orders/1/status \
  -H "Authorization: Bearer <admin token>" \
  -H "Content-Type: application/json" \
  -d '{ "status": "contacted" }'
```

Response `200`: the updated order, in the same shape as in the list.
Errors: `400` if the status is not `pending`, `contacted` or `completed`, and `404` for an unknown order.
The status can be set to any of the three values, including back to `pending` if it was changed by mistake.

The usual flow: a new order is `pending`. The shop emails the customer and marks it `contacted`.
When the customer has collected and paid in the shop, the shop marks it `completed`.

---

## Notes for the frontend

- **Order total.** The API doesn't send one. Add up `unit_price * quantity` for the items that have
  a price, and show "Price to be confirmed" for items with `unit_price: null`:
  ```js
  const total = items
    .filter((i) => i.unit_price !== null)
    .reduce((sum, i) => sum + Math.round(i.unit_price * 100) * i.quantity, 0) / 100;
  ```
  (Working in cents avoids rounding errors like `0.1 + 0.2 = 0.30000000000000004`.)
- **Cover images.** Some distributor image URLs no longer load (about 64 point to
  `http://www.drnos.com/...` and return 404). Use a placeholder image when an image fails to load
  (`onError`).
- **Basket.** There's no basket on the server. Keep the basket in the frontend (for example in
  `localStorage`) and send it to `POST /api/orders` when the customer confirms.
- **After login**, store the `token` and `user`. Use `user.role` to show the admin pages. When any
  request returns 401, the token has expired: send the user to the login page.
- **Category dropdown for the admin.** Offer the existing values from `/api/filters`, so `New Comic`
  doesn't get typed in five different ways.
- **CORS.** The API only accepts browser requests from `FRONTEND_URL` (default
  `http://localhost:3000`). If your Next.js app runs somewhere else, change `FRONTEND_URL` in the
  backend's `.env` and restart the backend.

## Order emails

- **Development (`SMTP_HOST` empty):** emails go to a free **Ethereal** test inbox. Nothing reaches a
  real mailbox. For every order, the server console prints a link where you can view the email:
  ```
  Email preview for order #1: https://ethereal.email/message/...
  ```
- **Production:** fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` with
  a real mail account, and restart the server.

The email contains:
- the customer's name, the order number and date
- every item with its quantity and price, or "Price to be confirmed"
- the total of the priced items
- a note that Dr No Comics will contact them by email

## Project structure

```
db/schema.sql                 database tables
scripts/setup-db.js           npm run db:setup
scripts/seed-admin.js         npm run seed:admin
scripts/import-csv.js         npm run import:csv
scripts/smoke-test.js         npm run test:smoke
src/server.js                 starts the server
src/app.js                    Express app: CORS, JSON, routes, error handler
src/config/db.js              PostgreSQL connection pool
src/middleware/auth.js        authenticate (JWT) and requireRole
src/routes/                   auth, comics, orders, adminComics, adminOrders
src/services/                 importService (CSV), emailService (order emails)
src/utils/                    validation and query helpers
```

## Troubleshooting

| Problem | Fix |
|---|---|
| `password authentication failed for user "postgres"` | The password in `DATABASE_URL` is wrong |
| `database "drnos" does not exist` | Create it (step 3) |
| `relation "catalog" does not exist` | Run `npm run db:setup` |
| `Admin ... not found in staff table` when importing | Run `npm run seed:admin` |
| `JWT_SECRET is missing in .env` | Set `JWT_SECRET` in `.env` |
| `EADDRINUSE: address already in use :::4000` | Another server is running on that port: stop it or change `PORT` |
| Browser shows a CORS error | `FRONTEND_URL` in the backend `.env` must match the frontend address exactly |
| Admin login fails after changing `ADMIN_PASSWORD` | Run `npm run seed:admin` again |
