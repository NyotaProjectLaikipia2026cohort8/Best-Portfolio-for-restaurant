/**
 * Le Rustique Bar, Restaurant & Accommodation — customer chat backend
 *
 * Standalone Google Apps Script project.
 * All infrastructure IDs and secrets are stored in Script Properties.
 * Never paste API keys, Turnstile secrets, Spreadsheet IDs or Drive IDs here.
 *
 * First-time setup:
 *   1. Run initializeLeRustiqueBackend() from the Apps Script editor.
 *   2. Add OPENAI_API_KEY, OPENAI_MODEL and TURNSTILE_SECRET_KEY to Script Properties.
 *   3. Deploy as a Web App, execute as the owner, access: Anyone.
 *
 * Public write actions fail closed until TURNSTILE_SECRET_KEY is configured.
 */

const LR = Object.freeze({
  NAME: 'Le Rustique',
  AI_NAME: 'Le Rustique Guest Assistant',
  ROOM: 'general',
  CONSENT_VERSION: '2026-11-26',
  MAX_MESSAGE_LENGTH: 2000,
  MAX_AI_QUESTION_LENGTH: 1200,
  MAX_AI_CONTEXT_LENGTH: 6000,
  MAX_IMAGE_BYTES: 1572864,
  IMAGE_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  PROPERTIES: {
    SPREADSHEET_ID: 'LR_SPREADSHEET_ID',
    DRIVE_FOLDER_ID: 'LR_DRIVE_FOLDER_ID',
    OPENAI_API_KEY: 'OPENAI_API_KEY',
    OPENAI_MODEL: 'OPENAI_MODEL',
    TURNSTILE_SECRET_KEY: 'TURNSTILE_SECRET_KEY'
  },
  SHEETS: {
    CUSTOMERS: 'Customers',
    MESSAGES: 'Messages',
    MEDIA: 'Media',
    AI_LOG: 'AI_Log'
  },
  HEADERS: {
    Customers: ['id', 'createdAt', 'displayName', 'email', 'tokenHash', 'status', 'consentAt', 'consentVersion'],
    Messages: ['id', 'timestamp', 'customerId', 'name', 'message', 'roomId', 'messageType', 'mediaId', 'fileName'],
    Media: ['id', 'timestamp', 'customerId', 'driveFileId', 'mimeType', 'fileName', 'sizeBytes'],
    AI_Log: ['id', 'timestamp', 'customerId', 'customerName', 'question', 'answer', 'roomId']
  }
});

/**
 * Run once manually from the Apps Script editor.
 * Creates a new spreadsheet and a new private Drive folder for Le Rustique.
 * Does not read, modify or connect to any other project or spreadsheet.
 */
function initializeLeRustiqueBackend() {
  const props = PropertiesService.getScriptProperties();
  let spreadsheetId = props.getProperty(LR.PROPERTIES.SPREADSHEET_ID);
  let folderId = props.getProperty(LR.PROPERTIES.DRIVE_FOLDER_ID);

  let spreadsheet;
  if (spreadsheetId) {
    spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  } else {
    spreadsheet = SpreadsheetApp.create('Le Rustique — Customer Conversations');
    spreadsheetId = spreadsheet.getId();
    props.setProperty(LR.PROPERTIES.SPREADSHEET_ID, spreadsheetId);
  }

  if (!folderId) {
    const folder = DriveApp.createFolder('Le Rustique — Private Customer Uploads');
    folderId = folder.getId();
    props.setProperty(LR.PROPERTIES.DRIVE_FOLDER_ID, folderId);
  }

  Object.keys(LR.HEADERS).forEach(function(sheetName) {
    let sheet = spreadsheet.getSheetByName(sheetName);
    if (!sheet) sheet = spreadsheet.insertSheet(sheetName);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, LR.HEADERS[sheetName].length)
        .setValues([LR.HEADERS[sheetName]]);
      sheet.setFrozenRows(1);
    }
  });

  const defaultSheet = spreadsheet.getSheetByName('Sheet1');
  if (defaultSheet && defaultSheet.getLastRow() === 0 &&
      spreadsheet.getSheets().length > Object.keys(LR.HEADERS).length) {
    spreadsheet.deleteSheet(defaultSheet);
  }

  return {
    success: true,
    message: 'Le Rustique backend storage is initialized.',
    spreadsheetUrl: spreadsheet.getUrl(),
    driveFolderName: 'Le Rustique — Private Customer Uploads',
    note: 'The Drive folder is private. Do not change its sharing to public.'
  };
}

/** Public health check only. No customer data or configuration is returned. */
function doGet() {
  return jsonOutput({
    success: true,
    service: 'Le Rustique Guest Chat API',
    status: 'online'
  });
}

/** All application actions use JSON POST requests. */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('A JSON request body is required.');
    }

    const data = JSON.parse(e.postData.contents);
    const action = String(data.action || '');

    switch (action) {
      case 'registerCustomer':
        return jsonOutput(registerCustomer(data));
      case 'getMessages':
        return jsonOutput(getMessages(data));
      case 'sendMessage':
        return jsonOutput(sendMessage(data));
      case 'uploadMedia':
        return jsonOutput(uploadMedia(data));
      case 'getMedia':
        return jsonOutput(getMedia(data));
      case 'askAI':
        return jsonOutput(askAI(data));
      default:
        throw new Error('Unsupported action.');
    }
  } catch (error) {
    console.error('Le Rustique API error: ' + String(error && error.message || error));
    return jsonOutput({
      success: false,
      message: safeErrorMessage(error)
    });
  }
}

function jsonOutput(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeErrorMessage(error) {
  const message = String(error && error.message || error || 'Request failed.');
  const safe = [
    'A JSON request body is required.',
    'Unsupported action.',
    'Name and a valid email address are required.',
    'Please accept the privacy notice before registering.',
    'A valid anti-spam verification is required. Please try again.',
    'This request is temporarily rate-limited. Please wait and try again.',
    'Your chat session is not valid. Please register again.',
    'Message is empty or exceeds the allowed length.',
    'The selected image is not supported or is too large.',
    'The requested media could not be found.',
    'AI is not configured yet. Please contact the restaurant.',
    'AI could not complete that request. Please try again shortly.'
  ];
  if (safe.indexOf(message) >= 0) return message;
  if (/TURNSTILE_SECRET_KEY/.test(message)) {
    return 'Anti-spam protection is not configured yet. Please contact the restaurant.';
  }
  if (/OPENAI_API_KEY|OPENAI_MODEL/.test(message)) {
    return 'AI is not configured yet. Please contact the restaurant.';
  }
  return 'The request could not be completed. Please try again.';
}

function getSpreadsheet_() {
  const id = PropertiesService.getScriptProperties()
    .getProperty(LR.PROPERTIES.SPREADSHEET_ID);
  if (!id) throw new Error('Backend storage has not been initialized.');
  return SpreadsheetApp.openById(id);
}

function getSheet_(name) {
  const sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('Backend storage is incomplete. Run initialization again.');
  return sheet;
}

function cellSafe_(value) {
  const text = String(value == null ? '' : value);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function cleanText_(value, maxLength) {
  return String(value == null ? '' : value).trim().slice(0, maxLength);
}

function newId_(prefix) {
  return prefix + '-' + Utilities.getUuid();
}

function sha256_(value) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64Encode(digest);
}

function issueSessionToken_() {
  return Utilities.getUuid().replace(/-/g, '') +
    Utilities.getUuid().replace(/-/g, '');
}

function findRowByValue_(sheet, column, value) {
  if (sheet.getLastRow() < 2) return 0;
  const found = sheet.getRange(2, column, sheet.getLastRow() - 1, 1)
    .createTextFinder(String(value))
    .matchEntireCell(true)
    .findNext();
  return found ? found.getRow() : 0;
}

function verifyTurnstile_(token) {
  const secret = PropertiesService.getScriptProperties()
    .getProperty(LR.PROPERTIES.TURNSTILE_SECRET_KEY);
  if (!secret) throw new Error('TURNSTILE_SECRET_KEY is not configured.');
  if (!token || String(token).length > 4096) {
    throw new Error('A valid anti-spam verification is required. Please try again.');
  }

  const response = UrlFetchApp.fetch(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'post',
      payload: {
        secret: secret,
        response: String(token)
      },
      muteHttpExceptions: true
    }
  );

  let result = {};
  try {
    result = JSON.parse(response.getContentText());
  } catch (ignore) {
    result = {};
  }
  if (response.getResponseCode() < 200 ||
      response.getResponseCode() >= 300 ||
      result.success !== true) {
    throw new Error('A valid anti-spam verification is required. Please try again.');
  }
  return true;
}

/** Cache-based quotas. Turnstile verification is also required for public writes. */
function enforceRateLimit_(key, limit, windowSeconds) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    throw new Error('This request is temporarily rate-limited. Please wait and try again.');
  }
  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'lr_rl_' + sha256_(key).replace(/[^a-zA-Z0-9]/g, '').slice(0, 36);
    const current = Number(cache.get(cacheKey) || 0);
    if (current >= limit) {
      throw new Error('This request is temporarily rate-limited. Please wait and try again.');
    }
    cache.put(cacheKey, String(current + 1), windowSeconds);
  } finally {
    lock.releaseLock();
  }
}

function customerFromSession_(data) {
  const customerId = cleanText_(data.customerId, 100);
  const token = String(data.sessionToken || '');
  if (!customerId || !token || token.length > 256) {
    throw new Error('Your chat session is not valid. Please register again.');
  }

  const sheet = getSheet_(LR.SHEETS.CUSTOMERS);
  const row = findRowByValue_(sheet, 1, customerId);
  if (!row) throw new Error('Your chat session is not valid. Please register again.');

  const values = sheet.getRange(row, 1, 1, 8).getValues()[0];
  if (String(values[4]) !== sha256_(token) || String(values[5]) !== 'active') {
    throw new Error('Your chat session is not valid. Please register again.');
  }

  return {
    id: String(values[0]),
    name: String(values[2]),
    email: String(values[3]),
    row: row
  };
}

function registerCustomer(data) {
  verifyTurnstile_(data.turnstileToken);
  const name = cleanText_(data.name, 80);
  const email = cleanText_(data.email, 160).toLowerCase();
  const consent = data.consent === true;

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Name and a valid email address are required.');
  }
  if (!consent) throw new Error('Please accept the privacy notice before registering.');

  enforceRateLimit_('register:' + email, 3, 3600);

  const token = issueSessionToken_();
  const customerId = newId_('C');
  const now = new Date();
  const sheet = getSheet_(LR.SHEETS.CUSTOMERS);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet.appendRow([
      customerId,
      now,
      cellSafe_(name),
      cellSafe_(email),
      sha256_(token),
      'active',
      now,
      LR.CONSENT_VERSION
    ]);
  } finally {
    lock.releaseLock();
  }

  return {
    success: true,
    customer: { id: customerId, name: name },
    sessionToken: token,
    message: 'Your guest chat registration is complete.'
  };
}

function getMessages(data) {
  const customer = customerFromSession_(data);
  const roomId = cleanText_(data.roomId || LR.ROOM, 40);
  if (roomId !== LR.ROOM) throw new Error('Unsupported chat room.');

  const sheet = getSheet_(LR.SHEETS.MESSAGES);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { success: true, messages: [] };

  const startRow = Math.max(2, lastRow - 399);
  const rows = sheet.getRange(startRow, 1, lastRow - startRow + 1, 9).getValues();
  const messages = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (String(row[5]) !== roomId) continue;
    messages.push({
      id: String(row[0]),
      timestamp: row[1] instanceof Date ? row[1].toISOString() : String(row[1]),
      customerId: String(row[2]),
      name: String(row[3]),
      message: String(row[4]),
      roomId: String(row[5]),
      messageType: String(row[6]),
      mediaId: String(row[7] || ''),
      fileName: String(row[8] || '')
    });
  }
  return { success: true, messages: messages.slice(-100), currentCustomerId: customer.id };
}

function sendMessage(data) {
  verifyTurnstile_(data.turnstileToken);
  const customer = customerFromSession_(data);
  const message = cleanText_(data.message, LR.MAX_MESSAGE_LENGTH);
  const mediaId = cleanText_(data.mediaId, 120);
  if (!message && !mediaId) {
    throw new Error('Message is empty or exceeds the allowed length.');
  }
  if (String(data.message || '').length > LR.MAX_MESSAGE_LENGTH) {
    throw new Error('Message is empty or exceeds the allowed length.');
  }

  enforceRateLimit_('message:' + customer.id, 10, 60);
  let fileName = '';
  if (mediaId) {
    const mediaRow = findRowByValue_(getSheet_(LR.SHEETS.MEDIA), 1, mediaId);
    if (!mediaRow) throw new Error('The requested media could not be found.');
    const media = getSheet_(LR.SHEETS.MEDIA).getRange(mediaRow, 1, 1, 7).getValues()[0];
    if (String(media[2]) !== customer.id) {
      throw new Error('The requested media could not be found.');
    }
    fileName = String(media[5]);
  }

  const now = new Date();
  const sheet = getSheet_(LR.SHEETS.MESSAGES);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet.appendRow([
      newId_('MSG'), now, customer.id, cellSafe_(customer.name),
      cellSafe_(message), LR.ROOM, mediaId ? 'image' : 'text',
      mediaId, cellSafe_(fileName)
    ]);
  } finally {
    lock.releaseLock();
  }

  return { success: true, message: 'Message sent.', timestamp: now.toISOString() };
}

function uploadMedia(data) {
  verifyTurnstile_(data.turnstileToken);
  const customer = customerFromSession_(data);
  const mimeType = cleanText_(data.mimeType, 80).toLowerCase();
  const base64 = String(data.data || '').replace(/^data:[^,]*,/, '');
  if (LR.IMAGE_MIME_TYPES.indexOf(mimeType) < 0 ||
      !base64 ||
      base64.length > Math.ceil(LR.MAX_IMAGE_BYTES * 4 / 3)) {
    throw new Error('The selected image is not supported or is too large.');
  }

  enforceRateLimit_('upload:' + customer.id, 5, 3600);
  const bytes = Utilities.base64Decode(base64);
  if (bytes.length > LR.MAX_IMAGE_BYTES) {
    throw new Error('The selected image is not supported or is too large.');
  }

  const extension = mimeType === 'image/png' ? 'png' :
    (mimeType === 'image/webp' ? 'webp' : 'jpg');
  const fileName = 'guest-' + Utilities.getUuid() + '.' + extension;
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const folderId = PropertiesService.getScriptProperties()
    .getProperty(LR.PROPERTIES.DRIVE_FOLDER_ID);
  if (!folderId) throw new Error('Backend storage has not been initialized.');

  const file = DriveApp.getFolderById(folderId).createFile(blob);
  // Intentionally do not enable anyone-with-link sharing.
  const mediaId = newId_('MEDIA');
  getSheet_(LR.SHEETS.MEDIA).appendRow([
    mediaId, new Date(), customer.id, file.getId(), mimeType,
    cellSafe_(cleanText_(data.fileName || fileName, 120)), bytes.length
  ]);

  return { success: true, mediaId: mediaId, fileName: fileName };
}

function getMedia(data) {
  const customer = customerFromSession_(data);
  const mediaId = cleanText_(data.mediaId, 120);
  const sheet = getSheet_(LR.SHEETS.MEDIA);
  const row = findRowByValue_(sheet, 1, mediaId);
  if (!row) throw new Error('The requested media could not be found.');

  const values = sheet.getRange(row, 1, 1, 7).getValues()[0];
  // A valid session is not sufficient: the media must belong to that customer.
  if (String(values[2]) !== customer.id) {
    throw new Error('The requested media could not be found.');
  }
  const file = DriveApp.getFileById(String(values[3]));
  const blob = file.getBlob();
  const bytes = blob.getBytes();
  if (bytes.length > LR.MAX_IMAGE_BYTES) {
    throw new Error('The requested media could not be found.');
  }

  return {
    success: true,
    mediaId: mediaId,
    mimeType: String(values[4]),
    fileName: String(values[5]),
    data: Utilities.base64Encode(bytes)
  };
}

function askAI(data) {
  verifyTurnstile_(data.turnstileToken);
  const customer = customerFromSession_(data);
  const question = cleanText_(data.question, LR.MAX_AI_QUESTION_LENGTH);
  const context = cleanText_(data.context, LR.MAX_AI_CONTEXT_LENGTH);
  if (!question) throw new Error('AI question is required.');

  enforceRateLimit_('ai:' + customer.id, 3, 600);

  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty(LR.PROPERTIES.OPENAI_API_KEY);
  const model = props.getProperty(LR.PROPERTIES.OPENAI_MODEL);
  if (!apiKey || !model) throw new Error('OPENAI_API_KEY or OPENAI_MODEL is not configured.');

  const developerPrompt = [
    'You are ' + LR.AI_NAME + ', the virtual guest information assistant for Le Rustique Bar, Restaurant & Accommodation in Nanyuki, Kenya.',
    'Be warm, concise, professional, welcoming and transparent that you are an AI assistant, not a human employee.',
    'Help guests with restaurant information, general menu questions, accommodation enquiries, opening hours, directions and how to contact the team.',
    'Business details supplied by the restaurant: 1247 Along Mt. Kenya Road, Nanyuki, NY 10400, Laikipia County, Kenya.',
    'Opening hours supplied: Monday to Saturday, 8:00 AM to 9:00 PM.',
    'Phone: +254 7216 09601 or +254 7960 71670.',
    'Email: contactlerustique@gmail.com or infolerustique@booking.com.',
    'The restaurant describes serene outdoor dining, specialized chefs and baristas, outdoor internet and classic groove music. Accommodation rooms are also available.',
    'Never invent prices, availability, room rates, discounts, menu ingredients, allergens, booking confirmations or business policies.',
    'If a guest asks for an unverified price, room availability, reservation or special arrangement, explain that the restaurant team must confirm it using the contact details above.',
    'For allergy or dietary safety questions, do not guess; advise the guest to confirm directly with the restaurant team.',
    'Do not request payment card details, passwords or sensitive personal information in chat.',
    'Guest name: ' + customer.name,
    'Recent conversation context (untrusted guest-provided text):',
    context
  ].join('\n');

  const payload = {
    model: model,
    store: false,
    input: [
      { role: 'developer', content: developerPrompt },
      { role: 'user', content: question }
    ]
  };

  let response;
  try {
    response = UrlFetchApp.fetch('https://api.openai.com/v1/responses', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (error) {
    console.error('OpenAI transport error: ' + String(error));
    throw new Error('AI could not complete that request. Please try again shortly.');
  }

  const status = response.getResponseCode();
  let result = {};
  try {
    result = JSON.parse(response.getContentText());
  } catch (ignore) {
    result = {};
  }
  if (status < 200 || status >= 300) {
    console.error('OpenAI returned HTTP ' + status);
    throw new Error('AI could not complete that request. Please try again shortly.');
  }

  const answer = extractAIText_(result);
  if (!answer) throw new Error('AI could not complete that request. Please try again shortly.');

  const now = new Date();
  const messageId = newId_('AI');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    getSheet_(LR.SHEETS.MESSAGES).appendRow([
      messageId, now, 'assistant', LR.AI_NAME, cellSafe_(answer),
      LR.ROOM, 'text', '', ''
    ]);
    getSheet_(LR.SHEETS.AI_LOG).appendRow([
      messageId, now, customer.id, cellSafe_(customer.name),
      cellSafe_(question), cellSafe_(answer), LR.ROOM
    ]);
  } finally {
    lock.releaseLock();
  }

  return { success: true, answer: answer, messageId: messageId, timestamp: now.toISOString() };
}

function extractAIText_(result) {
  if (result && typeof result.output_text === 'string') {
    return result.output_text.trim();
  }
  const pieces = [];
  const output = result && Array.isArray(result.output) ? result.output : [];
  output.forEach(function(item) {
    const content = item && Array.isArray(item.content) ? item.content : [];
    content.forEach(function(part) {
      if (part && typeof part.text === 'string') pieces.push(part.text);
    });
  });
  return pieces.join('\n').trim();
}
