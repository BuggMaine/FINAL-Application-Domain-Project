# Putting the order app on Buck's website (https://www.drnos.com/OrderApp/)

The website is plain files, and orders are sent by a small PHP script. Nothing about a customer or an order is saved.

## What goes in the OrderApp folder
```
OrderApp/
  index.html, cart/, mainMenu/, search/, product/, reoccurringOrder/, _next/ ...   <- everything inside the "out" folder
  KSU_Nov26.csv, (more catalogs: KSU_Dec26.csv ...)                                  <- the catalog CSVs
  orders.php, order-change.php, catalogs.php, lib.php, config.php                                      <- the php folder of this project
```

## Steps
1. On your computer, in the project folder: `npm install`, then `npm run build`. This creates a folder called `out`.
2. Upload everything **inside** `out` into the `OrderApp` folder on the server.
3. Upload the five files in the `php` folder (`orders.php`, `order-change.php`, `catalogs.php`, `lib.php`, `config.php`) into the same `OrderApp` folder.
4. Upload the catalog CSV(s) into the same folder. (The one in `out` is already there if it is in `public/`.)
5. Open `config.php` on the server and set `STORE_EMAIL`. Use a test address while testing, then `manager@drnos.com`.
   Set `MAIL_FROM` to an address on drnos.com (for example `Dr No Comics <orders@drnos.com>`). `orders.php` refuses to run until `STORE_EMAIL` is changed.
6. Check in a browser:
   - `https://www.drnos.com/OrderApp/catalogs.php` shows the catalog names and which is `latest`.
   - `https://www.drnos.com/OrderApp/` opens the app. Place a test order and check both emails arrive.

## Each new catalog
Upload the new CSV into the OrderApp folder. The app shows the **newest** one automatically (it reads the month and year in the file name, like `KSU_Nov26`).
To open a specific one, add its name to the address: `https://www.drnos.com/OrderApp/?catalog=KSU_Oct26`.
If the column layout of the CSV ever changes, edit the column list in `app/data/catalog.ts` and `php/lib.php`, then rebuild.

## If something does not work
- **Orders say "Nothing was ordered"**: PHP could not send the email. Check `STORE_EMAIL`/`MAIL_FROM`, then ask the host if PHP `mail()` is enabled
  (some hosts need `ENVELOPE_FROM` in `config.php` set to an address on drnos.com, or want a real SMTP login instead).
- **Emails land in spam**: `MAIL_FROM` should be an address on drnos.com. Ask the host about SPF/DKIM for the domain.
- **"Ordering is not set up yet"**: `STORE_EMAIL` in `config.php` is still the placeholder.
- **Menu is empty**: the CSV is missing from the folder, or its name has other characters than letters, numbers, `_` and `-`.
- PHP errors go to the host's PHP error log. Only the order reference and the number of items are logged, never a name or an email.

## About spam protection
`orders.php` allows 10 orders per visitor every 15 minutes. To do that it keeps a scrambled (hashed) form of the visitor's address plus the times, in the server's temp folder, for 15 minutes.
It never keeps an email, a name or an order. Set `RATE_LIMIT_MAX` to 0 in `config.php` to turn it off. Ask Buck if he is comfortable with that.
