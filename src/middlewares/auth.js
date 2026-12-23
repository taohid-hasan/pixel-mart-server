import { fromNodeHeaders } from 'better-auth/node';
import { getAuth } from '../config/auth.js';
import { AppError } from '../utils/AppError.js';

/**
 * Build an Express middleware that authenticates the request via Better Auth session.
 * Rejects missing, invalid, or expired sessions with 401 and blocked users with 403.
 * @param {() => Promise<import('better-auth').Auth>} [authProvider]
 */
export function createVerifyToken(authProvider = getAuth) {
  return async function verifyToken(req, _res, next) {
    try {
      const auth = await authProvider();
      const sessionData = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!sessionData?.user || !sessionData?.session) {
        return next(new AppError(401, 'Unauthorized: authentication required'));
      }

      if (
        sessionData.session.expiresAt &&
        new Date(sessionData.session.expiresAt).getTime() <= Date.now()
      ) {
        return next(new AppError(401, 'Unauthorized: session has expired'));
      }

      if (sessionData.user.status === 'blocked') {
        return next(new AppError(403, 'Forbidden: your account has been blocked'));
      }

      req.user = sessionData.user;
      req.session = sessionData.session;
      return next();
    } catch (error) {
      if (error instanceof AppError) {
        return next(error);
      }
      return next(new AppError(401, 'Unauthorized: invalid or expired session'));
    }
  };
}

export const verifyToken = createVerifyToken();

/**
 * Build a role authorization middleware expecting `verifyToken` to have populated `req.user`.
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return function verifyRole(req, _res, next) {
    if (!req.user) {
      return next(new AppError(401, 'Unauthorized: authentication required'));
    }

    if (req.user.status === 'blocked') {
      return next(new AppError(403, 'Forbidden: your account has been blocked'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, `Forbidden: requires ${allowedRoles.join(' or ')} role`)
      );
    }

    return next();
  };
}

export const verifyAdmin = requireRole('admin');
export const verifySeller = requireRole('seller');
export const verifyBuyer = requireRole('buyer');
