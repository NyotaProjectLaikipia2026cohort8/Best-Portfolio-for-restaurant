# Le Rustique Apps Script backend

This is a **separate** Google Apps Script backend for the Le Rustique customer chat. It must not be connected to the St George Youth spreadsheet, Drive folder, or Apps Script deployment.

## What it creates

Run `initializeLeRustiqueBackend()` once from a new, standalone Apps Script project. It creates:

- A new Google Spreadsheet named **Le Rustique — Customer Conversations** with `Customers`, `Messages`, `Media`, and `AI_Log` tabs.
- A new Google Drive folder named **Le Rustique — Private Customer Uploads**.

The spreadsheet and folder IDs are stored in Apps Script Script Properties. They are not embedded in the source code. The Drive folder is private; uploaded images are not shared using public Drive links.

## Setup

1. Open [Google Apps Script](https://script.google.com/) and create a **new standalone project** named `Le Rustique Guest Chat API`. Do not open or edit the St George Youth project.
2. Replace the editor's contents with `Code.gs` from this folder and save.
3. Select and run `initializeLeRustiqueBackend()`. Review and approve the Google permissions. This creates new restaurant-only storage.
4. In **Project Settings → Script Properties**, add:
   - `OPENAI_API_KEY`: your OpenAI API key.
   - `OPENAI_MODEL`: a model identifier enabled for your OpenAI API account.
   - `TURNSTILE_SECRET_KEY`: the secret key for a Cloudflare Turnstile widget configured for the restaurant website's domain.
5. Create a Cloudflare Turnstile widget for the website domain and keep its **site key** for the React frontend. The site key is public; the secret key belongs only in Script Properties.
6. Deploy → New deployment → Web app:
   - Execute as: **Me**
   - Who has access: **Anyone**
7. Copy the deployed `/exec` URL into the PWA's environment/configuration. Do not commit it until the deployment is complete.

## API actions

All actions except the health check use JSON POST requests to the deployed URL.

- `registerCustomer`: requires `name`, `email`, `consent: true`, and a fresh `turnstileToken`. Returns a customer ID and a one-time session token.
- `getMessages`: requires `customerId`, `sessionToken`, and optional `roomId: "general"`.
- `sendMessage`: requires a valid session, message text or a previously uploaded `mediaId`, and a fresh Turnstile token.
- `uploadMedia`: accepts JPEG, PNG or WebP images up to 1.5 MB; requires a valid session and fresh Turnstile token.
- `getMedia`: returns an authenticated image payload for a registered chat session.
- `askAI`: requires a valid session, a question, and a fresh Turnstile token.

The GET health check returns only service status and exposes no customer data.

## Security and privacy boundaries

- Storage is newly created and isolated from St George Youth.
- OpenAI and Turnstile secrets are stored in Script Properties, never in browser code or Git.
- Turnstile verification is required for public write actions and fails closed when its secret is missing.
- Server-side quotas limit registrations, messages, image uploads and AI requests.
- Session tokens are generated server-side; only their SHA-256 hashes are stored in the customer sheet.
- Images remain in a private Drive folder. The API serves image bytes only to a registered chat session.
- The API does not provide a public customer-list endpoint or public database-setup action.
- Spreadsheet writes are protected against common formula injection and serialized with Apps Script locks.

### Important limitations to disclose

This first backend iteration does **not** verify that a customer owns the email address entered at registration. A session token identifies the browser session, not a verified real-world identity. Email OTP verification and a staff/admin authentication workflow should be added before treating chat registration as verified customer identity or exposing administrative data.

Apps Script web apps have platform-specific cross-origin and execution constraints. A successful code save or deployment is not proof that browser integration works. Test registration, polling, text, image upload/retrieval, AI, mobile behaviour, quotas and failure cases against the new deployment before enabling it on the production site.

The initial media contract covers images, matching the existing inspected chat implementation. Video and audio are not silently claimed as supported.

## Do not

- Do not paste the St George Youth Spreadsheet ID, Drive folder ID, deployment URL, or API key into this project.
- Do not make the restaurant Drive folder public.
- Do not expose Script Properties or session tokens in logs.
- Do not deploy this backend to production until the PWA adapter and end-to-end checks are complete.
