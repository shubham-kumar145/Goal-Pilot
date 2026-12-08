// Socket.io: live GoalPilot steps and live orders.
import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ADMIN_ROLES, Role } from './rbac';

let io: Server | null = null;

export function initSocket(server: HttpServer) {
  io = new Server(server, { cors: { origin: env.origins, credentials: true } });
  io.use((socket, next) => {
    // The client gets a short-lived token from GET /api/v1/auth/socket-token
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('no token'));
    try {
      const p = jwt.verify(token, env.SOCKET_SECRET) as { sub: string; role: Role };
      socket.data.userId = p.sub;
      socket.data.role = p.role;
      next();
    } catch {
      next(new Error('bad token'));
    }
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
    if (ADMIN_ROLES.includes(socket.data.role)) socket.join('admins');
  });
  return io;
}

export const socketToken = (userId: string, role: Role) =>
  jwt.sign({ sub: userId, role }, env.SOCKET_SECRET, { expiresIn: '12h' });

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}
export function emitToAdmins(event: string, payload: unknown) {
  io?.to('admins').emit(event, payload);
}
