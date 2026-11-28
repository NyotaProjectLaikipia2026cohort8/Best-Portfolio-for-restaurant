/*
Le Rustique guest registration diagnostic patch
Repository: NyotaProjectLaikipia2026cohort8/Best-Portfolio-for-restaurant

This is a PATCH FILE, not a replacement for the entire Apps Script project.
Copy only these three complete functions into the existing single Code.gs,
replacing the functions with the same names:
  1. doPost
  2. verifyTurnstile_
  3. registerCustomer

No M-Pesa, checkout, payment, order, chat, or spreadsheet schema functions
are changed by this patch. It adds a registration-only diagnosticCode to
the JSON response and safe diagnostic details to Apps Script execution logs.
It never logs the Turnstile token or secret.
*/

function doPost(e) {
  let route = '';
  let stage = 'read-request';
  let payload = {};

  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('A JSON request body is required.');
    }

    stage = 'parse-envelope';
    const envelope = JSON.parse(e.postData.contents);

    route = String(envelope.route || '');
    payload = envelope.payload || {};

    stage = 'verify-gateway';
    verifyGatewayEnvelope_(envelope);

    stage = 'dispatch';

    switch (route) {
      case '/api/internal/gateway-health':
        return jsonOutput({
          success: true,
          service: 'Le Rustique Apps Script Gateway',
          authenticated: true,
          paymentInitiated: false
        });

      case '/api/v1/app':
        return jsonOutput(dispatchLeRustiqueAppAction_(payload));

      case '/api/v1/stkpush':
        return jsonOutput(initiateStkPush(payload));

      case '/api/v1/stkpushquery':
        return jsonOutput(queryStkPushStatus(payload));

      case '/api/webhooks/mpesa':
        return jsonOutput(processMpesaCallbackFromGateway_(payload));

      default:
        throw new Error('Unsupported action.');
    }

  } catch (error) {
    const actualError = String(
      error && error.message ? error.message : error
    );

    console.error(
      'LR_GATEWAY_DIAGNOSTIC | stage=' + stage +
      ' | route=' + route +
      ' | error=' + actualError
    );

    const response = {
      success: false,
      message: safeErrorMessage(error)
    };

    // Registration-only diagnostic code; never disclose the raw exception.
    if (route === '/api/v1/app' &&
        payload &&
        payload.action === 'registerCustomer' &&
        error &&
        error.lrRegistrationStage) {
      response.diagnosticCode =
        'REGISTRATION_' +
        String(error.lrRegistrationStage).toUpperCase()
          .replace(/[^A-Z0-9]+/g, '_');
    }

    // Preserve the existing health-route diagnostic behaviour.
    if (route === '/api/internal/gateway-health') {
      response.debugStage = stage;
      response.debugError = actualError.substring(0, 240);
    }

    return jsonOutput(response);
  }
}


function verifyTurnstile_(token) {
  const secret = PropertiesService.getScriptProperties()
    .getProperty(LR.PROPERTIES.TURNSTILE_SECRET_KEY);

  if (!secret) {
    console.error('LR_TURNSTILE_DIAGNOSTIC | secretConfigured=false');
    throw new Error('TURNSTILE_SECRET_KEY is not configured.');
  }

  if (!token || String(token).length > 4096) {
    console.error(
      'LR_TURNSTILE_DIAGNOSTIC | tokenPresent=' + Boolean(token) +
      ' | tokenLength=' + (token ? String(token).length : 0)
    );
    throw new Error(
      'A valid anti-spam verification is required. Please try again.'
    );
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

  const httpCode = response.getResponseCode();
  if (httpCode < 200 || httpCode >= 300 || result.success !== true) {
    const errorCodes = Array.isArray(result['error-codes'])
      ? result['error-codes'].join(',')
      : 'unavailable';

    console.error(
      'LR_TURNSTILE_DIAGNOSTIC | http=' + httpCode +
      ' | success=' + String(result.success === true) +
      ' | errorCodes=' + errorCodes +
      ' | hostname=' + String(result.hostname || 'unavailable') +
      ' | action=' + String(result.action || 'unavailable')
    );

    throw new Error(
      'A valid anti-spam verification is required. Please try again.'
    );
  }

  console.log(
    'LR_TURNSTILE_DIAGNOSTIC | verification=passed' +
    ' | hostname=' + String(result.hostname || 'unavailable')
  );

  return true;
}


function registerCustomer(data) {
  let registrationStage = 'read-payload';

  try {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Registration data is missing.');
    }

    registrationStage = 'turnstile';
    verifyTurnstile_(data.turnstileToken);

    registrationStage = 'validate-details';
    const name = cleanText_(data.name, 80);
    const email = cleanText_(data.email, 160).toLowerCase();
    const consent = data.consent === true;

    if (!name || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      throw new Error('Name and a valid email address are required.');
    }

    if (!consent) {
      throw new Error(
        'Please accept the privacy notice before registering.'
      );
    }

    registrationStage = 'rate-limit';
    enforceRateLimit_('register:' + email, 3, 3600);

    registrationStage = 'open-customers-sheet';
    const sheet = getSheet_(LR.SHEETS.CUSTOMERS);

    registrationStage = 'prepare-customer';
    const token = issueSessionToken_();
    const customerId = newId_('C');
    const now = new Date();

    const row = [
      customerId,
      now,
      cellSafe_(name),
      cellSafe_(email),
      sha256_(token),
      'active',
      now,
      LR.CONSENT_VERSION
    ];

    registrationStage = 'write-customer';
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow(row);
    } finally {
      lock.releaseLock();
    }

    console.log(
      'LR_REGISTRATION_DIAGNOSTIC | result=success' +
      ' | stage=complete'
    );

    return {
      success: true,
      customer: { id: customerId, name: name },
      sessionToken: token,
      message: 'Your guest chat registration is complete.'
    };

  } catch (error) {
    const actualError = String(
      error && error.message ? error.message : error
    );

    console.error(
      'LR_REGISTRATION_DIAGNOSTIC | stage=' + registrationStage +
      ' | error=' + actualError
    );

    try {
      error.lrRegistrationStage = registrationStage;
    } catch (ignore) {
      // The gateway will still return its normal safe error message.
    }

    throw error;
  }
}
