import mongoose from 'mongoose';
import { env } from '../config/env';

export async function connectDB(uri = env.MONGO_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  if (!env.isTest) console.log('✓ MongoDB connected');
}
