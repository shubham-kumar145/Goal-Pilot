import 'dotenv/config';
import { z } from 'zod';

// Dates like "yesterday" must mean India time, even on a UTC server.
process.env.TZ ||= 'Asia/Kolkata';

// All settings come from environment variables, checked once at start.
const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.string().default('development'),
  MONGO_URI: z.string().default('mongodb://127.0.0.1:27017/goalpilot'),
  REDIS_URL: z.string().optional().default(''),
  JWT_SECRET: z.string().default('dev-secret-change-me'),
  SOCKET_SECRET: z.string().default('dev-socket-secret'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash'),
  GEMINI_EMBED_MODEL: z.string().default('gemini-embedding-001'),
  // Backup AI: used when Gemini is out of quota, slow or down. Optional.
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  USE_ATLAS_VECTOR_SEARCH: z.string().default('false'),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174'),
  // Cloudinary for product / refund images. Either CLOUDINARY_URL (cloudinary://key:secret@cloud) or the three parts.
  CLOUDINARY_URL: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
});

const parsed = schema.parse(process.env);

const cloudUrl = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(parsed.CLOUDINARY_URL.trim());

export const env = {
  ...parsed,
  isProd: parsed.NODE_ENV === 'production',
  isTest: parsed.NODE_ENV === 'test',
  origins: parsed.CLIENT_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  useVectorSearch: parsed.USE_ATLAS_VECTOR_SEARCH === 'true',
  aiMode: parsed.GEMINI_API_KEY ? ('gemini' as const) : parsed.GROQ_API_KEY ? ('groq' as const) : ('offline' as const),
  aiEnabled: !!(parsed.GEMINI_API_KEY || parsed.GROQ_API_KEY),
  cloudinary: {
    cloudName: parsed.CLOUDINARY_CLOUD_NAME || cloudUrl?.[3] || '',
    apiKey: parsed.CLOUDINARY_API_KEY || cloudUrl?.[1] || '',
    apiSecret: parsed.CLOUDINARY_API_SECRET || cloudUrl?.[2] || '',
  },
};
