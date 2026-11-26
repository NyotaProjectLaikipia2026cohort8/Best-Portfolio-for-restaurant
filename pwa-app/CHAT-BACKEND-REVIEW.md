# Chat backend source review

Date: 2026-11-26
Branch: upgrade/react-pwa
Source reviewed: user-provided Google Apps Script file (Code.gs)

## Confirmed API contract

The uploaded Apps Script source confirms the following endpoints and payloads:

### Read operations
- GET ?action=getMessages&roomId=general
- GET ?action=getMembers
- GET ?action=setupDatabase

The getMessages response is an object with success and messages fields. Each message includes id, timestamp, name, message, roomId, messageType, mediaUrl, mediaId, and fileName.

### POST operations
Requests are JSON strings in the POST body. The doPost dispatcher supports:
- registerMember: { action, name }
- sendMessage: { action, name, message, roomId, messageType, mediaUrl, mediaId, fileName }
- uploadMedia: { action, name, roomId, fileName, mimeType, data }
- askAI: { action, name, question, roomId, context }
- getMessages, getMembers, setupDatabase

The browser's existing fetch POST intentionally does not set Content-Type: application/json to avoid unnecessary Apps Script CORS preflight. Keep that request style unless a verified deployment test shows otherwise.

## Verified feature scope

- Registration writes member name, ID, timestamp and active status to a Google Sheet.
- Text messages are appended to a Messages sheet.
- Messages are read from the latest 300 rows and filtered by room ID.
- Image upload accepts base64 image data, writes a file to the configured Drive folder, and returns a Drive thumbnail URL.
- AI prompts are sent server-side to the OpenAI Responses API. The API key is read from Apps Script Script Properties, not from browser code.
- AI responses are appended to the same chat as a message and logged separately.
- AI context is limited by the frontend to recent conversation messages.
- No video or audio upload handling exists in this supplied backend. The existing frontend also only implements image uploads.

## Critical identity / data-isolation warning

The uploaded backend is explicitly configured for the **St George Youth Community Chat**. Its AI identity and developer instructions refer to the St George Youth Community, youth activities and church activities. The existing restaurant repository's chat JavaScript also labels itself ST GEORGE YOUTH CHAT and identifies the assistant as Youth Assistant.

This is not a verified Le Rustique restaurant backend. It is not safe to connect restaurant customers to this endpoint or its configured spreadsheet and Drive folder without explicit confirmation that this is intentionally shared infrastructure and that the data owner has approved that use.

Recommended production architecture: provision a separate Le Rustique Apps Script deployment, spreadsheet, Drive folder and AI system prompt. Keep all API keys in Script Properties. Do not copy the St George spreadsheet or Drive identifiers into the restaurant application.

## Security and reliability observations

- Registration is name-only; it is not identity verification.
- sendMessage does not verify that the sender is a registered member. A caller can submit an arbitrary display name.
- getMessages and getMembers have no authorization checks in this source.
- Uploaded images are set to anyone-with-link view access where Drive permits it. This is not private media storage.
- The source does not implement rate limiting, spam controls, moderation, or per-user authorization.
- A failed Drive sharing permission is caught; the code may still return a thumbnail URL whose visibility depends on Drive permissions.
- setupDatabase can create sheets and should be run only by an authorized administrator, not exposed as a public setup action in the production UI.
- The supplied source includes no video/audio handling, so those features must not be claimed as supported.
- Server-side test functions use Apps Script globals and must not be copied into browser-side React code.

## Migration decision

The React UI may be built with an adapter that exactly models this API, but it must remain unconnected/disabled for Le Rustique until a dedicated restaurant backend is confirmed. Do not reuse the St George Youth endpoint, spreadsheet or Drive folder by assumption.

## Required approval / next input

Confirm whether Le Rustique should have its own dedicated Apps Script backend (recommended) or whether the restaurant owner has explicitly approved shared use of the St George Youth backend. If dedicated, provide or authorize creation of a separate Apps Script project and its deployment URL; never send API keys or credentials in chat.
