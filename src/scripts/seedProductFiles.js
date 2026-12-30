import { pathToFileURL } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { generatePrivateDownloadUrl } from '../config/cloudinary.js';

const FILE_KEY_PREFIX = 'pixel-mart/products/files/';

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Create a minimal valid PKZIP archive containing a single README.txt entry.
 * Uses STORE (method 0) so no external zip dependency is required.
 * @param {string} entryName
 * @param {string} textContent
 */
function createPlaceholderZipBuffer(entryName, textContent) {
  const nameBuf = Buffer.from(entryName, 'utf8');
  const dataBuf = Buffer.from(textContent, 'utf8');
  const checksum = crc32(dataBuf);
  const size = dataBuf.length;

  // Local file header (30 bytes + filename)
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
  localHeader.writeUInt16LE(20, 4); // version needed to extract
  localHeader.writeUInt16LE(0, 6); // general purpose bit flag
  localHeader.writeUInt16LE(0, 8); // compression method: store
  localHeader.writeUInt16LE(0, 10); // file last mod time
  localHeader.writeUInt16LE(0x5421, 12); // file last mod date
  localHeader.writeUInt32LE(checksum, 14);
  localHeader.writeUInt32LE(size, 18); // compressed size
  localHeader.writeUInt32LE(size, 22); // uncompressed size
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28); // extra field length

  const localRecord = Buffer.concat([localHeader, nameBuf, dataBuf]);

  // Central directory file header (46 bytes + filename)
  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0); // central dir header signature
  centralHeader.writeUInt16LE(20, 4); // version made by
  centralHeader.writeUInt16LE(20, 6); // version needed
  centralHeader.writeUInt16LE(0, 8); // flags
  centralHeader.writeUInt16LE(0, 10); // compression method: store
  centralHeader.writeUInt16LE(0, 12); // mod time
  centralHeader.writeUInt16LE(0x5421, 14); // mod date
  centralHeader.writeUInt32LE(checksum, 16);
  centralHeader.writeUInt32LE(size, 20);
  centralHeader.writeUInt32LE(size, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30); // extra length
  centralHeader.writeUInt16LE(0, 32); // comment length
  centralHeader.writeUInt16LE(0, 34); // disk number start
  centralHeader.writeUInt16LE(0, 36); // internal attrs
  centralHeader.writeUInt32LE(0, 38); // external attrs
  centralHeader.writeUInt32LE(0, 42); // relative offset of local header

  const centralRecord = Buffer.concat([centralHeader, nameBuf]);

  // End of central directory record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(1, 8); // entries on this disk
  eocd.writeUInt16LE(1, 10); // total entries
  eocd.writeUInt32LE(centralRecord.length, 12); // size of central dir
  eocd.writeUInt32LE(localRecord.length, 16); // offset of central dir
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([localRecord, centralRecord, eocd]);
}

function configureCloudinary(config = env) {
  if (
    !config.cloudinaryCloudName ||
    !config.cloudinaryApiKey ||
    !config.cloudinaryApiSecret
  ) {
    throw new Error('Cloudinary credentials are not configured in environment variables');
  }

  cloudinary.config({
    cloud_name: config.cloudinaryCloudName,
    api_key: config.cloudinaryApiKey,
    api_secret: config.cloudinaryApiSecret,
    secure: true,
  });
}

async function listExistingPrivateRawPublicIds(prefix = FILE_KEY_PREFIX) {
  const existing = new Set();
  let nextCursor;

  do {
    const page = await cloudinary.api.resources({
      resource_type: 'raw',
      type: 'private',
      prefix,
      max_results: 500,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    });

    for (const resource of page.resources || []) {
      if (resource?.public_id) {
        existing.add(resource.public_id);
      }
    }

    nextCursor = page.next_cursor;
  } while (nextCursor);

  return existing;
}

async function privateRawResourceExists(publicId) {
  try {
    await cloudinary.api.resource(publicId, {
      resource_type: 'raw',
      type: 'private',
    });
    return true;
  } catch (error) {
    if (error?.error?.http_code === 404 || error?.http_code === 404) {
      return false;
    }
    throw error;
  }
}

function uploadPrivateRawZip(publicId, zipBuffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'raw',
        type: 'private',
        public_id: publicId,
        overwrite: false,
        unique_filename: false,
        use_filename: false,
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(result);
      }
    );

    stream.end(zipBuffer);
  });
}

/**
 * Upload small placeholder .zip archives to Cloudinary (resource_type: raw, type: private)
 * for every seeded and demo product using its existing productFileKey as public_id.
 * Skips files that already exist and never touches orders or products.
 */
export async function seedProductFiles({ database = null, config = env } = {}) {
  configureCloudinary(config);
  const db = database || (await connectDB());

  const products = await db
    .collection('products')
    .find({
      productFileKey: { $exists: true, $type: 'string', $ne: '' },
      $or: [
        { isDemo: true },
        { productFileKey: { $regex: `^${FILE_KEY_PREFIX}(seed|demo)-` } },
      ],
    })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();

  const existingIds = await listExistingPrivateRawPublicIds(FILE_KEY_PREFIX);

  let uploaded = 0;
  let skipped = 0;
  let verifiedKey = null;

  for (const product of products) {
    const publicId = product.productFileKey.trim();
    if (!verifiedKey) {
      verifiedKey = publicId;
    }

    let exists = existingIds.has(publicId);
    if (!exists && !publicId.startsWith(FILE_KEY_PREFIX)) {
      exists = await privateRawResourceExists(publicId);
    }

    if (exists) {
      skipped += 1;
      continue;
    }

    const content = [
      `PixelMart Placeholder Archive`,
      `Product: ${product.name}`,
      `Slug: ${product.slug || String(product._id)}`,
      `Format: ${product.fileType || 'zip'}`,
      `Key: ${publicId}`,
      '',
      'This is a seeded placeholder .zip package for download verification.',
    ].join('\n');

    const zipBuffer = createPlaceholderZipBuffer('README.txt', content);
    await uploadPrivateRawZip(publicId, zipBuffer);
    existingIds.add(publicId);
    uploaded += 1;
  }

  let verifiedDownload = null;
  if (verifiedKey) {
    const signedUrl = generatePrivateDownloadUrl(verifiedKey, {
      expiresInSeconds: 300,
      attachment: true,
      config,
    });
    const res = await fetch(signedUrl);
    const bodyBuf = Buffer.from(await res.arrayBuffer());
    const hasZipMagic =
      bodyBuf.length >= 4 && bodyBuf[0] === 0x50 && bodyBuf[1] === 0x4b;

    verifiedDownload = {
      publicId: verifiedKey,
      status: res.status,
      bytes: bodyBuf.length,
      validZipSignature: hasZipMagic,
    };

    if (res.status !== 200 || !hasZipMagic) {
      throw new Error(
        `Signed download check failed for ${verifiedKey} (status=${res.status}, zip=${hasZipMagic})`
      );
    }
  }

  return {
    totalProducts: products.length,
    uploaded,
    skipped,
    verifiedDownload,
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  try {
    const result = await seedProductFiles();
    console.log('Seeded product files:', JSON.stringify(result));
  } catch (error) {
    console.error('Failed to seed product files:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
