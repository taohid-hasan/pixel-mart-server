import { env } from '../config/env.js';
import { sendResponse } from '../utils/sendResponse.js';

/**
 * Normalize thrown errors into consistent `{ success, message, data, meta }` responses.
 * @param {unknown} err
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 */
export function errorHandler(err, _req, res, _next) {
  let statusCode = err?.statusCode || err?.status || 500;
  let message = err?.message || 'Internal server error';
  let meta = null;

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    statusCode = 400;
    message = 'Invalid JSON payload';
  } else if (err?.code === 11000) {
    statusCode = 409;
    message = 'Duplicate resource conflict';
  } else if (err?.name === 'BSONError') {
    statusCode = 400;
    message = 'Invalid identifier format';
  }

  if (statusCode >= 500) {
    console.error('[Error]', err);
    if (env.isProduction && !err?.isOperational) {
      message = 'Internal server error';
    }
  }

  if (!env.isProduction && err?.details) {
    meta = { details: err.details };
  } else if (err?.isOperational && err?.details) {
    meta = { details: err.details };
  }

  return sendResponse(res, {
    statusCode,
    success: false,
    message,
    data: null,
    meta,
  });
}
