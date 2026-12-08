import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 90_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    env: { NODE_ENV: 'test', MONGO_URI: process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/goalpilot_test', GEMINI_API_KEY: '', GROQ_API_KEY: '' },
  },
});
