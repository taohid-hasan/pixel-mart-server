import { sendResponse } from '../../utils/sendResponse.js';
import { getHealthStatus } from './health.service.js';

/**
 * Handle GET health check requests.
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 */
export async function checkHealth(_req, res) {
  const health = await getHealthStatus();

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Server is healthy',
    data: health,
  });
}
