import { canReadSharedCollection, canWriteAnySharedCollection } from './sharedDataSecurity.js';
export const registerClientRecordLockHandlers = (io, socket, recordLocks) => {
    const session = socket.data.session;
    const emitToReadableClients = (event, payload) => {
        io.sockets.sockets.forEach(client => {
            if (canReadSharedCollection(client.data.session || null, 'all')) {
                client.emit(event, payload);
            }
        });
    };
    socket.on('lock-record', (payload) => {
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
    socket.on('unlock-record', (payload) => {
        if (!session || typeof payload?.recordId !== 'string' || !payload.recordId.trim())
            return;
        const recordId = payload.recordId.trim();
        const lock = recordLocks.get(recordId);
        if (lock?.userId === session.userId && lock.socketId === socket.id) {
            recordLocks.delete(recordId);
            emitToReadableClients('record-unlocked', { recordId, userId: session.userId });
        }
    });
};
