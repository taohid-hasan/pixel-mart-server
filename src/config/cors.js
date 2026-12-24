import cors from 'cors';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser requests (server-to-server, curl, health checks) without an Origin header.
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (env.allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    return callback(new AppError(403, `Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

const strictCors = cors(corsOptions);

/**
 * Enforce CLIENT_URL CORS across API routes while allowing gateway form-POST callbacks.
 */
export function corsMiddleware(req, res, next) {
  if (req.path.startsWith('/api/orders/payment/')) {
    return next();
  }
  return strictCors(req, res, next);
}
