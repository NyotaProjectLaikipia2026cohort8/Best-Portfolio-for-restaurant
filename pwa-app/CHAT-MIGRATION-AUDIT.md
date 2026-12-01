# Milestone 1 — Chat migration audit

Date: 2026-11-26
Branch: upgrade/react-pwa
Production protection: main and the existing GitHub Pages deployment are not modified by this migration branch.

## Verified frontend assets

- The current page is index.html.
- The existing chat interface markup is present in index.html and includes:
  - userDisplay, messages, typing, aiPanel
  - preview, previewImage, previewName
  - emojiPanel, imageInput, messageInput
- The existing chat JavaScript is assets/js/main.js.
- The chat code contains registration, message polling, text messaging, image upload/compression, AI prompts, conversation context, typing state, emoji controls, and keyboard handling.
- The JavaScript polls messages every 3 seconds and uses room ID general.
- Its API action names are registerMember, getMessages (GET query), sendMessage, uploadMedia, and askAI.
- Image upload is the only media type implemented in this frontend. Video/audio support is not present in this file.

## Important integrity findings

1. The chat JavaScript header labels the implementation ST GEORGE YOUTH CHAT, and its AI identity is Youth Assistant. The configured Apps Script deployment URL is therefore not yet verified as the Le Rustique restaurant backend.
2. The current index.html does not contain the registration overlay or username input expected by registerUser(). The JavaScript expects registerOverlay and username, but those elements are absent. Registration UI is therefore incomplete in the current page.
3. The frontend source includes a testAI() function that references Apps Script-only globals such as PropertiesService and UrlFetchApp. Those globals are not available in a browser. This server-side test function must not be carried into the React client.
4. No Code.gs file or server-side Apps Script source is present in this repository. The exact request/response schemas, access controls, data storage, media handling, and AI behaviour cannot yet be verified.
5. The existing chat markup and scripts will remain untouched in the legacy root while the new PWA is developed separately under pwa-app/.

## Migration safeguards

- Do not change the Apps Script deployment or its data.
- Do not replace the existing API URL with an assumed endpoint.
- Do not claim registration, messages, uploads, or AI are working in the new React app until the actual Apps Script source and a live test confirm them.
- Preserve all verified user-facing chat capabilities during migration; if a feature is unsupported by the backend, document it rather than silently removing it.
- Keep the current website and production branch unchanged until the replacement has passed acceptance testing.

## Required source before wiring the new chat

Please provide the exact deployed Apps Script project source, especially:
- Code.gs (including doGet, doPost, and all action handlers)
- Any additional .gs files used for chat, media uploads, or AI
- Any relevant HTML templates or configuration notes, with API keys and secrets removed

Once reviewed, implement a React chat adapter that matches the existing contract rather than guessing it.
