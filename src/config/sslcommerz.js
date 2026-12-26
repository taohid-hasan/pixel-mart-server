import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

function getSslcBaseUrl(isLive) {
  return isLive ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com';
}

function assertSslcConfig(config = env) {
  if (!config.sslcStoreId || !config.sslcStorePassword) {
    throw new AppError(500, 'SSLCommerz store credentials are not configured');
  }
}

async function fetchWithTimeout(url, options, timeoutMs, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImpl(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new AppError(504, 'Payment gateway request timed out');
    }
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(502, 'Payment gateway request failed');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Initiate an SSLCommerz payment session and return the gateway URL and session key.
 * @param {Record<string, string | number>} payload
 * @param {{ config?: typeof env, fetchImpl?: typeof fetch }} [deps]
 */
export async function initSslcPayment(payload, { config = env, fetchImpl = fetch } = {}) {
  assertSslcConfig(config);

  const formBody = new URLSearchParams({
    store_id: config.sslcStoreId,
    store_passwd: config.sslcStorePassword,
    ...Object.fromEntries(
      Object.entries(payload).map(([k, v]) => [k, String(v ?? '')])
    ),
  });

  const url = `${getSslcBaseUrl(config.sslcIsLive)}/gwprocess/v4/api.php`;
  const timeoutMs = Number(config.sslcTimeoutMs) > 0 ? Number(config.sslcTimeoutMs) : 10000;
  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
    },
    timeoutMs,
    fetchImpl
  );

  if (!response.ok) {
    throw new AppError(502, `SSLCommerz init failed with status ${response.status}`);
  }

  const data = await response.json();
  if (data?.status !== 'SUCCESS' || !data?.GatewayPageURL) {
    throw new AppError(
      502,
      data?.failedreason || 'Failed to initiate SSLCommerz payment session'
    );
  }

  return {
    gatewayUrl: data.GatewayPageURL,
    sessionKey: data.sessionkey ?? null,
  };
}

/**
 * Validate a transaction with the SSLCommerz validation API.
 * @param {string} valId
 * @param {{ config?: typeof env, fetchImpl?: typeof fetch }} [deps]
 */
export async function validateSslcTransaction(
  valId,
  { config = env, fetchImpl = fetch } = {}
) {
  assertSslcConfig(config);

  if (!valId || typeof valId !== 'string') {
    throw new AppError(400, 'Missing SSLCommerz validation ID (val_id)');
  }

  const params = new URLSearchParams({
    val_id: valId,
    store_id: config.sslcStoreId,
    store_passwd: config.sslcStorePassword,
    format: 'json',
  });

  const url = `${getSslcBaseUrl(config.sslcIsLive)}/validator/api/validationserverAPI.php?${params.toString()}`;
  const timeoutMs = Number(config.sslcTimeoutMs) > 0 ? Number(config.sslcTimeoutMs) : 10000;
  const response = await fetchWithTimeout(
    url,
    { method: 'GET' },
    timeoutMs,
    fetchImpl
  );

  if (!response.ok) {
    throw new AppError(
      502,
      `SSLCommerz validation API failed with status ${response.status}`
    );
  }

  return response.json();
}
