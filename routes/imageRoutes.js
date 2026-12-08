import { Router } from 'express';
import multer from 'multer';
import { imageStatus, kindOf, putImage, removeImage } from '../controllers/imageController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { MAX_IMAGE_BYTES } from '../services/imageService.js';
import AppError from '../utils/AppError.js';
import { imageParams } from '../validators/imageValidators.js';

// Files are kept in memory only long enough to pass them to Cloudinary: nothing is written to this server's disk.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 } });

function receive(req, res, next) {
  upload.single('image')(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') return next(new AppError(413, 'That image is larger than 5 MB. Choose a smaller one.', 'IMAGE_TOO_LARGE'));
    return next(new AppError(422, 'Could not read the upload. Send one image file in the "image" field.', 'IMAGE_UPLOAD'));
  });
}

// The permission depends on the kind (food -> nutrition.update, exercise -> workouts.update, ...).
const needPermission = (req, res, next) => requirePermission(req.imageKind.permission)(req, res, next);

export const adminImageRouter = Router();
adminImageRouter.use(requireAdmin);
adminImageRouter.get('/status', imageStatus);
adminImageRouter.put('/:kind/:id', kindOf, needPermission, validate({ params: imageParams }), receive, putImage);
adminImageRouter.delete('/:kind/:id', kindOf, needPermission, validate({ params: imageParams }), removeImage);
