// Undo for safe human actions (status change, price change, block, coupon) within 10 minutes.
import { AuditLog } from '../models/System';
import { Order, Coupon } from '../models/Shop';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';

export const UNDO_WINDOW_MS = 10 * 60 * 1000;

export async function undoAudit(actor: Actor, auditId: string) {
  const e = await AuditLog.findById(auditId);
  if (!e) throw notFound('Audit entry');
  if (!e.undoable) throw badRequest('This action cannot be undone');
  if (e.undoneAt) throw badRequest('Already undone');
  if (Date.now() - e.time.getTime() > UNDO_WINDOW_MS) throw badRequest('Undo is only possible for 10 minutes');
  const before = (e.before ?? {}) as any;
  switch (e.action) {
    case 'order.updateStatus':
      await Order.updateOne({ _id: e.targetId }, { $set: { status: before.status }, $push: { statusHistory: { status: before.status, at: new Date(), by: actor.name, note: 'Undo' } } });
      break;
    case 'product.update':
      await Product.updateOne({ _id: e.targetId }, { $set: before });
      break;
    case 'product.delete':
      await Product.updateOne({ _id: e.targetId }, { $set: { active: true } });
      break;
    case 'product.bulkPrice':
      for (const b of before as { id: string; price: number }[]) await Product.updateOne({ _id: b.id }, { $set: { price: b.price }, $unset: { saleEndsAt: 1, regularPrice: 1 } });
      break;
    case 'product.bulkStock':
      for (const b of before as { id: string; stock: number }[]) await Product.updateOne({ _id: b.id }, { $set: { stock: b.stock } });
      break;
    case 'customer.block':
    case 'customer.unblock':
      await User.updateOne({ _id: e.targetId }, { $set: { blocked: before.blocked } });
      break;
    case 'coupon.create':
      await Coupon.updateOne({ _id: e.targetId }, { $set: { active: false } });
      break;
    case 'coupon.update':
    case 'coupon.expire':
      await Coupon.updateOne({ _id: e.targetId }, { $set: before });
      break;
    default:
      throw badRequest('This action cannot be undone');
  }
  e.undoneAt = new Date();
  await e.save();
  await audit(actor, { action: 'undo', targetType: e.targetType!, targetId: e.targetId!, targetLabel: `Undo: ${e.action} ${e.targetLabel ?? ''}`, before: e.after, after: e.before });
  return { ok: true };
}
