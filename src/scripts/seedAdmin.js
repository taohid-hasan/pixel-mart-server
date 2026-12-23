import { pathToFileURL } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { ObjectId } from 'mongodb';
import { validatePasswordStrength } from '../config/auth.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';

/**
 * Seed or update the admin user and credential account from environment configuration.
 * @param {import('mongodb').Db | null} [database]
 * @param {{ adminName: string, adminEmail: string, adminPassword: string }} [config]
 */
export async function seedAdmin(database = null, config = env) {
  const adminName = config.adminName?.trim() || 'PixelMart Admin';
  const adminEmail = config.adminEmail?.trim().toLowerCase();
  const adminPassword = config.adminPassword;

  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('ADMIN_EMAIL environment variable must be a valid email address');
  }

  validatePasswordStrength(adminPassword);

  const db = database || (await connectDB());
  const users = db.collection('user');
  const accounts = db.collection('account');

  const now = new Date();
  const hashedPassword = await hashPassword(adminPassword);
  const existingUser = await users.findOne({ email: adminEmail });

  let userId;
  let action;

  if (existingUser) {
    userId = existingUser._id;
    await users.updateOne(
      { _id: userId },
      {
        $set: {
          name: adminName,
          role: 'admin',
          status: 'active',
          emailVerified: true,
          updatedAt: now,
        },
      }
    );
    action = 'updated';
  } else {
    userId = new ObjectId();
    await users.insertOne({
      _id: userId,
      name: adminName,
      email: adminEmail,
      emailVerified: true,
      image: null,
      role: 'admin',
      status: 'active',
      phone: null,
      bio: null,
      createdAt: now,
      updatedAt: now,
    });
    action = 'created';
  }

  const accountId = userId instanceof ObjectId ? userId.toHexString() : String(userId);
  const existingAccount = await accounts.findOne({
    userId,
    providerId: 'credential',
  });

  if (existingAccount) {
    await accounts.updateOne(
      { _id: existingAccount._id },
      {
        $set: {
          accountId,
          password: hashedPassword,
          updatedAt: now,
        },
      }
    );
  } else {
    await accounts.insertOne({
      _id: new ObjectId(),
      accountId,
      providerId: 'credential',
      userId,
      password: hashedPassword,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    action,
    id: accountId,
    email: adminEmail,
    role: 'admin',
    status: 'active',
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  try {
    const result = await seedAdmin();
    console.log(`Admin user ${result.action}: ${result.email} (${result.id})`);
  } catch (error) {
    console.error('Failed to seed admin user:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
