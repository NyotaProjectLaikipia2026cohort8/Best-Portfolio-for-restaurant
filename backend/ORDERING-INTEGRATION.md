# Le Rustique ordering + Buy Goods STK Push integration

This extends the **existing Le Rustique Guest Chat Apps Script project**. It reuses the existing customer session, spreadsheet, registration portal, messages, media storage, Turnstile secret and Cloudflare HMAC gateway. Do not create a second customer database or replace the existing `doPost()`.

## Customer journey

1. A guest registers in the existing PWA and receives the existing browser session.
2. The ordering page reads that session and sends the basket to the Cloudflare Worker.
3. Apps Script validates the session and recalculates each line from the server-side menu. It writes one order to `Orders`, its lines to `OrderItems`, and an audit event to `OrderEvents`.
4. The customer sees the server-calculated total. For M-Pesa, the page sends the saved order ID to the Worker STK route. Apps Script derives the amount from the saved order; the browser cannot choose the STK amount.
5. Safaricom sends its callback to the protected Worker callback URL. The Worker signs the callback envelope before Apps Script processes it.
6. The `Transactions` ledger records the STK attempt, callback, receipt and final status. The order is marked `PAID` only after the correlated successful callback passes order, amount, phone and receipt checks.

## Apps Script installation

1. Open the existing Le Rustique Guest Chat Apps Script project.
2. Add or replace `OrderingExtension.gs` with the version in this repository.
3. Update the existing payment module with `Payments.gs`. If your current `Code.gs` already contains `LR_PAYMENT`, `initiateStkPush`, `queryStkPushStatus` or callback functions, replace that existing payment block with this file's contents; do **not** add a duplicate module. If no payment module exists, add it as a new `Payments.gs` file. Do not paste a second `doPost()`.
4. In the existing `dispatchLeRustiqueAppAction_(data)`, ensure these cases exist:
   ```javascript
   case 'createOrder': return createOrderForCustomer_(data);
   case 'getMyOrders': return getMyOrders_(data);
   ```
5. In the existing signed-envelope `doPost(e)`, ensure these routes exist after gateway signature verification:
   - `/api/v1/app` → `dispatchLeRustiqueAppAction_(payload)`
   - `/api/v1/stkpush` → `initiateStkPush(payload)`
   - `/api/v1/stkpushquery` → `queryStkPushStatus(payload)`
   - `/api/webhooks/mpesa` → `processMpesaCallbackFromGateway_(payload)`
6. Run `initializeLeRustiqueOrdering()` once and `initializeLeRustiquePayments()` once. They add only the order tabs and `Transactions` ledger to the existing spreadsheet. Existing unexpected headers are not overwritten.
7. Save and deploy a **new version** of the existing Apps Script Web App. Keep execution as the owner and access as Anyone; the Worker HMAC envelope protects POST routes.

## Apps Script Script Properties

Keep existing properties and secrets. Add or verify:

| Property | Value |
|---|---|
| `MPESA_ENV` | `sandbox` while testing; production only after merchant approval and successful sandbox test |
| `MPESA_CONSUMER_KEY` | Daraja app consumer key |
| `MPESA_CONSUMER_SECRET` | Daraja app consumer secret |
| `MPESA_STORE_NUMBER` | Head Office / Store Number used as `BusinessShortCode` |
| `MPESA_TILL_NUMBER` | Actual Buy Goods Till used as `PartyB` |
| `MPESA_PASSKEY` | Daraja STK passkey for the configured Store Number |
| `MPESA_CALLBACK_URL` | Worker callback URL including the token below |

For backward compatibility, `MPESA_SHORTCODE` is accepted as a fallback for `MPESA_STORE_NUMBER`, but set the new property explicitly. The request uses `CustomerBuyGoodsOnline`, `BusinessShortCode = Store Number`, `PartyB = actual Till Number`, and Base64(`Store Number + Passkey + Timestamp`).

Safaricom must enable Buy Goods STK Push for this exact Store Number/Till pairing. Do not switch to production until Safaricom confirms the configuration and restaurant management approves the menu prices and fees.

## Cloudflare callback protection

The Worker must have a secret binding named `MPESA_CALLBACK_TOKEN`. The Apps Script `MPESA_CALLBACK_URL` must be:

```text
https://best-portfolio-for-restaurant.samterrencekabatha.workers.dev/api/webhooks/mpesa?token=YOUR_MPESA_CALLBACK_TOKEN
```

This token is shared only between Cloudflare and the callback URL stored in Apps Script. Never put it in browser code or GitHub. Keep the existing `GATEWAY_SECRET`, `APPS_SCRIPT_EXEC_URL` and `ALLOWED_ORIGIN` Worker settings unchanged.

## Sandbox acceptance checks

- Registration, chat, media and guest assistant still work.
- Checkout requires the existing registered session.
- Browser and server totals reconcile.
- Retrying a checkout with the same idempotency key returns the same order rather than duplicating its records.
- STK uses the saved server total, normalized Kenyan phone, Store Number, actual Till Number and `CustomerBuyGoodsOnline`.
- A successful callback updates the Transactions row with receipt and marks the order `PAID`.
- Failed, mismatched, duplicate and uncertain callback states never mark an order paid.
- The browser never collects an M-Pesa PIN and never treats a sent prompt as proof of payment.

Menu prices in `OrderingExtension.gs` are server-authoritative. Confirm them with management before enabling live collections.
