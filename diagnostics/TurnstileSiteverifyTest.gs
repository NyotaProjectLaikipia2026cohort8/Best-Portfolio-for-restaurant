/**
 * Le Rustique — isolated Apps Script Siteverify diagnostic.
 *
 * Uses ONLY Cloudflare's published test secret and dummy token.
 * Does not read, modify, log, or replace TURNSTILE_SECRET_KEY.
 * Does not create customers, messages, orders, or payment transactions.
 *
 * Add this file to the existing Apps Script project, save, then run:
 * testLeRustiqueTurnstileSiteverify()
 */
function testLeRustiqueTurnstileSiteverify() {
  var testSecret = '1x0000000000000000000000000000000AA';
  var dummyToken = 'XXXX.DUMMY.TOKEN.XXXX';
  var response;

  try {
    response = UrlFetchApp.fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'post',
        payload: {
          secret: testSecret,
          response: dummyToken
        },
        muteHttpExceptions: true
      }
    );
  } catch (error) {
    var transportReport = {
      test: 'Apps Script → Cloudflare Siteverify',
      transport: 'FAILED',
      error: String(error && error.message ? error.message : error)
    };
    console.log('LR_TURNSTILE_TEST | ' + JSON.stringify(transportReport));
    return transportReport;
  }

  var body = {};
  try {
    body = JSON.parse(response.getContentText());
  } catch (ignore) {
    body = {};
  }

  var report = {
    test: 'Apps Script → Cloudflare Siteverify',
    httpStatus: response.getResponseCode(),
    success: body.success === true,
    errorCodes: body['error-codes'] || [],
    hostname: body.hostname || null,
    note: body.success === true
      ? 'PASS: Apps Script can reach Siteverify and Cloudflare accepts its official test credentials.'
      : 'FAIL: Siteverify responded, but the official test token was not accepted.'
  };

  console.log('LR_TURNSTILE_TEST | ' + JSON.stringify(report));
  return report;
}
