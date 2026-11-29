const LR_PAYMENT = Object.freeze({
  SHEET: 'Transactions',
  HEADERS: [
    'transactionId',
    'createdAt',
    'updatedAt',
    'orderId',
    'customerId',
    'phone',
    'amountKes',
    'status',
    'merchantRequestId',
    'checkoutRequestId',
    'mpesaReceiptNumber',
    'resultCode',
    'resultDescription',
    'rawResponse',
    'idempotencyKey',
    'source',
    'callbackAt',
    'transactionDate'
  ],
  PROPERTIES: {
    ENV: 'MPESA_ENV',
    CONSUMER_KEY: 'MPESA_CONSUMER_KEY',
    CONSUMER_SECRET: 'MPESA_CONSUMER_SECRET',
    STORE_NUMBER: 'MPESA_STORE_NUMBER',
    LEGACY_SHORTCODE: 'MPESA_SHORTCODE',
    TILL_NUMBER: 'MPESA_TILL_NUMBER',
    PASSKEY: 'MPESA_PASSKEY',
    CALLBACK_URL: 'MPESA_CALLBACK_URL'
  },
  MAX_AMOUNT_KES: 100000,
  TOKEN_CACHE_SECONDS: 3300,
  PENDING_STATUSES: ['INITIATING', 'PENDING', 'REVIEW_REQUIRED'],
  FINAL_STATUSES: ['COMPLETED', 'FAILED', 'CANCELLED']
});


/* ------------------------------------------------------------------
   INITIALIZATION
   ------------------------------------------------------------------ */

/**
 * Run manually once after adding this file.
 * Adds Transactions to the existing Le Rustique spreadsheet.
 * Does not create another spreadsheet.
 */
function initializeLeRustiquePayments() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(LR_PAYMENT.SHEET);

  if (!sheet) {
    sheet = ss.insertSheet(LR_PAYMENT.SHEET);
    sheet.getRange(1, 1, 1, LR_PAYMENT.HEADERS.length)
      .setValues([LR_PAYMENT.HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    const actual = sheet.getRange(
      1, 1, 1, LR_PAYMENT.HEADERS.length
    ).getValues()[0];

    if (actual.join('|') !== LR_PAYMENT.HEADERS.join('|')) {
      throw new Error(
        'Transactions already exists with unexpected columns. ' +
        'No changes were made.'
      );
    }
  }

  return {
    success: true,
    message: 'M-Pesa transaction ledger initialized.',
    sheet: LR_PAYMENT.SHEET
  };
}


/* ------------------------------------------------------------------
   CONFIGURATION AND DAR AJA CONNECTION
   ------------------------------------------------------------------ */

function mpesaConfig_() {
  const props = PropertiesService.getScriptProperties();
  const env = String(
    props.getProperty(LR_PAYMENT.PROPERTIES.ENV) || ''
  ).trim().toLowerCase();

  if (env !== 'sandbox' && env !== 'production') {
    throw new Error('M-Pesa environment is not configured.');
  }

  const config = {
    env: env,
    baseUrl: env === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke',
    consumerKey: props.getProperty(
      LR_PAYMENT.PROPERTIES.CONSUMER_KEY
    ),
    consumerSecret: props.getProperty(
      LR_PAYMENT.PROPERTIES.CONSUMER_SECRET
    ),
    storeNumber: props.getProperty(LR_PAYMENT.PROPERTIES.STORE_NUMBER) ||
      props.getProperty(LR_PAYMENT.PROPERTIES.LEGACY_SHORTCODE),
    tillNumber: props.getProperty(LR_PAYMENT.PROPERTIES.TILL_NUMBER),
    passkey: props.getProperty(
      LR_PAYMENT.PROPERTIES.PASSKEY
    ),
    callbackUrl: props.getProperty(
      LR_PAYMENT.PROPERTIES.CALLBACK_URL
    )
  };

  if (
    !config.consumerKey ||
    !config.consumerSecret ||
    !config.storeNumber ||
    !config.tillNumber ||
    !config.passkey ||
    !config.callbackUrl
  ) {
    throw new Error('M-Pesa payment configuration is incomplete.');
  }

  if (!/^\d{5,8}$/.test(String(config.storeNumber)) || !/^\d{5,8}$/.test(String(config.tillNumber))) {
    throw new Error('M-Pesa Store Number and Buy Goods Till Number must contain 5 to 8 digits.');
  }
  if (!/^https:\/\//i.test(config.callbackUrl)) {
    throw new Error('M-Pesa callback URL must use HTTPS.');
  }

  return config;
}


function getDarajaAccessToken_() {
  const config = mpesaConfig_();
  const cache = CacheService.getScriptCache();
  const cacheKey = 'lr_mpesa_token_' + config.env;

  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const basic = Utilities.base64Encode(
    config.consumerKey + ':' + config.consumerSecret
  );

  const response = UrlFetchApp.fetch(
    config.baseUrl +
      '/oauth/v1/generate?grant_type=client_credentials',
    {
      method: 'get',
      headers: {
        Authorization: 'Basic ' + basic
      },
      muteHttpExceptions: true
    }
  );

  const status = response.getResponseCode();
  let result = {};

  try {
    result = JSON.parse(response.getContentText());
  } catch (ignore) {
    result = {};
  }

  if (
    status < 200 ||
    status >= 300 ||
    !result.access_token
  ) {
    console.error(
      'Daraja OAuth failed. HTTP status: ' + status
    );
    throw new Error(
      'M-Pesa authentication is temporarily unavailable.'
    );
  }

  const expiresIn = Math.max(
    60,
    Number(result.expires_in || 3600) - 120
  );

  cache.put(
    cacheKey,
    String(result.access_token),
    Math.min(expiresIn, LR_PAYMENT.TOKEN_CACHE_SECONDS)
  );

  return String(result.access_token);
}


function mpesaTimestamp_() {
  return Utilities.formatDate(
    new Date(),
    'Africa/Nairobi',
    'yyyyMMddHHmmss'
  );
}


function mpesaPassword_(shortcode, passkey, timestamp) {
  return Utilities.base64Encode(
    String(shortcode) + String(passkey) + String(timestamp)
  );
}


function mpesaFetchJson_(url, method, payload, accessToken) {
  const options = {
    method: method,
    headers: {
      Authorization: 'Bearer ' + accessToken
    },
    muteHttpExceptions: true
  };

  if (payload !== null && payload !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }

  const response = UrlFetchApp.fetch(url, options);
  const status = response.getResponseCode();
  let body = {};

  try {
    body = JSON.parse(response.getContentText());
  } catch (ignore) {
    body = {};
  }

  if (status < 200 || status >= 300) {
    console.error(
      'Daraja API HTTP ' + status + ': ' +
      JSON.stringify(body).slice(0, 1000)
    );
    throw new Error(
      'M-Pesa could not process the request. Please try again.'
    );
  }

  return body;
}


/* ------------------------------------------------------------------
   TRANSACTION LEDGER HELPERS
   ------------------------------------------------------------------ */

function paymentSheet_() {
  const sheet = getSpreadsheet_().getSheetByName(
    LR_PAYMENT.SHEET
  );

  if (!sheet) {
    throw new Error(
      'Payment ledger is not initialized. ' +
      'Run initializeLeRustiquePayments().'
    );
  }

  return sheet;
}


function paymentTransactionByCheckout_(checkoutRequestId) {
  const sheet = paymentSheet_();
  const row = findRowByValue_(sheet, 10, checkoutRequestId);

  if (!row) return null;

  return {
    row: row,
    values: sheet.getRange(
      row, 1, 1, LR_PAYMENT.HEADERS.length
    ).getValues()[0]
  };
}


function paymentTransactionById_(transactionId) {
  const sheet = paymentSheet_();
  const row = findRowByValue_(sheet, 1, transactionId);

  if (!row) return null;

  return {
    row: row,
    values: sheet.getRange(
      row, 1, 1, LR_PAYMENT.HEADERS.length
    ).getValues()[0]
  };
}


function paymentUpdateTransaction_(row, updates) {
  const sheet = paymentSheet_();
  const range = sheet.getRange(
    row, 1, 1, LR_PAYMENT.HEADERS.length
  );
  const values = range.getValues()[0];

  Object.keys(updates).forEach(function(key) {
    const column = Number(key);
    values[column - 1] = updates[key];
  });

  values[2] = new Date();
  range.setValues([values]);
}


function paymentSafeJson_(value) {
  let text = '';
  try {
    text = JSON.stringify(value);
  } catch (ignore) {
    text = '{"unserializable":true}';
  }
  return String(text).slice(0, 45000);
}


function paymentFindOrder_(orderId) {
  const sheet = getSheet_(LR_ORDER.SHEETS.ORDERS);
  const row = findRowByValue_(sheet, 1, orderId);

  if (!row) return null;

  return {
    sheet: sheet,
    row: row,
    values: sheet.getRange(row, 1, 1, 18).getValues()[0]
  };
}


function paymentSetOrderStatus_(order, paymentStatus) {
  // Orders column 16 = paymentStatus.
  order.sheet.getRange(order.row, 16).setValue(paymentStatus);
}


function paymentAppendOrderEvent_(
  orderId,
  customerId,
  eventType,
  details
) {
  const sheet = getSheet_(LR_ORDER.SHEETS.EVENTS);

  sheet.appendRow([
    newId_('ORD-EVT'),
    orderId,
    new Date(),
    customerId || 'SYSTEM',
    eventType,
    cellSafe_(cleanText_(details, 500))
  ]);
}


/* ------------------------------------------------------------------
   INITIATE STK PUSH
   ------------------------------------------------------------------ */

/**
 * Authenticated customer action.
 *
 * Expected request:
 * {
 *   "action": "initiateStkPush",
 *   "customerId": "C-...",
 *   "sessionToken": "...",
 *   "orderId": "LR-...",
 *   "phone": "2547...",
 *   "turnstileToken": "..."
 * }
 *
 * Amount, account reference and transaction description are
 * derived from the server-side order, never trusted from the browser.
 */
/**
 * Payment-specific Turnstile verification: only this site's visible checkout
 * widget token for the mpesa_payment action is accepted.
 */
function verifyPaymentTurnstile_(token) {
  const secret = PropertiesService.getScriptProperties().getProperty(LR.PROPERTIES.TURNSTILE_SECRET_KEY);
  if (!secret || !token || String(token).length > 4096) throw new Error('A valid anti-spam verification is required. Please try again.');
  const response = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'post',payload:{secret:secret,response:String(token)},muteHttpExceptions:true
  });
  let result={};
  try { result=JSON.parse(response.getContentText()); } catch (_) {}
  if(response.getResponseCode()<200||response.getResponseCode()>=300||result.success!==true||
     result.action!=='mpesa_payment'||result.hostname!=='nyotaprojectlaikipia2026cohort8.github.io'){
    throw new Error('A valid Le Rustique payment verification is required. Please try again.');
  }
  return true;
}

function initiateStkPush(data) {
  verifyPaymentTurnstile_(data.turnstileToken);

  const customer = customerFromSession_(data);
  enforceRateLimit_('mpesa-init:' + customer.id, 4, 600);

  const orderId = cleanText_(data.orderId, 80);
  if (!orderId) {
    throw new Error('A valid order ID is required.');
  }

  const phone = lrOrderPhone_(
    data.phone || ''
  );

  const config = mpesaConfig_();
  const lock = LockService.getScriptLock();

  let transactionId;
  let transactionRow;
  let amount;
  let timestamp;
  let password;

  lock.waitLock(10000);

  try {
    const order = paymentFindOrder_(orderId);

    if (!order || String(order.values[2]) !== customer.id) {
      throw new Error('The requested order could not be found.');
    }

    const orderTotal = Number(order.values[13]);
    const orderPaymentMethod = String(order.values[14] || '');
    const orderPaymentStatus = String(order.values[15] || '');

    if (
      !Number.isInteger(orderTotal) ||
      orderTotal < 1 ||
      orderTotal > LR_PAYMENT.MAX_AMOUNT_KES
    ) {
      throw new Error('The order total is not valid for payment.');
    }

    if (orderPaymentMethod !== 'mpesa') {
      throw new Error(
        'This order does not have M-Pesa selected as its payment method.'
      );
    }

    if (orderPaymentStatus === 'PAID') {
      throw new Error('This order has already been paid.');
    }

    // Do not create a second live STK request for an order.
    const ledger = paymentSheet_();
    const lastRow = ledger.getLastRow();

    if (lastRow >= 2) {
      const rows = ledger.getRange(
        2, 1, lastRow - 1, LR_PAYMENT.HEADERS.length
      ).getValues();

      for (let i = rows.length - 1; i >= 0; i--) {
        const row = rows[i];

        if (
          String(row[3]) === orderId &&
          LR_PAYMENT.PENDING_STATUSES.indexOf(String(row[7])) >= 0
        ) {
          throw new Error(
            'A payment request for this order is already being processed. ' +
            'Check its status before trying again.'
          );
        }
      }
    }

    amount = orderTotal;
    transactionId = newId_('PAY');
    timestamp = mpesaTimestamp_();
    password = mpesaPassword_(
      config.storeNumber,
      config.passkey,
      timestamp
    );

    const now = new Date();

    ledger.appendRow([
      transactionId,
      now,
      now,
      orderId,
      customer.id,
      phone,
      amount,
      'INITIATING',
      '',
      '',
      '',
      '',
      '',
      '',
      'order:' + orderId,
      'CUSTOMER_STK_PUSH',
      '',
      ''
    ]);

    transactionRow = ledger.getLastRow();

  } finally {
    lock.releaseLock();
  }

  // Make the external network request outside the spreadsheet lock.
  let darajaResult;

  try {
    const token = getDarajaAccessToken_();

    const payload = {
      BusinessShortCode: config.storeNumber,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerBuyGoodsOnline',
      Amount: amount,
      PartyA: phone,
      PartyB: config.tillNumber,
      PhoneNumber: phone,
      CallBackURL: config.callbackUrl,
      AccountReference: orderId.slice(0, 12),
      TransactionDesc: 'Le Rustique order ' + orderId.slice(-12)
    };

    darajaResult = mpesaFetchJson_(
      config.baseUrl + '/mpesa/stkpush/v1/processrequest',
      'post',
      payload,
      token
    );

  } catch (error) {
    const failureLock = LockService.getScriptLock();
    failureLock.waitLock(10000);

    try {
      paymentUpdateTransaction_(transactionRow, {
        8: 'REVIEW_REQUIRED',
        13: 'Daraja request outcome is uncertain; reconcile before retrying. ' + cleanText_(error.message, 350)
      });
    } finally {
      failureLock.releaseLock();
    }

    throw error;
  }

  const accepted =
    String(darajaResult.ResponseCode) === '0' &&
    !!darajaResult.CheckoutRequestID;

  const updateLock = LockService.getScriptLock();
  updateLock.waitLock(10000);

  try {
    paymentUpdateTransaction_(transactionRow, {
      8: accepted ? 'PENDING' : 'INITIATION_FAILED',
      9: String(darajaResult.MerchantRequestID || ''),
      10: String(darajaResult.CheckoutRequestID || ''),
      12: String(darajaResult.ResponseCode || ''),
      13: cleanText_(
        darajaResult.ResponseDescription ||
        darajaResult.errorMessage ||
        'No response description supplied.',
        500
      ),
      14: paymentSafeJson_(darajaResult)
    });

    if (accepted) {
      const order = paymentFindOrder_(orderId);
      if (order && String(order.values[2]) === customer.id) {
        paymentSetOrderStatus_(order, 'PENDING');
        paymentAppendOrderEvent_(
          orderId,
          customer.id,
          'MPESA_STK_INITIATED',
          'M-Pesa payment prompt accepted by Daraja. Awaiting customer payment result.'
        );
      }
    }

  } finally {
    updateLock.releaseLock();
  }

  if (!accepted) {
    throw new Error(
      'M-Pesa did not accept the payment request. Please try again.'
    );
  }

  return {
    success: true,
    transaction: {
      id: transactionId,
      orderId: orderId,
      amountKes: amount,
      phone: phone,
      status: 'PENDING',
      checkoutRequestId: String(darajaResult.CheckoutRequestID)
    },
    message:
      'Payment prompt sent. Enter your M-Pesa PIN on your phone. ' +
      'Your order will only be marked paid after confirmation.'
  };
}


/* ------------------------------------------------------------------
   QUERY PAYMENT STATUS
   ------------------------------------------------------------------ */

/**
 * Authenticated customer action.
 * The customer supplies an order ID, not an arbitrary checkout ID.
 */
function queryStkPushStatus(data) {
  const customer = customerFromSession_(data);
  enforceRateLimit_('mpesa-query:' + customer.id, 20, 300);

  const orderId = cleanText_(data.orderId, 80);
  if (!orderId) {
    throw new Error('A valid order ID is required.');
  }

  const order = paymentFindOrder_(orderId);
  if (!order || String(order.values[2]) !== customer.id) {
    throw new Error('The requested order could not be found.');
  }

  const ledger = paymentSheet_();
  const lastRow = ledger.getLastRow();

  if (lastRow < 2) {
    return {
      success: true,
      status: 'NOT_STARTED',
      orderId: orderId
    };
  }

  const rows = ledger.getRange(
    2, 1, lastRow - 1, LR_PAYMENT.HEADERS.length
  ).getValues();

  let transaction = null;

  for (let i = rows.length - 1; i >= 0; i--) {
    if (
      String(rows[i][3]) === orderId &&
      String(rows[i][4]) === customer.id
    ) {
      transaction = {
        row: i + 2,
        values: rows[i]
      };
      break;
    }
  }

  if (!transaction) {
    return {
      success: true,
      status: 'NOT_STARTED',
      orderId: orderId
    };
  }

  const currentStatus = String(transaction.values[7]);
  const checkoutId = String(transaction.values[9] || '');

  if (
    LR_PAYMENT.FINAL_STATUSES.indexOf(currentStatus) >= 0 ||
    !checkoutId
  ) {
    return {
      success: true,
      orderId: orderId,
      transactionId: String(transaction.values[0]),
      status: currentStatus,
      receiptNumber: String(transaction.values[10] || '')
    };
  }

  const config = mpesaConfig_();
  const timestamp = mpesaTimestamp_();
  const password = mpesaPassword_(
    config.storeNumber,
    config.passkey,
    timestamp
  );

  const payload = {
    BusinessShortCode: config.storeNumber,
    Password: password,
    Timestamp: timestamp,
    CheckoutRequestID: checkoutId
  };

  let result;

  try {
    const token = getDarajaAccessToken_();

    result = mpesaFetchJson_(
      config.baseUrl + '/mpesa/stkpushquery/v1/query',
      'post',
      payload,
      token
    );
  } catch (error) {
    // A temporary query failure must not turn a pending payment into FAILED.
    console.error('M-Pesa query error: ' + String(error));
    return {
      success: true,
      orderId: orderId,
      transactionId: String(transaction.values[0]),
      status: currentStatus,
      message: 'Payment is still being checked. Please try again shortly.'
    };
  }

  const resultCode = String(
    result.ResultCode === undefined ? '' : result.ResultCode
  );

  // STK Query ResultCode 0 indicates the query request was processed; it is
  // not, by itself, proof that the customer paid. Only a validated successful
  // STK callback (or a separately implemented authoritative reconciliation)
  // may move this transaction to COMPLETED / order paymentStatus PAID.
  const queryLock = LockService.getScriptLock();
  queryLock.waitLock(10000);
  try {
    paymentUpdateTransaction_(transaction.row, {
      12: resultCode,
      13: cleanText_(result.ResultDesc || result.ResponseDescription || '', 500),
      14: paymentSafeJson_(result)
    });
  } finally {
    queryLock.releaseLock();
  }

  const refreshed = paymentTransactionById_(
    String(transaction.values[0])
  );

  return {
    success: true,
    orderId: orderId,
    transactionId: String(transaction.values[0]),
    status: refreshed
      ? String(refreshed.values[7])
      : currentStatus,
    receiptNumber: refreshed
      ? String(refreshed.values[10] || '')
      : ''
  };
}


function paymentFinalizeFromQuery_(transactionRow, order, result) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = paymentSheet_();
    const values = sheet.getRange(
      transactionRow, 1, 1, LR_PAYMENT.HEADERS.length
    ).getValues()[0];

    const existingStatus = String(values[7]);

    if (existingStatus === 'COMPLETED') return;
    if (existingStatus === 'FAILED' || existingStatus === 'CANCELLED') {
      return;
    }

    paymentUpdateTransaction_(transactionRow, {
      8: 'COMPLETED',
      12: '0',
      13: cleanText_(result.ResultDesc || 'Payment confirmed by Daraja query.', 500),
      14: paymentSafeJson_(result)
    });

    paymentSetOrderStatus_(order, 'PAID');

    paymentAppendOrderEvent_(
      String(order.values[0]),
      String(order.values[2]),
      'MPESA_PAYMENT_CONFIRMED',
      'Payment confirmed by Daraja STK Push Query.'
    );

  } finally {
    lock.releaseLock();
  }
}


/* ------------------------------------------------------------------
   CALLBACK PROCESSING
   ------------------------------------------------------------------ */

/**
 * Internal callback handler.
 *
 * IMPORTANT:
 * Call this only after the consolidated doPost router has:
 * 1. Verified the Cloudflare Worker HMAC envelope.
 * 2. Verified timestamp and nonce/replay protection.
 * 3. Confirmed the route is mpesa_callback.
 *
 * Daraja does not provide an application HMAC signature for this
 * callback. Security therefore relies on the Worker-owned HTTPS
 * callback URL, signed Worker forwarding, and strict correlation
 * with a transaction previously initiated by this backend.
 *
 * Expected argument: the parsed Daraja callback JSON object.
 */
function processMpesaCallbackFromGateway_(callbackPayload) {
  const callback = callbackPayload &&
    callbackPayload.Body &&
    callbackPayload.Body.stkCallback;

  if (!callback || !callback.CheckoutRequestID) {
    throw new Error('Invalid M-Pesa callback payload.');
  }

  const checkoutId = String(callback.CheckoutRequestID);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const found = paymentTransactionByCheckout_(checkoutId);

    if (!found) {
      console.error(
        'Unmatched M-Pesa callback: ' + checkoutId
      );
      throw new Error('The payment callback could not be matched.');
    }

    const values = found.values;
    const existingStatus = String(values[7]);
    const orderId = String(values[3]);
    const customerId = String(values[4]);
    const expectedAmount = Number(values[6]);
    const expectedPhone = String(values[5]);

    // Never let a duplicate or late callback overwrite a final state.
    if (LR_PAYMENT.FINAL_STATUSES.indexOf(existingStatus) >= 0) {
      return {
        success: true,
        duplicate: true,
        status: existingStatus
      };
    }

    const resultCode = String(callback.ResultCode);
    const resultDescription = cleanText_(
      callback.ResultDesc || '',
      500
    );

    let metadata = {};
    const items = callback.CallbackMetadata &&
      Array.isArray(callback.CallbackMetadata.Item)
      ? callback.CallbackMetadata.Item
      : [];

    items.forEach(function(item) {
      if (item && item.Name) {
        metadata[String(item.Name)] = item.Value;
      }
    });

    const callbackAmount = Number(metadata.Amount);
    const callbackPhone = metadata.PhoneNumber === undefined
      ? ''
      : String(metadata.PhoneNumber);

    // Successful callbacks must match the expected amount and phone.
    if (resultCode === '0') {
      if (
        !Number.isFinite(callbackAmount) ||
        callbackAmount !== expectedAmount
      ) {
        paymentUpdateTransaction_(found.row, {
          8: 'REVIEW_REQUIRED',
          12: resultCode,
          13: 'Callback amount did not match the order.',
          14: paymentSafeJson_(callbackPayload),
          17: new Date()
        });

        console.error(
          'M-Pesa amount mismatch for transaction ' + String(values[0])
        );

        return {
          success: false,
          status: 'REVIEW_REQUIRED'
        };
      }

      let normalizedCallbackPhone = '';
      let normalizedExpectedPhone = '';
      try {
        normalizedCallbackPhone = lrOrderPhone_(callbackPhone);
        normalizedExpectedPhone = lrOrderPhone_(expectedPhone);
      } catch (ignorePhoneFormat) {
        normalizedCallbackPhone = '';
      }
      if (
        !normalizedCallbackPhone ||
        normalizedCallbackPhone !== normalizedExpectedPhone
      ) {
        paymentUpdateTransaction_(found.row, {
          8: 'REVIEW_REQUIRED',
          12: resultCode,
          13: 'Callback phone did not match the payment request.',
          14: paymentSafeJson_(callbackPayload),
          17: new Date()
        });

        console.error(
          'M-Pesa phone mismatch for transaction ' + String(values[0])
        );

        return {
          success: false,
          status: 'REVIEW_REQUIRED'
        };
      }

      const receipt = cleanText_(
        metadata.MpesaReceiptNumber || '',
        40
      );

      if (!receipt) {
        paymentUpdateTransaction_(found.row, {
          8: 'REVIEW_REQUIRED',
          12: resultCode,
          13: 'Successful callback did not contain an M-Pesa receipt.',
          14: paymentSafeJson_(callbackPayload),
          17: new Date()
        });

        return {
          success: false,
          status: 'REVIEW_REQUIRED'
        };
      }

      // Prevent one receipt from being applied to multiple payments.
      const duplicateReceipt = paymentFindReceipt_(receipt);

      if (
        duplicateReceipt &&
        duplicateReceipt.row !== found.row
      ) {
        paymentUpdateTransaction_(found.row, {
          8: 'REVIEW_REQUIRED',
          12: resultCode,
          13: 'M-Pesa receipt is already linked to another transaction.',
          14: paymentSafeJson_(callbackPayload),
          17: new Date()
        });

        return {
          success: false,
          status: 'REVIEW_REQUIRED'
        };
      }

      const order = paymentFindOrder_(orderId);

      if (
        !order ||
        String(order.values[2]) !== customerId ||
        Number(order.values[13]) !== expectedAmount
      ) {
        paymentUpdateTransaction_(found.row, {
          8: 'REVIEW_REQUIRED',
          12: resultCode,
          13: 'Order correlation failed during payment callback.',
          14: paymentSafeJson_(callbackPayload),
          17: new Date()
        });

        return {
          success: false,
          status: 'REVIEW_REQUIRED'
        };
      }

      if (String(order.values[15]) === 'PAID') {
        paymentUpdateTransaction_(found.row, {
          8: 'REVIEW_REQUIRED',
          12: resultCode,
          13: 'Order is already marked paid by another transaction.',
          14: paymentSafeJson_(callbackPayload),
          17: new Date()
        });

        return {
          success: false,
          status: 'REVIEW_REQUIRED'
        };
      }

      const transactionDate = metadata.TransactionDate
        ? String(metadata.TransactionDate)
        : '';

      paymentUpdateTransaction_(found.row, {
        8: 'COMPLETED',
        11: receipt,
        12: resultCode,
        13: resultDescription,
        14: paymentSafeJson_(callbackPayload),
        17: new Date(),
        18: transactionDate
      });

      paymentSetOrderStatus_(order, 'PAID');

      paymentAppendOrderEvent_(
        orderId,
        customerId,
        'MPESA_PAYMENT_CONFIRMED',
        'M-Pesa payment confirmed. Receipt: ' + receipt
      );

      return {
        success: true,
        status: 'COMPLETED',
        orderId: orderId
      };
    }

    // Non-zero callback result: payment was not completed.
    paymentUpdateTransaction_(found.row, {
      8: 'FAILED',
      12: resultCode,
      13: resultDescription,
      14: paymentSafeJson_(callbackPayload),
      17: new Date()
    });

    const order = paymentFindOrder_(orderId);

    if (
      order &&
      String(order.values[2]) === customerId &&
      String(order.values[15]) !== 'PAID'
    ) {
      paymentSetOrderStatus_(order, 'FAILED');

      paymentAppendOrderEvent_(
        orderId,
        customerId,
        'MPESA_PAYMENT_FAILED',
        'M-Pesa payment was not completed: ' + resultDescription
      );
    }

    return {
      success: true,
      status: 'FAILED',
      orderId: orderId
    };

  } finally {
    lock.releaseLock();
  }
}


function paymentFindReceipt_(receipt) {
  const sheet = paymentSheet_();
  if (sheet.getLastRow() < 2) return null;

  const row = findRowByValue_(sheet, 11, receipt);
  return row ? { row: row } : null;
}
