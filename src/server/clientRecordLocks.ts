import type { Server, Socket } from 'socket.io';
import type { ServerSession } from './clientSessions.js';
import { canReadSharedCollection, canWriteAnySharedCollection } from './sharedDataSecurity.js';

type RecordLock = {
  userId: string;
  userName: string;
  socketId: string;
  timestamp: number;
};

type LockPayload = {
  recordId?: unknown;
};

export const registerClientRecordLockHandlers = (
  io: Server,
  socket: Socket,
  recordLocks: Map<string, RecordLock>
): void => {
  const session = socket.data.session as ServerSession | undefined;
  const emitToReadableClients = (event: string, payload: Record<string, string>) => {
    io.sockets.sockets.forEach(client => {
      if (canReadSharedCollection(client.data.session || null, 'all')) {
        client.emit(event, payload);
      }
    });
  };

  socket.on('lock-record', (payload: LockPayload) => {
    if (!session || !canWriteAnySharedCollection(session) ||
        typeof payload?.recordId !== 'string' || !payload.recordId.trim() ||
        payload.recordId.length > 200) {
      return;
    }

    const recordId = payload.recordId.trim();
    const existingLock = recordLocks.get(recordId);
    if (existingLock && existingLock.userId !== session.userId) {
      socket.emit('lock-denied', {
        recordId,
        lockedBy: existingLock.userName,
        message: `This record is currently being edited by ${existingLock.userName}`,
      });
      return;
    }

    const lock = {
      recordId,
      userId: session.userId,
      userName: session.username,
    };
    recordLocks.set(recordId, { ...lock, socketId: socket.id, timestamp: Date.now() });
    emitToReadableClients('record-locked', lock);
  });

  socket.on('unlock-record', (payload: LockPayload) => {
    if (!session || typeof payload?.recordId !== 'string' || !payload.recordId.trim()) return;
    const recordId = payload.recordId.trim();
    const lock = recordLocks.get(recordId);
    if (lock?.userId === session.userId && lock.socketId === socket.id) {
      recordLocks.delete(recordId);
      emitToReadableClients('record-unlocked', { recordId, userId: session.userId });
    }
  });
};
