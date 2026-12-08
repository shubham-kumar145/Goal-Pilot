import { Schema, model, InferSchemaType, Types } from 'mongoose';
import { ROLES } from '../lib/rbac';

const addressSchema = new Schema(
  {
    label: { type: String, default: 'Home' },
    name: String,
    phone: String,
    line1: String,
    city: String,
    state: String,
    pincode: String,
  },
  { _id: true },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'customer', index: true },
    phone: String,
    city: String,
    addresses: [addressSchema],
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    // Mock saved cards: only brand + last 4 digits, never the full number
    cards: [{ brand: String, last4: String, expMonth: Number, expYear: Number, holder: String }],
    avatarColor: String,
    // Seller profile (role = seller)
    seller: { storeName: String, gstin: String, bankLast4: String, approved: { type: Boolean, default: true } },
    blocked: { type: Boolean, default: false },
    // Saved in MongoDB (not in the browser): theme, delivery pincode and recently viewed products
    prefs: {
      theme: { type: String, enum: ['light', 'dark'], default: 'light' },
      pincode: String,
      recent: [{ _id: false, productId: String, name: String, slug: String, price: Number, mrp: Number, image: String, rating: Number, reviewCount: Number, stock: Number, brand: String }],
    },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };
export const User = model('User', userSchema);
