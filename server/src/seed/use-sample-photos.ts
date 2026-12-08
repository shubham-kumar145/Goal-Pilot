// One-off: give products that still have the drawn SVG pictures the real sample photos.
// Products with uploaded (Cloudinary / local) photos are left alone. Run: npm run photos -w server
import mongoose from 'mongoose';
import { env } from '../config/env';
import { Product } from '../models/Product';
import { samplePhotos } from './photos';

async function main() {
  await mongoose.connect(env.MONGO_URI);
  const all = await Product.find().sort('createdAt').select('name brand category images').lean();
  let changed = 0, kept = 0;
  for (const [k, p] of all.entries()) {
    const drawn = !p.images?.length || p.images.every((src) => src.startsWith('/api/v1/img/'));
    const photos = samplePhotos(p.name, p.brand, p.category, k);
    if (!drawn || !photos.length) { kept++; continue; }
    await Product.updateOne({ _id: p._id }, { $set: { images: photos } });
    changed++;
  }
  console.log(`✓ ${changed} products now have real photos, ${kept} kept their current pictures`);
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
