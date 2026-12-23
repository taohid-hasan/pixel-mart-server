export class AppError extends Error {
  /**
   * Create an operational HTTP error handled by the central error middleware.
   * @param {number} statusCode
   * @param {string} message
   * @param {unknown} [details=null]
   */
  constructor(statusCode, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}
