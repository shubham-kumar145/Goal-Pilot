// Image uploads. All images are stored in Cloudinary (nothing is saved on the server's disk).
// Cloudinary is called over its REST API with a signed request, so no extra SDK is needed.
import crypto from 'crypto';
import { env } from '../config/env';
import { badRequest, HttpError } from './errors';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

function parseDataUrl(data: string) {
  const m = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(data);
  if (!m || !TYPES[m[1]]) throw badRequest('Upload a PNG, JPG, WEBP or GIF image');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw badRequest('The image is empty');
  if (buf.length > MAX_BYTES) throw badRequest('Image is too big (max 5 MB)');
  return { mime: m[1], ext: TYPES[m[1]], buf };
}

export const cloudinaryEnabled = () => !!(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

async function toCloudinary(dataUrl: string, folder: string) {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  const timestamp = Math.floor(Date.now() / 1000);
  const fullFolder = `goalpilot/${folder}`;
  // Signature = sha1 of the sorted params (without file/api_key) + secret
  const signature = crypto.createHash('sha1').update(`folder=${fullFolder}&timestamp=${timestamp}${apiSecret}`).digest('hex');
  const form = new FormData();
  form.append('file', dataUrl);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', fullFolder);
  form.append('signature', signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: form });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json.secure_url) throw new HttpError(502, `Cloudinary upload failed: ${json?.error?.message ?? res.status}`);
  return { url: json.secure_url as string, width: json.width, height: json.height, provider: 'cloudinary' as const };
}

export async function uploadImage(dataUrl: string, folder: 'products' | 'refunds' | 'misc' = 'misc') {
  parseDataUrl(dataUrl); // validates type and size
  if (!cloudinaryEnabled()) throw new HttpError(503, 'Image storage is not configured. Set the CLOUDINARY_* values in server/.env.');
  return toCloudinary(dataUrl, folder);
}
