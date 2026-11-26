# Le Rustique ordering integration — existing Apps Script backend

This integration is designed for the **existing Le Rustique Guest Chat API project** containing the supplied `Code.gs`. It deliberately reuses its existing `Customers` sheet, `customerFromSession_()`, `getSpreadsheet_()`, `enforceRateLimit_()`, `cleanText_()`, `cellSafe_()` and `newId_()` helpers.

## Important: do not deploy the old standalone ordering backend

The previous prototype in `backend/Code.gs` belongs to a separate spreadsheet-based design. Do not copy it over the dedicated Guest Chat API project. The new `backend/OrderingExtension.gs` is the integration intended for the existing project.

## Install into the existing Apps Script project

1. Open the Apps Script project that currently serves the Guest Chat API URL.
2. Add a new script file named `OrderingExtension.gs` and paste the contents of this repository's `backend/OrderingExtension.gs`.
3. In the existing `doPost(e)` switch, add these cases **before** `default`:

```javascript
case 'createOrder':
  return jsonOutput(createOrderForCustomer_(data));
case 'getMyOrders':
  return jsonOutput(getMyOrders_(data));
```

4. Save. Run `initializeLeRustiqueOrdering()` manually once from the editor. Approve the requested spreadsheet permission. It adds only `Orders`, `OrderItems` and `OrderEvents` to the existing spreadsheet; it does not recreate or alter Customers, Messages, Media or AI_Log.
5. Deploy a new version of the existing Web App deployment. Keep **Execute as: Me** and the same access policy used by the existing chat service.
6. Test chat registration, chat messages and image retrieval before testing orders.

## Customer authentication contract

The order page reads the existing same-origin localStorage session key `le-rustique-chat-session-v1` and submits `customerId` and `sessionToken`. The Apps Script validates the token hash against the existing Customers sheet via `customerFromSession_()`. It does not accept customer name or email as trusted order identity.

Customers must register in the existing guest experience before placing an order. There is no second registration flow.

## API requests

`createOrder` request fields: `action`, `customerId`, `sessionToken`, `phone`, `serviceType` (`dine-in`, `takeaway`, `delivery`, `pool`, or `dining-pool`), `tableNumber`, `preferredTime`, `deliveryAddress`, `notes`, `paymentMethod`, `items: [{id, quantity}]`.

Pool bookings derive adult and child pass quantities from the guest counts entered at checkout; the page replaces manually-added pool-pass quantities with those counts to avoid double charging. The booking type is stored server-side. Order-event rows follow the `OrderEvents` header order.

`getMyOrders` request fields: `action`, `customerId`, `sessionToken`.

Menu prices are validated server-side in `OrderingExtension.gs`; browser-submitted prices are ignored. Current menu prices are placeholders and must be confirmed by restaurant management before accepting live orders.

## Payment and production boundary

This stage records authenticated order requests only. M-Pesa STK Push, Daraja credentials, callback validation, payment reconciliation, kitchen staff authorization and production analytics are **not** activated by this extension. Do not describe an order as paid until a server-verified Daraja callback updates its payment record. Never collect an M-Pesa PIN or card details in the browser.

## End-to-end spreadsheet verification

After the ordering extension and route cases have been saved and deployed in the existing Apps Script project:

1. Submit one clearly labelled test booking through an authenticated customer session. Use a note such as **TEST ONLY — DO NOT PREPARE OR CHARGE** so staff can distinguish it from a real guest request.
2. Copy the returned order ID (format `LR-...`).
3. In the Apps Script editor, select and run `verifyLeRustiqueOrderRecords`. Supply the exact returned ID when prompted by the function editor, or temporarily call it from a small wrapper such as `function auditLatestTest(){ Logger.log(JSON.stringify(verifyLeRustiqueOrderRecords('LR-YYMMDD-HHMMSS-ABCD'))); }` after replacing the sample with the actual ID.
4. Confirm the audit reports `success: true` and all checks pass: one Orders row, matching OrderItems rows, at least one OrderEvents row, valid line arithmetic, reconciled subtotal/total, `BOOKING_REQUESTED`, and `NOT_STARTED` payment status.
5. Open the three spreadsheet tabs and visually confirm that the same order ID appears in all relevant rows. Do not delete the test record until management has reviewed it; mark it clearly as a test and ensure the team does not prepare or charge it.

The audit helper reports counts, totals and integrity checks only; it does not expose customer contact details. If the audit fails, retain the test record and investigate before any public release.
