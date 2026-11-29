const BUILD = "LR-GATEWAY-20261129-01";

const ROUTES = [
  "/api/internal/gateway-health",
  "/api/v1/app",
  "/api/v1/stkpush",
  "/api/v1/stkpushquery",
  "/api/webhooks/mpesa"
];

function constantTimeTokenEqual(a,b) {
  a=String(a||""); b=String(b||"");
  if(a.length!==b.length) return false;
  let diff=0;
  for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, Idempotency-Key",
      "Vary": "Origin"
    };

    function respond(data, status = 200) {
      return new Response(JSON.stringify(data), {
        status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-LR-Gateway-Build": BUILD,
          ...cors
        }
      });
    }

    // CORS origin validation
    if (origin && origin !== env.ALLOWED_ORIGIN) {
      return respond({
        success: false,
        error: "Origin not allowed",
        build: BUILD
      }, 403);
    }

    // Browser preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    // Public Worker health check
    if (request.method === "GET" && url.pathname === "/health") {
      return respond({
        success: true,
        service: "Le Rustique Gateway",
        status: "online",
        build: BUILD,
        backendConfigured: Boolean(env.APPS_SCRIPT_EXEC_URL),
        signingConfigured: Boolean(env.GATEWAY_SECRET),
        callbackProtectionConfigured: Boolean(env.MPESA_CALLBACK_TOKEN)
      });
    }

    // Route validation
    if (request.method !== "POST" || !ROUTES.includes(url.pathname)) {
      return respond({
        success: false,
        error: "Route not found",
        diagnostic: {
          build: BUILD,
          method: request.method,
          pathname: url.pathname,
          routeRecognized: ROUTES.includes(url.pathname)
        }
      }, 404);
    }

    // Safaricom callback URL is protected by a bearer token held as a Worker secret.
    if (url.pathname === "/api/webhooks/mpesa") {
      const expected = String(env.MPESA_CALLBACK_TOKEN || "");
      const supplied = String(url.searchParams.get("token") || "");
      if (expected.length < 32) return respond({success:false,error:"M-Pesa callback protection is not configured",build:BUILD},503);
      if (!constantTimeTokenEqual(expected,supplied)) return respond({success:false,error:"Unauthorized M-Pesa callback",build:BUILD},401);
    }

    // Required server-side configuration
    if (!env.APPS_SCRIPT_EXEC_URL || !env.GATEWAY_SECRET) {
      return respond({
        success: false,
        error: "Gateway configuration incomplete",
        build: BUILD
      }, 503);
    }

    // Validate backend URL
    let backendUrl;

    try {
      backendUrl = new URL(env.APPS_SCRIPT_EXEC_URL);

      if (
        backendUrl.protocol !== "https:" ||
        backendUrl.hostname !== "script.google.com"
      ) {
        throw new Error("Invalid Apps Script URL");
      }
    } catch (error) {
      return respond({
        success: false,
        error: "Invalid Apps Script endpoint configuration"
      }, 503);
    }

    // Read and validate incoming JSON
    let payload;

    try {
      const rawBody = await request.text();

      if (!rawBody || rawBody.length > 100000) {
        return respond({
          success: false,
          error: "Invalid request body"
        }, 400);
      }

      payload = JSON.parse(rawBody);

      if (
        payload === null ||
        typeof payload !== "object" ||
        Array.isArray(payload)
      ) {
        return respond({
          success: false,
          error: "JSON payload must be an object"
        }, 400);
      }
    } catch (error) {
      return respond({
        success: false,
        error: "Invalid JSON"
      }, 400);
    }

    // Create gateway authentication envelope
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = crypto.randomUUID();

    const serializedPayload = JSON.stringify(payload);

    const bodyHashBuffer = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(serializedPayload)
    );

    const bodyHash = Array.from(new Uint8Array(bodyHashBuffer))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");

    const canonical = [
      timestamp,
      nonce,
      "POST",
      url.pathname,
      bodyHash
    ].join("\n");

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.GATEWAY_SECRET),
      {
        name: "HMAC",
        hash: "SHA-256"
      },
      false,
      ["sign"]
    );

    const signatureBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(canonical)
    );

    const signature = Array.from(new Uint8Array(signatureBuffer))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");

    const envelope = {
      gatewayVersion: 1,
      timestamp,
      nonce,
      method: "POST",
      route: url.pathname,
      bodyHash,
      signature,
      payload
    };

    // Forward signed request to Apps Script
    try {
      const upstream = await fetch(backendUrl.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(envelope),
        redirect: "follow"
      });

      const responseText = await upstream.text();

      let responseData;

      try {
        responseData = JSON.parse(responseText);
      } catch (error) {
        return respond({
          success: false,
          error: "Backend returned an invalid response",
          backendStatus: upstream.status,
          build: BUILD
        }, 502);
      }

      if (!upstream.ok) {
        return respond({
          success: false,
          error: "Backend request failed",
          backendStatus: upstream.status,
          backendResponse: responseData,
          build: BUILD
        }, 502);
      }

      return respond(responseData, 200);

    } catch (error) {
      return respond({
        success: false,
        error: "Backend temporarily unavailable",
        build: BUILD
      }, 502);
    }
  }
};
