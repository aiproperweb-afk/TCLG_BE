// Imported first by every test file, before anything reads src/config/env.js.
// dotenv never overrides variables that are already set, so these win over .env.
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017/tglg_test";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-that-is-at-least-32-chars";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-that-is-at-least-32-chars";

export const TEST_ADMIN = {
  name: "Test Admin",
  email: "admin123@gmail.com",
  password: "admin123",
};
