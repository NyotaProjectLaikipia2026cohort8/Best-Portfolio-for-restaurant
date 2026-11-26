# Le Rustique ordering engine

This branch adds a customer ordering storefront at `/order/` and connects it to the **existing dedicated Le Rustique Guest Chat API**.

## Customer experience
- Responsive menu, search, categories, product cards and basket.
- Burger and wood-fired pizza concepts, plus mains, sides and drinks.
- Dine-in, takeaway and delivery request fields.
- Checkout requires the existing registered customer session; no second customer registration is created.
- Customer identity is read from the session and revalidated server-side.

## Connect to the existing Apps Script project

Follow `backend/ORDERING-INTEGRATION.md`. In summary:
1. Add `backend/OrderingExtension.gs` to the Apps Script project containing the existing Guest Chat API source.
2. Add the two `createOrder` and `getMyOrders` switch cases to its existing `doPost(e)`. Do not replace the existing dispatcher or any chat functions.
3. Run `initializeLeRustiqueOrdering_()` once. It adds only `Orders`, `OrderItems` and `OrderEvents` to the existing spreadsheet.
4. Deploy a new version of the existing Web App.
5. Test existing registration, chat, media and AI functions before placing a test order.

The ordering page uses the same deployed API URL already configured in `pwa-app/src/lib/chat-api.ts`. It reads the existing `le-rustique-chat-session-v1` browser session and sends `customerId` and `sessionToken`. The server verifies them with the existing `customerFromSession_()` function.

## Payment and production status

This integration records authenticated order requests only. It does not initiate M-Pesa STK Push and must not mark orders paid. Daraja credentials, callback validation, reconciliation, kitchen staff authorization and production analytics are future stages. Never collect an M-Pesa PIN or card details in the browser.

Menu prices are server-side placeholders and must be confirmed by restaurant management before live sales. Also confirm recipes, allergens, modifiers, delivery zones and fees, operating hours, table numbering and order acceptance process.

## Deployment

GitHub Pages serves the storefront after the PR is reviewed and merged into the configured Pages branch. The Apps Script extension must be installed and redeployed separately using the steps above.