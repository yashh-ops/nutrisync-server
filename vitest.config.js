import { defineConfig } from 'vitest/config';

// Test-only environment values. They are fake and never used outside tests.
export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 120000,
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://placeholder/unused',
      JWT_SECRET: 'test-user-secret-test-user-secret-123456',
      ADMIN_JWT_SECRET: 'test-admin-secret-test-admin-secret-1234',
      FRONTEND_URL: 'http://localhost:5173',
      ADMIN_URL: 'http://localhost:5174',
      BCRYPT_ROUNDS: '4',
      GENERAL_RATE_LIMIT_MAX: '100000',
      AUTH_RATE_LIMIT_MAX: '1000',
      REGISTER_RATE_LIMIT_MAX: '1000',
    },
  },
});
