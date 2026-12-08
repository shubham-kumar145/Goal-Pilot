// Live connection to the API: GoalPilot steps, screen moves, new orders.
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { API_ORIGIN, call } from '@shared/api';
import { inr } from '@shared/format';
import { store } from '../store';
import { api } from '../api';
import { gp } from '../goalpilot/gpSlice';
import { highlight, ghostTo } from '../goalpilot/highlighter';

let socket: Socket | null = null;
let connecting: Promise<Socket> | null = null;
let navigateFn: ((path: string) => void) | null = null;
export const setNavigator = (fn: (path: string) => void) => { navigateFn = fn; };

const GP_EVENTS = ['gp:run-start', 'gp:step-start', 'gp:step-done', 'gp:step-failed', 'gp:recover', 'gp:rollback', 'gp:progress', 'gp:blocked', 'gp:ask', 'gp:done'];

export function connectSocket() {
  if (socket) return Promise.resolve(socket);
  connecting ??= open().finally(() => { connecting = null; });
  return connecting;
}

async function open() {
  const { token } = await call<{ token: string }>('admin', '/auth/socket-token');
  socket = io(import.meta.env.VITE_SOCKET_URL || API_ORIGIN || undefined, { auth: { token }, transports: ['websocket', 'polling'] });
  for (const ev of GP_EVENTS) {
    socket.on(ev, (p) => {
      store.dispatch(gp.event({ type: ev, p }));
      if (ev === 'gp:step-done' || ev === 'gp:done' || ev === 'gp:rollback') store.dispatch(api.util.invalidateTags(['Data']));
    });
  }
  socket.on('gp:navigate', (p) => { if (p.runId === store.getState().gp.runId && navigateFn) navigateFn(p.path); });
  socket.on('gp:highlight', (p) => { if (p.runId === store.getState().gp.runId) { highlight(p.ids); ghostTo(p.ids[0]); } });
  socket.on('order:new', (p) => {
    toast.success(`New order #${p.orderNo}`, { description: `${p.customerName} · ${inr(p.total)}` });
    store.dispatch(api.util.invalidateTags(['Data']));
  });
  socket.on('gp:approval', (p) => toast.message('Approval needed', { description: `${p.requestedBy}: "${p.goalText}"`, action: { label: 'Review', onClick: () => navigateFn?.('/admin/goalpilot?tab=approvals') } }));
  return socket;
}

export function disconnectSocket() { socket?.disconnect(); socket = null; connecting = null; }
