# Le Rustique ordering engine

This branch adds a customer ordering storefront at `/order/` and links it from the hospitality PWA.

## Customer experience
- Menu categories, search, product cards and cart quantities
- Burger and wood-fired pizza menu concepts, plus mains, sides and drinks
- Dine-in, takeaway and delivery request fields
- Customer contact details and order notes
- Backend-ready checkout; prices are revalidated server-side

## Deploy the Apps Script backend

1. Create a dedicated Google Spreadsheet for Le Rustique orders. Do not reuse St George Youth data.
2. Open Extensions → Apps Script and paste `backend/Code.gs`.
3. In Apps Script → Project Settings → Script Properties, add `SPREADSHEET_ID` with the new spreadsheet ID.
4. Run `setupLeRustiqueSheets` once and approve the requested spreadsheet permissions.
5. Deploy → New deployment → Web app. Execute as **Me**. Set access to **Anyone** if the public ordering page must submit orders. Copy the deployed `/exec` URL.
6. Add that URL to `API_URL` near the top of the script in `order/index.html`, then commit the change.

## Payment status

The current checkout captures a customer's preferred payment method but does **not** initiate or claim an M-Pesa payment. The Apps Script includes payment tables and a callback-processing scaffold only. Before enabling live M-Pesa:
- configure Daraja sandbox credentials in Script Properties;
- implement and test STK Push initiation using server-side credentials;
- configure the public callback URL and match each callback to its CheckoutRequestID;
- test success, cancellation, timeout, duplicate callbacks and reconciliation in sandbox;
- only mark an order paid after a verified Daraja callback.

Never put Daraja consumer secrets, passkeys, access tokens, spreadsheet IDs or privileged admin credentials in browser JavaScript.

## Admin, operations and analytics roadmap

The spreadsheet stores Orders, OrderItems, Customers, Payments and AuditLog. Next production increments should add authenticated staff roles, kitchen workflow (RECEIVED → ACCEPTED → PREPARING → READY → COMPLETED), stock/availability controls, refunds/void audit trail, daily sales rollups, CSV/PDF exports and privacy/retention controls. Do not expose the spreadsheet or an admin dashboard directly to public clients.

## Important launch checks

- Confirm every menu item, recipe, price, modifier and allergen with Le Rustique management.
- Confirm delivery zones, fees, operating hours, table numbering and order acceptance process.
- Replace demo food photography with licensed Le Rustique menu photography where available.
- Test the Pages path under `/Best-Portfolio-for-restaurant/order/`.
- Build and test the PWA before merging this branch.
