import { AppError } from '../utils/AppError.js';

/**
 * Forward unmatched routes to the central error handler as 404 errors.
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 */
export function notFoundHandler(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}
