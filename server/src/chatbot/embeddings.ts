// Gemini embeddings for the product chatbot (used with MongoDB Atlas Vector Search).
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { assertGeminiOpen } from '../lib/geminiGate';
import { Product } from '../models/Product';

const ai = () => {
  assertGeminiOpen();
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
};

export const productText = (p: any) =>
  `${p.name}. Brand ${p.brand}. Category ${p.category}. Price ₹${p.price}. ${p.description ?? ''} Specs: ${Object.entries(p.specs ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}`;

export async function embed(texts: string[]): Promise<number[][]> {
  const res = await ai().models.embedContent({ model: env.GEMINI_EMBED_MODEL, contents: texts, config: { outputDimensionality: 768 } });
  return (res.embeddings ?? []).map((e) => e.values ?? []);
}

export async function embedProducts() {
  const products = await Product.find({ active: true }).lean();
  let n = 0;
  for (let i = 0; i < products.length; i += 20) {
    const batch = products.slice(i, i + 20);
    const vecs = await embed(batch.map(productText));
    for (let j = 0; j < batch.length; j++) {
      await Product.updateOne({ _id: batch[j]._id }, { $set: { embedding: vecs[j] } });
      n++;
    }
  }
  return n;
}
