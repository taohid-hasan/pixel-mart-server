import { sendResponse } from '../../utils/sendResponse.js';
import {
  addToCart,
  clearCart,
  getCart,
  removeFromCart,
} from './cart.service.js';
import {
  validateAddToCartInput,
  validateCartProductId,
} from './cart.validation.js';

/**
 * GET /api/cart - List buyer cart items with server-calculated pricing summary.
 */
export async function listCart(req, res) {
  const cart = await getCart(req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Cart fetched successfully',
    data: {
      items: cart.items,
      summary: cart.summary,
    },
    meta: {
      itemCount: cart.summary.itemCount,
      removedUnavailableCount: cart.removedCount,
    },
  });
}

/**
 * GET /api/cart/summary - Get server-calculated cart pricing summary.
 */
export async function getCartSummary(req, res) {
  const cart = await getCart(req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Cart summary fetched successfully',
    data: cart.summary,
    meta: {
      removedUnavailableCount: cart.removedCount,
    },
  });
}

/**
 * POST /api/cart - Add an approved, unpurchased product to the buyer's cart.
 */
export async function addCartItem(req, res) {
  const productId = validateAddToCartInput(req.body);
  const cart = await addToCart(req.user.id, productId);

  return sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Product added to cart',
    data: {
      items: cart.items,
      summary: cart.summary,
    },
    meta: {
      itemCount: cart.summary.itemCount,
    },
  });
}

/**
 * DELETE /api/cart/:productId - Remove a product from the buyer's cart.
 */
export async function removeCartItem(req, res) {
  const productId = validateCartProductId(req.params.productId);
  const cart = await removeFromCart(req.user.id, productId);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product removed from cart',
    data: {
      items: cart.items,
      summary: cart.summary,
    },
    meta: {
      itemCount: cart.summary.itemCount,
    },
  });
}

/**
 * DELETE /api/cart - Clear all items in the buyer's cart.
 */
export async function clearCartItems(req, res) {
  const cart = await clearCart(req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Cart cleared successfully',
    data: {
      items: cart.items,
      summary: cart.summary,
    },
    meta: {
      itemCount: 0,
    },
  });
}
