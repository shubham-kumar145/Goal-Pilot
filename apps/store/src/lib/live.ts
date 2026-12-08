// Live order updates for the logged-in customer (status, payment, refunds).
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { API_ORIGIN, call } from '@shared/api';
import { store } from '../store';
import { api } from '../api';

let socket: Socket | null = null;
let busy = false;
export async function connectLive() {
  if (socket || busy) return;
  busy = true;
  try {
    const { token } = await call<{ token: string }>('store', '/auth/socket-token');
    socket = io(import.meta.env.VITE_SOCKET_URL || API_ORIGIN || undefined, { auth: { token }, transports: ['websocket', 'polling'] });
    socket.on('order:update', (p) => {
      store.dispatch(api.util.invalidateTags(['Data']));
      if (p.status) toast.info(`Order #${p.orderNo} is now ${String(p.status).replace('_', ' ')}`);
      else if (p.paymentStatus === 'success') toast.success(`Payment for order #${p.orderNo} went through`);
      else if (p.refunded) toast.success(`Refund of ₹${Number(p.refunded).toLocaleString('en-IN')} started for order #${p.orderNo}`);
    });
  } catch { /* not logged in */ } finally { busy = false; }
}
export function disconnectLive() { socket?.disconnect(); socket = null; }
