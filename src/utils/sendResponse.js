/**
 * Send a standardized API response matching `{ success, message, data, meta }`.
 * @param {import('express').Response} res
 * @param {object} options
 * @param {number} [options.statusCode=200]
 * @param {boolean} [options.success=true]
 * @param {string} [options.message='Success']
 * @param {unknown} [options.data=null]
 * @param {unknown} [options.meta=null]
 */
export function sendResponse(
  res,
  { statusCode = 200, success = true, message = 'Success', data = null, meta = null } = {}
) {
  return res.status(statusCode).json({
    success,
    message,
    data,
    meta,
  });
}
