import { Schema, model, InferSchemaType, Types } from 'mongoose';

const productSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    brand: { type: String, required: true, index: true },
    category: { type: String, required: true, index: true },
    description: String,
    price: { type: Number, required: true },
    mrp: { type: Number, required: true },
    stock: { type: Number, default: 0 },
    images: [String],
    specs: { type: Schema.Types.Mixed, default: {} },
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    soldCount: { type: Number, default: 0 },
    featured: { type: Boolean, default: false },
    // Marketplace seller who owns this product (empty = sold by the store itself)
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    sellerName: String,
    active: { type: Boolean, default: true },
    // Time-limited sale: price goes back to regularPrice after saleEndsAt
    saleEndsAt: Date,
    regularPrice: Number,
    embedding: { type: [Number], select: false },
  },
  { timestamps: true },
);

export type ProductDoc = InferSchemaType<typeof productSchema> & { _id: Types.ObjectId };
export const Product = model('Product', productSchema);
