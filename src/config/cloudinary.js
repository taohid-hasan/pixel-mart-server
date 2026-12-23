import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

function assertCloudinaryConfig(config = env) {
  if (
    !config.cloudinaryCloudName ||
    !config.cloudinaryApiKey ||
    !config.cloudinaryApiSecret
  ) {
    throw new AppError(500, 'Cloudinary credentials are not configured');
  }

  cloudinary.config({
    cloud_name: config.cloudinaryCloudName,
    api_key: config.cloudinaryApiKey,
    api_secret: config.cloudinaryApiSecret,
    secure: true,
  });
}

/**
 * Generate Cloudinary signed direct-upload parameters.
 * Product files use `resource_type: 'raw'` with `type: 'private'` so assets are never public.
 * @param {object} options
 * @param {'productFile' | 'thumbnail' | 'previewImage'} options.purpose
 * @param {string} options.sellerId
 * @param {object} [options.config]
 */
export function generateSignedUploadParams({ purpose, sellerId, config = env }) {
  assertCloudinaryConfig(config);

  const isPrivateFile = purpose === 'productFile';
  const folder = isPrivateFile
    ? 'pixel-mart/products/files'
    : 'pixel-mart/products/images';
  const resourceType = isPrivateFile ? 'raw' : 'image';
  const type = isPrivateFile ? 'private' : 'upload';
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `${sellerId}-${timestamp}-${crypto.randomUUID()}`;

  const paramsToSign = isPrivateFile
    ? { folder, public_id: publicId, timestamp, type: 'private' }
    : { folder, public_id: publicId, timestamp };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    config.cloudinaryApiSecret
  );

  return {
    signature,
    timestamp,
    cloudName: config.cloudinaryCloudName,
    apiKey: config.cloudinaryApiKey,
    folder,
    publicId,
    key: `${folder}/${publicId}`,
    resourceType,
    type,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/${resourceType}/upload`,
  };
}

/**
 * Generate a short-lived signed private download URL for a stored Cloudinary file key.
 * @param {string} fileKey
 * @param {{ expiresInSeconds?: number, attachment?: boolean, config?: object }} [options]
 */
export function generatePrivateDownloadUrl(
  fileKey,
  { expiresInSeconds = 300, attachment = true, config = env } = {}
) {
  assertCloudinaryConfig(config);

  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return cloudinary.utils.private_download_url(fileKey, '', {
    resource_type: 'raw',
    type: 'private',
    expires_at: expiresAt,
    attachment,
  });
}
