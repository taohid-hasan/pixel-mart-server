import { MongoClient, ServerApiVersion } from 'mongodb';
import { env } from './env.js';
import { ensureIndexes } from './indexes.js';
import { AppError } from '../utils/AppError.js';

let client = null;
let db = null;
let connectionPromise = null;
let indexesEnsured = false;

/**
 * Connect to MongoDB and reuse the cached client/database across serverless invocations.
 * @returns {Promise<import('mongodb').Db>}
 */
export async function connectDB() {
  if (db) {
    return db;
  }

  if (!env.mongoUri) {
    throw new AppError(500, 'MONGO_URI environment variable is not configured');
  }

  if (!connectionPromise) {
    const mongoClient = new MongoClient(env.mongoUri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });

    connectionPromise = mongoClient
      .connect()
      .then(async (connectedClient) => {
        client = connectedClient;
        db = connectedClient.db(env.dbName);
        if (!indexesEnsured) {
          indexesEnsured = true;
          await ensureIndexes(db).catch((err) => {
            indexesEnsured = false;
            console.warn('Failed to ensure MongoDB indexes:', err.message);
          });
        }
        return db;
      })
      .catch((error) => {
        connectionPromise = null;
        client = null;
        db = null;
        throw error;
      });
  }

  return connectionPromise;
}

/**
 * Return the active MongoDB database instance.
 * @returns {import('mongodb').Db}
 */
export function getDB() {
  if (!db) {
    throw new AppError(500, 'Database connection has not been initialized');
  }
  return db;
}

/**
 * Return the active MongoClient instance, if connected.
 * @returns {MongoClient | null}
 */
export function getClient() {
  return client;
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
  if (client) {
    await client.close();
  }
  client = null;
  db = null;
  connectionPromise = null;
  indexesEnsured = false;
}
