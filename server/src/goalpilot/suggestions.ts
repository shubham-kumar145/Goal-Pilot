// Suggested goals built from live data ("12 payments failed yesterday — retry them?").
import { Payment } from '../models/Shop';
import { Product } from '../models/Product';
import { addDays, startOfDay, endOfDay } from '../lib/format';
import { can, Role } from '../lib/rbac';

export async function suggestions(role: Role) {
  const out: { text: string; goal: string; kind: string }[] = [];
  const y = addDays(new Date(), -1);
  const failedY = await Payment.countDocuments({ status: 'failed', createdAt: { $gte: startOfDay(y), $lte: endOfDay(y) } });
  const bigFailedY = await Payment.countDocuments({ status: 'failed', amount: { $gt: 2000 }, createdAt: { $gte: startOfDay(y), $lte: endOfDay(y) } });
  if (failedY && can(role, 'payment.retry')) out.push({ kind: 'payments', text: `${failedY} payments failed yesterday (${bigFailedY} above ₹2,000) — retry them?`, goal: bigFailedY ? 'Retry all failed payments from yesterday above ₹2,000' : 'Retry all failed payments from yesterday' });
  const low = await Product.countDocuments({ active: true, stock: { $lte: 10 } });
  if (low) out.push({ kind: 'stock', text: `${low} products are low on stock — which will run out this week?`, goal: 'Which products will run out this week?' });
  const failedToday = await Payment.countDocuments({ status: 'failed', createdAt: { $gte: startOfDay(new Date()) } });
  if (failedToday) out.push({ kind: 'payments', text: `${failedToday} payments failed today`, goal: 'Show failed payments from today' });
  if (can(role, 'product.update')) out.push({ kind: 'sale', text: 'Run a weekend sale on headphones', goal: 'Put 10% off on all headphones till Sunday' });
  out.push({ kind: 'report', text: 'Compare boAt vs JBL sales', goal: 'Compare sales of boAt vs JBL last 30 days and export' });
  if (can(role, 'customer.block')) out.push({ kind: 'customers', text: 'Find customers who cancel a lot', goal: 'Block customers with 3+ cancelled orders this month' });
  return out.slice(0, 6);
}
