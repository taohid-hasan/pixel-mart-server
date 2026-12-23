import { Router } from 'express';
import { verifySeller, verifyToken } from '../../middlewares/auth.js';
import {
  archiveOwnProduct,
  createProduct,
  createUploadSignature,
  getOwnProduct,
  getOwnProducts,
  updateOwnProduct,
} from './product.controller.js';

const router = Router();

router.use(verifyToken, verifySeller);

router.post('/upload-signature', createUploadSignature);
router.post('/', createProduct);
router.get('/', getOwnProducts);
router.get('/:id', getOwnProduct);
router.patch('/:id', updateOwnProduct);
router.put('/:id', updateOwnProduct);
router.patch('/:id/archive', archiveOwnProduct);
router.delete('/:id', archiveOwnProduct);

export default router;
