import { sendResponse } from '../../utils/sendResponse.js';
import {
  approveAdminProduct,
  archiveAdminProduct,
  changeAdminUserRole,
  deleteAdminProduct,
  getAdminUserById,
  listAdminOrders,
  listAdminPayments,
  listAdminProducts,
  listAdminUsers,
  rejectAdminProduct,
  setAdminUserStatus,
} from './admin.service.js';
import {
  validateAdminObjectId,
  validateAdminOrderOrPaymentQuery,
  validateAdminProductQuery,
  validateAdminUserQuery,
  validateApproveProductInput,
  validateChangeUserRoleInput,
  validateRejectProductInput,
  validateUserStatusInput,
} from './admin.validation.js';

export async function getUsers(req, res) {
  const query = validateAdminUserQuery(req.query);
  const { items, meta } = await listAdminUsers(query);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Users fetched successfully',
    data: items,
    meta,
  });
}

export async function getUser(req, res) {
  const userId = validateAdminObjectId(req.params.id, 'user ID');
  const user = await getAdminUserById(userId);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User fetched successfully',
    data: user,
  });
}

export async function updateUserRole(req, res) {
  const userId = validateAdminObjectId(req.params.id, 'user ID');
  const { role } = validateChangeUserRoleInput(req.body);
  const user = await changeAdminUserRole(userId, role);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User role updated successfully',
    data: user,
  });
}

export async function blockUser(req, res) {
  const userId = validateAdminObjectId(req.params.id, 'user ID');
  const user = await setAdminUserStatus(userId, 'blocked');
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User blocked successfully',
    data: user,
  });
}

export async function unblockUser(req, res) {
  const userId = validateAdminObjectId(req.params.id, 'user ID');
  const user = await setAdminUserStatus(userId, 'active');
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User unblocked successfully',
    data: user,
  });
}

export async function updateUserStatus(req, res) {
  const userId = validateAdminObjectId(req.params.id, 'user ID');
  const { status } = validateUserStatusInput(req.body);
  const user = await setAdminUserStatus(userId, status);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `User status updated to ${status}`,
    data: user,
  });
}

export async function getProducts(req, res) {
  const query = validateAdminProductQuery(req.query);
  const { items, meta } = await listAdminProducts(query);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Products fetched successfully',
    data: items,
    meta,
  });
}

export async function approveProduct(req, res) {
  const productId = validateAdminObjectId(req.params.id, 'product ID');
  const options = validateApproveProductInput(req.body);
  const product = await approveAdminProduct(productId, req.user.id, options);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product approved successfully',
    data: product,
  });
}

export async function rejectProduct(req, res) {
  const productId = validateAdminObjectId(req.params.id, 'product ID');
  const { reason } = validateRejectProductInput(req.body);
  const product = await rejectAdminProduct(productId, req.user.id, reason);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product rejected successfully',
    data: product,
  });
}

export async function archiveProduct(req, res) {
  const productId = validateAdminObjectId(req.params.id, 'product ID');
  const product = await archiveAdminProduct(productId, req.user.id);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product archived successfully',
    data: product,
  });
}

export async function deleteProduct(req, res) {
  const productId = validateAdminObjectId(req.params.id, 'product ID');
  const result = await deleteAdminProduct(productId);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product deleted successfully',
    data: result,
  });
}

export async function getOrders(req, res) {
  const query = validateAdminOrderOrPaymentQuery(req.query);
  const { items, meta } = await listAdminOrders(query);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Orders fetched successfully',
    data: items,
    meta,
  });
}

export async function getPayments(req, res) {
  const query = validateAdminOrderOrPaymentQuery(req.query);
  const { items, meta } = await listAdminPayments(query);
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payments fetched successfully',
    data: items,
    meta,
  });
}
