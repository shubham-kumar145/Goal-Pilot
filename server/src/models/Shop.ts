// Cart, Order, Payment, Refund, Coupon, Review and a small Counter for order numbers.
import { Schema, model } from 'mongoose';

const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', unique: true },
    items: [{ productId: { type: Schema.Types.ObjectId, ref: 'Product' }, qty: Number, _id: false }],
    couponCode: String,
  },
  { timestamps: true },
);
export const Cart = model('Cart', cartSchema);

// Cart of a visitor who has not logged in yet. Found by an httpOnly cookie (gp_guest), merged into the
// account cart at login, and deleted automatically after 30 days without changes.
const guestCartSchema = new Schema(
  {
    guestId: { type: String, required: true, unique: true },
    items: [{ productId: { type: Schema.Types.ObjectId, ref: 'Product' }, qty: Number, _id: false }],
    couponCode: String,
  },
  { timestamps: true },
);
guestCartSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
export const GuestCart = model('GuestCart', guestCartSchema);

export const ORDER_STATUSES = ['pending_payment', 'placed', 'packed', 'shipped', 'delivered', 'cancelled'] as const;

const orderSchema = new Schema(
  {
    orderNo: { type: Number, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    customerName: String,
    items: [{ productId: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, brand: String, category: String, price: Number, qty: Number, _id: false }],
    subtotal: Number,
    discount: { type: Number, default: 0 },
    total: Number,
    couponCode: String,
    status: { type: String, enum: ORDER_STATUSES, default: 'pending_payment', index: true },
    statusHistory: [{ status: String, at: Date, by: String, note: String, _id: false }],
    notes: [{ text: String, by: String, at: Date, _id: false }],
    address: { name: String, phone: String, line1: String, city: String, state: String, pincode: String },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    paymentStatus: { type: String, default: 'pending' },
    refundedAmount: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export const Order = model('Order', orderSchema);

const paymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    orderNo: Number,
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    customerName: String,
    amount: Number,
    method: { type: String, enum: ['card', 'upi', 'netbanking'] },
    status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending', index: true },
    errorReason: String,
    attempts: [{ at: Date, status: String, error: String, gateway: String, by: String, _id: false }],
  },
  { timestamps: true },
);
export const Payment = model('Payment', paymentSchema);

const refundSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    orderNo: Number,
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    customerName: String,
    amount: Number,
    reason: String,
    // What went wrong, filled by the customer: which product(s), what kind of problem, details and photos
    items: [{ productId: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, brand: String, price: Number, qty: Number, _id: false }],
    issue: { type: String, enum: ['damaged', 'defective', 'wrong_item', 'missing_parts', 'not_as_described', 'late_delivery', 'changed_mind', 'other'] },
    details: String,
    photos: [String],
    decisionNote: String,
    status: { type: String, enum: ['requested', 'approved', 'rejected', 'done'], default: 'requested', index: true },
    createdBy: { actorId: String, actorName: String, actorType: String, goalRunId: String },
    decidedBy: String,
    decidedAt: Date,
  },
  { timestamps: true },
);
export const Refund = model('Refund', refundSchema);

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true },
    type: { type: String, enum: ['percent', 'flat'], default: 'percent' },
    value: Number,
    minOrder: { type: Number, default: 0 },
    appliesTo: {
      kind: { type: String, enum: ['all', 'category', 'products'], default: 'all' },
      categories: [String],
      productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    },
    validFrom: Date,
    validTo: Date,
    usedCount: { type: Number, default: 0 },
    maxUses: Number,
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const Coupon = model('Coupon', couponSchema);

const reviewSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true },
    productName: String,
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    userName: String,
    rating: { type: Number, min: 1, max: 5 },
    text: String,
    hidden: { type: Boolean, default: false },
    reply: String,
  },
  { timestamps: true },
);
export const Review = model('Review', reviewSchema);

// Mock inbox: emails are saved here instead of really being sent.
const mockEmailSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    to: String,
    toName: String,
    subject: String,
    body: String,
    sentBy: String,
    sentByType: String,
  },
  { timestamps: true },
);
export const MockEmail = model('MockEmail', mockEmailSchema);

const counterSchema = new Schema({ _id: String, seq: Number });
export const Counter = model('Counter', counterSchema);

export async function nextOrderNo() {
  const c = await Counter.findOneAndUpdate({ _id: 'orderNo' }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return c!.seq as number;
}

// Ad posters in the store's top carousel, managed by Admin / Manager.
const bannerSchema = new Schema(
  {
    kicker: String, // small label, e.g. "Big Sound Days"
    title: { type: String, required: true },
    text: String,
    buttonText: String,
    link: String, // where the button / banner goes, e.g. /products?category=headphones
    theme: { type: String, default: 'violet' },
    layout: { type: String, enum: ['split', 'image'], default: 'split' }, // split = text + picture, image = one full poster image
    image: String, // optional picture (Cloudinary); for "image" layout it fills the whole banner
    category: String, // show "Starting at ₹X" for this category, and auto-pick a product from it
    productSlug: String, // feature this exact product (price tag + % off)
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0, index: true },
    startsAt: Date,
    endsAt: Date,
    updatedBy: String,
  },
  { timestamps: true },
);
export const Banner = model('Banner', bannerSchema);
