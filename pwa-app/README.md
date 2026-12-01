# Le Rustique React PWA — development build

This is an isolated development application. It does not replace the existing root website and must not be deployed to production until the acceptance checks below pass.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
cd pwa-app
npm install
npm run dev
```

Production build check:

```bash
npm run build
npm run preview
```

The Vite base path is configured for GitHub Pages at `/Best-Portfolio-for-restaurant/`. Keep the existing root `assets/` directory intact. When migrating pages that reference legacy image paths, copy the required files into `pwa-app/public/assets/` so paths such as `assets/img/...` continue to resolve.

## Guest chat integration

The chat adapter is in:

- `src/lib/chat-api.ts` — typed Apps Script client, session storage, registration, polling, messages, image transfer and AI requests.
- `src/components/ChatWidget.tsx` — registration form, chat view, image attachment and `@ai` assistant command.
- `src/styles.css` — responsive guest chat and site styling.

The public Apps Script deployment URL and Cloudflare Turnstile site key supplied by the project owner are configured in `src/lib/chat-api.ts`. The Turnstile **secret** and OpenAI API key must remain in Apps Script Script Properties; never add them to Vite variables or browser code.

### Supported chat flow

1. Guest enters a name and email and accepts the privacy notice. Turnstile is paused in this release.
2. The API issues a customer ID and session token. The browser stores the token in local storage; the backend stores only its SHA-256 hash.
3. Messages are fetched using authenticated POST requests every seven seconds.
4. Guest text is sent using the authenticated session token.
5. JPG/PNG/WebP images are resized/compressed in the browser, uploaded to the restaurant's private Drive folder, then posted as a media message.
6. Image bytes are fetched through the authenticated `getMedia` action. The backend now checks that the media record belongs to the requesting customer before returning bytes.
7. Prefix a message with `@ai` (for example, `@ai what time do you close?`) to request a restaurant-specific AI response.

The current backend supports image attachments only. Video/audio attachments are not represented as supported.

## Important known limitations

- Email ownership is not verified in this iteration. The registration form discloses this.
- The guest chat uses a shared `general` room. Messages in that room are visible to registered guests; private Drive image bytes are owner-checked.
- Apps Script browser CORS/redirect behaviour has not yet been confirmed from the GitHub Pages origin. If the browser blocks the response, do not switch to `no-cors` (that makes the response unreadable); use a proper server-side proxy/API gateway and keep credentials server-side.
- The Apps Script endpoint is public configuration. OpenAI and other secret keys remain server-side and are never sent to the browser. Turnstile verification is paused; customer session checks and rate limits remain active.
- A source commit is not evidence of a live deployment or successful customer flow.

## Acceptance gate before production

- [ ] `npm run build` succeeds on Node 20+.
- [ ] Apps Script health endpoint returns the Le Rustique service JSON.
- [ ] Test registration succeeds with valid details and consent while Turnstile is paused.
- [ ] Invalid/expired session tokens are rejected.
- [ ] Text messages post and poll correctly from the GitHub Pages origin.
- [ ] Unsupported and oversized images are rejected.
- [ ] An image can be retrieved by its owner but not by another registered customer.
- [ ] Rate limits are enforced.
- [ ] `@ai` returns a restaurant-specific answer and does not invent prices or availability.
- [ ] Desktop and mobile browser tests pass.
- [ ] Existing root website and St George Youth backend remain unchanged.

Do not deploy this PWA to the production branch before these checks and owner approval.
