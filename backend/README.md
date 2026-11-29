# Le Rustique ordering and payments

The storefront at `/order/` uses the same registered customer session as the existing PWA; it does not create a second customer account system.

- Menu selection and quantities update the live basket.
- Apps Script recalculates prices from the server-side menu and writes `Orders`, `OrderItems` and `OrderEvents`.
- Checkout uses the saved order ID and server-calculated amount.
- M-Pesa uses Safaricom Daraja Buy Goods STK Push: `CustomerBuyGoodsOnline`, Store Number as `BusinessShortCode`, and actual Till Number as `PartyB`.
- Payment status is finalized from the correlated Safaricom callback; the browser never collects a PIN.
- Registration, chat, media and guest assistant continue through the existing Cloudflare HMAC gateway.

Install the Apps Script files and configure secrets using [ORDERING-INTEGRATION.md](./ORDERING-INTEGRATION.md). Start in Daraja sandbox. Do not enable production until the Store/Till pairing is approved and all menu prices and fees are confirmed.
