import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { ObjectId } from 'mongodb';
import { connectDB, getClient } from './db.js';
import { env } from './env.js';

const PASSWORD_PATHS = new Set([
  '/sign-up/email',
  '/change-password',
  '/reset-password',
  '/set-password',
]);

const BLOCKED_CHECK_PATHS = new Set([
  '/update-user',
  '/change-password',
  '/set-password',
  '/delete-user',
]);

let authInstance = null;
let authPromise = null;

/**
 * Enforce server-side password policy: min 6 chars with uppercase and lowercase.
 * @param {unknown} password
 */
export function validatePasswordStrength(password) {
  if (
    typeof password !== 'string' ||
    password.length < 6 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password)
  ) {
    throw APIError.from('BAD_REQUEST', {
      message:
        'Password must be at least 6 characters long and contain at least one uppercase and one lowercase letter',
      code: 'INVALID_PASSWORD_STRENGTH',
    });
  }
}

/**
 * Create a Better Auth instance bound to the given MongoDB database and client.
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').MongoClient | null} [client]
 * @param {object} [adapterOptions]
 */
export function createAuth(db, client = null, adapterOptions = {}) {
  const trustedOrigins = env.serverUrl
    ? [...new Set([...env.allowedOrigins, env.serverUrl])]
    : env.allowedOrigins;

  const hasGoogleCredentials = Boolean(env.googleClientId && env.googleClientSecret);

  return betterAuth({
    baseURL: env.clientUrl,
    basePath: '/api/auth',
    secret: env.betterAuthSecret,
    trustedOrigins,
    database: mongodbAdapter(db, {
      ...(client ? { client } : {}),
      ...adapterOptions,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    ...(hasGoogleCredentials
      ? {
          socialProviders: {
            google: {
              clientId: env.googleClientId,
              clientSecret: env.googleClientSecret,
            },
          },
        }
      : {}),
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'buyer',
          input: false,
        },
        status: {
          type: 'string',
          required: false,
          defaultValue: 'active',
          input: false,
        },
        phone: {
          type: 'string',
          required: false,
          input: true,
        },
        bio: {
          type: 'string',
          required: false,
          input: true,
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (BLOCKED_CHECK_PATHS.has(ctx.path)) {
          const session = await getSessionFromCtx(ctx);
          if (session?.user?.status === 'blocked') {
            throw APIError.from('FORBIDDEN', {
              message: 'Your account has been blocked',
              code: 'ACCOUNT_BLOCKED',
            });
          }
        }

        if (!PASSWORD_PATHS.has(ctx.path)) {
          return;
        }

        const candidatePassword =
          ctx.path === '/sign-up/email' ? ctx.body?.password : ctx.body?.newPassword;

        if (candidatePassword !== undefined) {
          validatePasswordStrength(candidatePassword);
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              role: 'buyer',
              status: 'active',
            },
          }),
        },
      },
      session: {
        create: {
          before: async (session) => {
            const userIdFilter = ObjectId.isValid(session.userId)
              ? { _id: new ObjectId(session.userId) }
              : { _id: session.userId };
            const user = await db.collection('user').findOne(userIdFilter, {
              projection: { status: 1 },
            });

            if (user?.status === 'blocked') {
              throw APIError.from('FORBIDDEN', {
                message: 'Your account has been blocked',
                code: 'ACCOUNT_BLOCKED',
              });
            }
          },
        },
      },
    },
  });
}

/**
 * Lazily initialize and cache Better Auth after MongoDB connects (serverless-safe).
 */
export async function getAuth() {
  if (authInstance) {
    return authInstance;
  }

  if (!authPromise) {
    authPromise = connectDB()
      .then((db) => {
        const client = getClient();
        authInstance = createAuth(db, client);
        return authInstance;
      })
      .catch((error) => {
        authPromise = null;
        throw error;
      });
  }

  return authPromise;
}
