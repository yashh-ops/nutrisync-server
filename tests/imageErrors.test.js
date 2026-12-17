import { describe, expect, it } from 'vitest';
import { describeUploadError } from '../services/imageErrors.js';

// The upload route must never answer with a bare 500: each known Cloudinary or network failure maps to a message
// that says what to fix.
describe('describeUploadError', () => {
  it('explains a wrong cloud name', () => {
    const e = describeUploadError({ message: 'Invalid cloud_name nutri', http_code: 401 });
    expect(e.statusCode).toBe(502);
    expect(e.code).toBe('IMAGES_BAD_CLOUD_NAME');
  });
  it('explains a wrong key or secret', () => {
    expect(describeUploadError({ message: 'Invalid Signature abc. String to sign - ...', http_code: 401 }).code).toBe('IMAGES_BAD_CREDENTIALS');
    expect(describeUploadError({ message: 'Invalid api_key 123' }).code).toBe('IMAGES_BAD_CREDENTIALS');
  });
  it('explains a clock that is out of step', () => {
    expect(describeUploadError({ message: 'Stale request - reported time is 2026-01-01 which is more than 1 hour' }).code).toBe('IMAGES_CLOCK_SKEW');
  });
  it('explains an unreachable network', () => {
    expect(describeUploadError({ message: 'getaddrinfo ENOTFOUND api.cloudinary.com', code: 'ENOTFOUND' }).code).toBe('IMAGES_UNREACHABLE');
  });
  it('explains a missing setting thrown by the SDK', () => {
    expect(describeUploadError(new Error('Must supply api_secret')).statusCode).toBe(503);
  });
  it('falls back to a safe message and never leaks the raw error', () => {
    const e = describeUploadError(new Error('something odd with secret abc123'));
    expect(e.statusCode).toBe(502);
    expect(e.message).not.toContain('abc123');
  });
});
