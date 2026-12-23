import { sendResponse } from '../../utils/sendResponse.js';
import { getProfile, updateProfile } from './profile.service.js';
import { validateProfileUpdate } from './profile.validation.js';

/**
 * GET /api/profile - Return the authenticated user's profile.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export async function getMyProfile(req, res) {
  const profile = await getProfile(req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Profile fetched successfully',
    data: profile,
  });
}

/**
 * PATCH/PUT /api/profile - Update name, image, phone, or bio for the authenticated user.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export async function updateMyProfile(req, res) {
  const updates = validateProfileUpdate(req.body);
  const profile = await updateProfile(req.user.id, updates);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Profile updated successfully',
    data: profile,
  });
}
