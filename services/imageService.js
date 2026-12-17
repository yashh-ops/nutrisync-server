import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';
import { describeUploadError } from './imageErrors.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const imagesConfigured = () => Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

let ready = false;
function ensureReady() {
  if (!imagesConfigured()) {
    throw new AppError(503, 'Image uploads are not set up yet. Add the three CLOUDINARY_ values to backend/.env and restart the server.', 'IMAGES_NOT_CONFIGURED');
  }
  if (!ready) {
    cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });
    ready = true;
  }
}

// Decides the real type from the first bytes, never from the file name or the browser's claim.
// Only JPEG, PNG and WebP are accepted (no SVG: it can carry scripts).
export function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

// Uploads a buffer. `publicId` is optional: leave it out for a fresh random id (admin uploads), or pass a fixed one
// so that running a bulk upload twice replaces instead of duplicating (seed images).
// Every failure leaves here as an AppError with a message that says what to fix, never as a bare 500.
export function uploadImage(buffer, { folder, publicId } = {}) {
  ensureReady();
  const type = detectImageType(buffer);
  if (!type) throw new AppError(422, 'Use a JPEG, PNG or WebP image.', 'IMAGE_TYPE');
  if (buffer.length > MAX_IMAGE_BYTES * 2) throw new AppError(413, 'That image is too large.', 'IMAGE_TOO_LARGE');
  return new Promise((resolve, reject) => {
    const fail = (error) => {
      console.error('Cloudinary upload failed:', error?.message ?? error);
      reject(describeUploadError(error));
    };
    try {
      const stream = cloudinary.uploader.upload_stream(
        { folder: [env.cloudinary.folder, folder].filter(Boolean).join('/'), public_id: publicId, resource_type: 'image', overwrite: Boolean(publicId), invalidate: Boolean(publicId) },
        (error, result) => {
          if (error || !result) return fail(error ?? new Error('No result from Cloudinary'));
          resolve({ url: result.secure_url, publicId: result.public_id, width: result.width, height: result.height });
        }
      );
      stream.on?.('error', fail);
      stream.end(buffer);
    } catch (error) {
      fail(error); // the SDK can throw straight away, for example when a credential is missing
    }
  });
}

// Asks Cloudinary whether the saved credentials work, so the admin screen can say so before anyone picks a file.
// The answer is remembered for a minute so opening several forms does not call Cloudinary each time.
let lastCheck = { at: 0, result: null };
export async function checkImageService() {
  if (!imagesConfigured()) return { configured: false, working: false, reason: null };
  if (lastCheck.result && Date.now() - lastCheck.at < 60_000) return lastCheck.result;
  let result;
  try {
    ensureReady();
    await cloudinary.api.ping();
    result = { configured: true, working: true, reason: null };
  } catch (error) {
    console.error('Cloudinary check failed:', error?.message ?? error);
    result = { configured: true, working: false, reason: describeUploadError(error).message };
  }
  lastCheck = { at: Date.now(), result };
  return result;
}

// Best effort: a failed delete must never block the admin's action. The record no longer points at the image either way.
export async function deleteImage(publicId) {
  if (!publicId || !imagesConfigured()) return;
  try {
    ensureReady();
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
  } catch (error) {
    console.error('Could not delete image from Cloudinary:', publicId, error?.message);
  }
}
