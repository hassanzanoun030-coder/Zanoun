import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type SessionScope = 'client' | 'server-admin';

export interface ServerSession {
  username: string;
  userId: string;
  role: string;
  scope: SessionScope;
  expiresAt: number;
  permissions?: Record<string, string>;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessions = new Map<string, ServerSession>();
let persistencePath: string | null = null;

const persistSessions = () => {
  if (!persistencePath) return;

  try {
    fs.mkdirSync(path.dirname(persistencePath), { recursive: true });
    fs.writeFileSync(
      persistencePath,
      JSON.stringify(Array.from(sessions.entries())),
      { encoding: 'utf8', mode: 0o600 },
    );
  } catch (error) {
    console.warn('Could not persist server sessions:', error);
  }
};

export const configureSessionPersistence = (filePath: string) => {
  persistencePath = filePath;
  sessions.clear();

  try {
    if (!fs.existsSync(filePath)) return;

    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Array<[string, ServerSession]>;
    if (!Array.isArray(stored)) {
      console.warn('Ignored invalid persisted server sessions file.');
      return;
    }

    const now = Date.now();
    for (const entry of stored) {
      if (!Array.isArray(entry) || entry.length !== 2) continue;
      const [token, session] = entry;
      if (
        typeof token !== 'string' ||
        !session ||
        typeof session !== 'object' ||
        typeof session.expiresAt !== 'number' ||
        session.expiresAt <= now ||
        (session.scope !== 'client' && session.scope !== 'server-admin')
      ) {
        continue;
      }
      sessions.set(token, session);
    }
  } catch (error) {
    console.warn('Could not load persisted server sessions:', error);
  }
};

const removeExpiredSessions = () => {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
};

export const createServerSession = (
  session: Omit<ServerSession, 'expiresAt'>,
  ttlMs = SESSION_TTL_MS
) => {
  removeExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + ttlMs;
  sessions.set(token, { ...session, expiresAt });
  persistSessions();
  return { token, expiresAt };
};

export const resolveServerSession = (
  authorization: string | undefined,
  requiredScope?: SessionScope
): ServerSession | null => {
  const match = /^Bearer ([a-f0-9]{64})$/i.exec(authorization || '');
  if (!match) return null;

  const session = sessions.get(match[1]);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(match[1]);
    return null;
  }
  if (requiredScope && session.scope !== requiredScope) return null;
  return session;
};

export const revokeServerSessions = (scope?: SessionScope) => {
  for (const [token, session] of sessions) {
    if (!scope || session.scope === scope) sessions.delete(token);
  }
  persistSessions();
};
