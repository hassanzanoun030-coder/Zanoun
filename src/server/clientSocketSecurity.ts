import type { Server, Socket } from 'socket.io';
import { resolveServerSession } from './clientSessions.js';
import { isSocketOriginAllowed } from './httpCors.js';
import { canReadSharedCollection } from './sharedDataSecurity.js';

export const emitAuthorizedSharedUpdate = (io: Server, collection: string): void => {
  const type = collection === 'full' ? 'all' : collection;
  io.sockets.sockets.forEach((socket: Socket) => {
    if (canReadSharedCollection(socket.data.session || null, type)) {
      socket.emit('data-updated', { type });
    }
  });
};

export const configureClientSocketSecurity = (
  io: Server,
  allowedOrigins: ReadonlySet<string>
): void => {
  io.use((socket, next) => {
    const origin = socket.handshake.headers.origin;
    const host = socket.handshake.headers.host;
    const forwardedProtocol = socket.handshake.headers['x-forwarded-proto'];
    const protocol = Array.isArray(forwardedProtocol)
      ? forwardedProtocol[0]
      : forwardedProtocol || (
        'encrypted' in socket.request.socket && socket.request.socket.encrypted ? 'https' : 'http'
      );

    if (!isSocketOriginAllowed(origin, host, protocol, allowedOrigins)) {
      next(new Error('Origin not allowed'));
      return;
    }

    const token = String(socket.handshake.auth?.token || '');
    const authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
    const session = resolveServerSession(authorization, 'client');
    if (!session) {
      next(new Error('Authentication required'));
      return;
    }

    socket.data.session = session;
    next();
  });
};
