# Le Rustique backend — isolation and acceptance checklist

## Data boundary

- [x] Separate Apps Script source; no St George Youth identifiers embedded.
- [x] New spreadsheet and Drive folder are created by the initialization function.
- [x] Resource IDs are kept in Script Properties, not source control.
- [x] Restaurant-specific assistant instructions replace the Youth Assistant persona.
- [x] Public endpoint exposes no customer-list or database-setup action.
- [x] Uploaded images are stored privately and served through a session-checked API action.

## Protection included in this iteration

- [x] Turnstile server-side verification for public write actions; fail closed if secret is missing.
- [x] Server-issued session token; only SHA-256 hash is stored.
- [x] Per-session/email quotas for registration, messaging, uploads and AI.
- [x] Input length/type checks and formula-injection mitigation.
- [x] Lock-protected sheet writes.
- [ ] Email ownership verification (not implemented yet).
- [ ] Staff/admin authentication and admin console (not implemented yet).
- [ ] Retention/deletion workflow and published privacy notice (must be agreed before launch).

## Manual acceptance tests required after deployment

1. Initialize from a brand-new standalone Apps Script project and confirm the newly created spreadsheet and folder belong to Le Rustique.
2. Confirm the St George Youth spreadsheet and folder are not referenced or changed.
3. Confirm health check succeeds and reveals no storage IDs or customer data.
4. Confirm registration fails without Turnstile and succeeds with a valid Turnstile token plus consent.
5. Confirm the returned session token can read messages, and an invalid token cannot.
6. Confirm text messages are stored and returned in the correct room.
7. Confirm unsupported MIME types and oversized images are rejected.
8. Confirm an uploaded image is not publicly accessible from Drive, but can be fetched by a valid chat session.
9. Confirm rate limits reject repeated writes.
10. Confirm AI answers restaurant questions, does not invent prices or availability, and logs to the restaurant-only sheets.
11. Confirm the browser can call the Apps Script deployment from the GitHub Pages origin without CORS/redirect issues.
12. Repeat the core flow on desktop and mobile browsers.

No live backend, OpenAI request, spreadsheet mutation or deployment has been performed from this repository change. Passing a source-code syntax check is not a substitute for the manual acceptance tests above.
