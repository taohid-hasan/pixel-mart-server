import { MongoClient, ServerApiVersion } from 'mongodb';
import { env } from './env.js';
import { ensureIndexes } from './indexes.js';
import { AppError } from '../utils/AppError.js';

const globalCache =
  globalThis.__pixelMartMongo ||
  (globalThis.__pixelMartMongo = {
    client: null,
    db: null,
    connectionPromise: null,
    indexesEnsured: false,
  });

/**
 * Connect to MongoDB and reuse the cached client/database across serverless invocations.
 * @returns {Promise<import('mongodb').Db>}
 */
export async function connectDB() {
  if (globalCache.db) {
    return globalCache.db;
  }

  if (!env.mongoUri) {
    throw new AppError(500, 'MONGO_URI environment variable is not configured');
  }

  if (!globalCache.connectionPromise) {
    const mongoClient = new MongoClient(env.mongoUri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 15000,
    });

    globalCache.connectionPromise = mongoClient
      .connect()
      .then(async (connectedClient) => {
        globalCache.client = connectedClient;
        globalCache.db = connectedClient.db(env.dbName);
        if (!globalCache.indexesEnsured) {
          globalCache.indexesEnsured = true;
          await ensureIndexes(globalCache.db).catch((err) => {
            globalCache.indexesEnsured = false;
            console.warn('Failed to ensure MongoDB indexes:', err.message);
          });
        }
        return globalCache.db;
      })
      .catch((error) => {
        globalCache.connectionPromise = null;
        globalCache.client = null;
        globalCache.db = null;
        throw error;
      });
  }

  return globalCache.connectionPromise;
}

/**
 * Return the active MongoDB database instance.
 * @returns {import('mongodb').Db}
 */
export function getDB() {
  if (!globalCache.db) {
    throw new AppError(500, 'Database connection has not been initialized');
  }
  return globalCache.db;
}

/**
 * Return the active MongoClient instance, if connected.
 * @returns {MongoClient | null}
 */
export function getClient() {
  return globalCache.client;
}

/**
 * Ping the MongoDB deployment to verify connectivity.
 * @returns {Promise<boolean>}
 */
export async function pingDB() {
  const database = await connectDB();
  await database.command({ ping: 1 });
  return true;
}

/**
 * Close the active MongoDB connection and clear cached references.
 * @returns {Promise<void>}
 */
export async function closeDB() {
  if (globalCache.client) {
    await globalCache.client.close();
  }
  globalCache.client = null;
  globalCache.db = null;
  globalCache.connectionPromise = null;
  globalCache.indexesEnsured = false;
}
