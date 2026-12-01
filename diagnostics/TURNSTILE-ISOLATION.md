# Le Rustique — Turnstile isolation checks

These checks are deliberately separate from the live registration flow. They do not replace production keys, create customers, or touch M-Pesa/payment code.

## 1. Browser / frontend check

Open:

`https://nyotaprojectlaikipia2026cohort8.github.io/Best-Portfolio-for-restaurant/pwa/turnstile-diagnostic.html`

Complete the visible test widget.

- **PASS** means the browser loaded Turnstile and received a test token.
- **FAIL / script did not load** means the browser/network challenge path needs attention.
- This page uses Cloudflare's public test sitekey and does not call the registration API.

## 2. Worker → Apps Script gateway check

Open the live PWA first, then open Chrome DevTools → Console and run:

```js
fetch('https://best-portfolio-for-restaurant.samterrencekabatha.workers.dev/api/internal/gateway-health', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({})
}).then(async response => ({
  httpStatus: response.status,
  body: await response.json()
})).then(console.log).catch(error => console.error('Gateway test failed:', error));
```

Expected response includes:

```json
{
  "success": true,
  "service": "Le Rustique Apps Script Gateway",
  "authenticated": true,
  "paymentInitiated": false
}
```

This uses the Worker route and signed Apps Script gateway-health route already present in the deployment. It does not dispatch a customer action or initiate a payment. Run it from the live PWA origin so the Worker origin policy is respected.

## 3. Apps Script → Siteverify check

1. Open the existing Le Rustique Apps Script project.
2. Add the contents of `TurnstileSiteverifyTest.gs` as a new script file.
3. Save.
4. Select and run `testLeRustiqueTurnstileSiteverify`.
5. Approve Google's UrlFetch permission if prompted.
6. Open **Execution log** and copy the line beginning `LR_TURNSTILE_TEST`.

This function uses Cloudflare's published test secret and dummy token. It does not read or change the existing `TURNSTILE_SECRET_KEY` Script Property. It makes no changes to customer or payment data.

## Reading the three results

| Browser test | Gateway test | Apps Script Siteverify test | Meaning |
|---|---|---|---|
| Fail | Pass | Pass | Browser/widget path is isolated as the failure |
| Pass | Fail | Pass | Worker forwarding or gateway authentication path needs investigation |
| Pass | Pass | Fail | Apps Script outbound Siteverify request or Google Apps Script authorization/network path needs investigation |
| Pass | Pass | Pass | All three independent components work with test credentials; next compare the real production sitekey/secret pairing and the actual token/action/hostname without changing production credentials |

Cloudflare's test credentials always pass only when the matching test sitekey and test secret are paired. Production secrets reject test dummy tokens. Test validation returns hostname `example.com` and does not return an action, so do not apply production hostname/action assertions to this test result.

Official documentation: https://developers.cloudflare.com/turnstile/troubleshooting/testing/
