import AppError from '../utils/AppError.js';

// Turns whatever the Cloudinary SDK or the network threw into one clear message the admin can act on.
// Kept free of other imports so it can be unit tested on its own. Never include secrets in a message.
export function describeUploadError(error) {
  const text = [error?.message, error?.code, error?.error?.message, error?.error?.code, error?.http_code]
    .filter((x) => x !== undefined && x !== null)
    .join(' ')
    .toLowerCase();

  if (/must supply|missing required parameter|cloud_name is disabled/.test(text)) {
    return new AppError(503, 'Image uploads are not set up correctly. Check the three CLOUDINARY_ values in backend/.env and restart the server.', 'IMAGES_NOT_CONFIGURED');
  }
  if (/invalid cloud_name|unknown cloud|cloud name/.test(text)) {
    return new AppError(502, 'Cloudinary does not know this cloud name. Check CLOUDINARY_CLOUD_NAME in backend/.env (copy it from the Cloudinary dashboard) and restart the server.', 'IMAGES_BAD_CLOUD_NAME');
  }
  if (/invalid api[_ ]key|invalid signature|unknown api key|\b401\b/.test(text)) {
    return new AppError(502, 'Cloudinary refused the API key or secret. Check CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env (no quotes, no spaces) and restart the server.', 'IMAGES_BAD_CREDENTIALS');
  }
  if (/stale request|timestamp/.test(text)) {
    return new AppError(502, "This computer's clock is out of step with Cloudinary. Turn on automatic date and time, then try again.", 'IMAGES_CLOCK_SKEW');
  }
  if (/enotfound|eai_again|etimedout|econnrefused|econnreset|getaddrinfo|socket hang up|network/.test(text)) {
    return new AppError(502, 'The server could not reach Cloudinary. Check the internet connection and try again.', 'IMAGES_UNREACHABLE');
  }
  return new AppError(502, 'The image service did not accept the upload. Try again, and check the server console for details.', 'IMAGE_UPLOAD_FAILED');
}
