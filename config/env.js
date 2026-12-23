import dotenv from 'dotenv';

dotenv.config();

const REQUIRED = ['MONGODB_URI', 'JWT_SECRET', 'ADMIN_JWT_SECRET', 'FRONTEND_URL', 'ADMIN_URL'];

const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(
    `Missing required environment variables: ${missing.join(', ')}. ` +
      'Copy backend/.env.example to backend/.env and fill in the values.'
  );
}

for (const name of ['JWT_SECRET', 'ADMIN_JWT_SECRET']) {
  if (process.env[name].length < 32) {
    throw new Error(`${name} must be at least 32 characters long.`);
  }
}
if (process.env.JWT_SECRET === process.env.ADMIN_JWT_SECRET) {
  throw new Error('JWT_SECRET and ADMIN_JWT_SECRET must be different values.');
}

function readInt(name, fallback, { min = 1 } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}.`);
  }
  return value;
}

const stripSlash = (url) => url.replace(/\/+$/, '');
const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const cookieSameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();
if (!['lax', 'strict', 'none'].includes(cookieSameSite)) {
  throw new Error('COOKIE_SAMESITE must be one of: lax, strict, none.');
}

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: readInt('PORT', 5000),
  mongodbUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  adminJwtSecret: process.env.ADMIN_JWT_SECRET,
  frontendUrl: stripSlash(process.env.FRONTEND_URL),
  adminUrl: stripSlash(process.env.ADMIN_URL),
  // Optional: image uploads are switched off until all three are set.
  cloudinary: Object.freeze({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: (process.env.CLOUDINARY_FOLDER || 'nutrisync').replace(/^\/+|\/+$/g, ''),
  }),
  cookieSameSite,
  // Browsers require Secure when SameSite=None.
  cookieSecure: isProduction || cookieSameSite === 'none',
  trustProxy: readInt('TRUST_PROXY', 0, { min: 0 }),
  // Temporary debugging aid: LOG_REQUESTS=true prints every request's method and path (see app.js).
  logRequests: process.env.LOG_REQUESTS === 'true',
  bcryptRounds: readInt('BCRYPT_ROUNDS', 12, { min: 4 }),
  rateLimits: Object.freeze({
    generalMax: readInt('GENERAL_RATE_LIMIT_MAX', 300),
    authMax: readInt('AUTH_RATE_LIMIT_MAX', 10),
    registerMax: readInt('REGISTER_RATE_LIMIT_MAX', 10),
  }),
});
