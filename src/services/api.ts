
const SAVED_SETTINGS_KEY = 'zanoun_app_settings';
const CLIENT_SESSION_KEY = 'zanoun_client_session';
const SERVER_SESSION_KEY = 'zanoun_server_auth_session';

interface StoredSession {
  token: string;
  origin: string;
  expiresAt: number;
}

const storeSession = (key: string, token: string, origin: string, expiresAt: number) => {
  localStorage.setItem(key, JSON.stringify({ token, origin, expiresAt } satisfies StoredSession));
};

export const saveClientSession = (token: string, origin: string, expiresAt: number) => {
  storeSession(CLIENT_SESSION_KEY, token, origin, expiresAt);
};

export const clearClientSession = () => {
  localStorage.removeItem(CLIENT_SESSION_KEY);
};

export const saveServerSession = (token: string, origin: string, expiresAt: number) => {
  storeSession(SERVER_SESSION_KEY, token, origin, expiresAt);
};

export const clearServerSession = () => {
  localStorage.removeItem(SERVER_SESSION_KEY);
};

export const getServerSessionToken = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(SERVER_SESSION_KEY) || 'null') as StoredSession | null;
    if (!stored || stored.expiresAt <= Date.now()) {
      clearServerSession();
      return null;
    }
    return stored.token;
  } catch {
    clearServerSession();
    return null;
  }
};

export const getClientSessionToken = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(CLIENT_SESSION_KEY) || 'null') as StoredSession | null;
    if (!stored || stored.expiresAt <= Date.now()) {
      clearClientSession();
      return null;
    }
    return stored.token;
  } catch {
    clearClientSession();
    return null;
  }
};

const getAuthorizationForUrl = (target: string) => {
  try {
    const origin = new URL(target, window.location.href).origin;
    for (const key of [SERVER_SESSION_KEY, CLIENT_SESSION_KEY]) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const stored = JSON.parse(raw) as StoredSession;
      if (!stored.token || stored.expiresAt <= Date.now()) {
        localStorage.removeItem(key);
        continue;
      }
      if (stored.origin === origin) return `Bearer ${stored.token}`;
    }
  } catch {
    return null;
  }
  return null;
};

export const withSessionAuthorization = (target: string, init?: RequestInit): RequestInit => {
  const headers = new Headers(init?.headers);
  const authorization = getAuthorizationForUrl(target);
  if (authorization && !headers.has('Authorization')) headers.set('Authorization', authorization);
  return { ...init, headers };
};

export const getBaseUrl = () => {
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
    return window.location.origin;
  }

  if (typeof window !== 'undefined') {
    const discoveredServer = new URLSearchParams(window.location.search).get('server');
    if (discoveredServer) {
      try {
        const url = new URL(`http://${discoveredServer}`);
        if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
          throw new Error('Discovered server address must contain only a host and optional port.');
        }
        return url.origin;
      } catch (error) {
        console.error('Ignoring invalid discovered server address:', error);
      }
    }
  }

  const saved = localStorage.getItem(SAVED_SETTINGS_KEY);
  if (saved) {
    try {
      const settings = JSON.parse(saved);
      if (settings.serverUrl) {
        const url = settings.serverUrl.endsWith('/') ? settings.serverUrl.slice(0, -1) : settings.serverUrl;
        
        // If we are on a public domain (like AI Studio proxy), ignore local serverUrl
        const currentHost = window.location.hostname;
        const isPublicDomain = currentHost.includes('europe-west2.run.app') || currentHost.includes('ai.studio');
        const isLocalServer = url.includes('localhost') || url.includes('127.0.0.1') || url.includes('192.168.') || url.includes('10.0.');
        
        if (isPublicDomain && isLocalServer) {
          return '';
        }
        
        return url;
      }
    } catch (e) {}
  }
  return '';
};

export const fetchApi = async (input: RequestInfo | URL, init?: RequestInit) => {
  let url = typeof input === 'string' ? input : input.toString();
  
  if (url.startsWith('/api')) {
    const baseUrl = getBaseUrl();
    if (baseUrl) {
      const fullUrl = `${baseUrl}${url}`;
      try {
        return await fetch(fullUrl, withSessionAuthorization(fullUrl, init));
      } catch (e) {
        console.warn(`Failed to fetch from baseUrl: ${baseUrl}: ${url}`, e);

        // Never fall back to localhost from a hosted browser.
        const browserHost = typeof window !== 'undefined'
          ? window.location.hostname
          : '';

        const isLocalBrowserHost =
          browserHost === 'localhost' ||
          browserHost === '127.0.0.1' ||
          browserHost === '::1' ||
          /^10\./.test(browserHost) ||
          /^192\.168\./.test(browserHost) ||
          /^172\.(1[6-9]|2[0-9]|3[01])\./.test(browserHost);

        const isHostedBrowser =
          typeof window !== 'undefined' &&
          /^https?:$/.test(window.location.protocol) &&
          !isLocalBrowserHost;

        if (isHostedBrowser) {
          throw new Error(`Unable to reach the application server at ${baseUrl}.`);
        }
      }
    }

    const fallbackUrls = [`http://127.0.0.1:3000${url}`, `http://localhost:3000${url}`];
    let lastError: unknown;

    for (const candidate of fallbackUrls) {
      try {
        const response = await fetch(candidate, withSessionAuthorization(candidate, init));
        return response;
      } catch (e) {
        console.warn(`Failed to fetch from local fallback: ${candidate}`, e);
        lastError = e;
      }
    }

    if (lastError) {
      return Promise.reject(new Error(`Unable to reach local server on port 3000: ${lastError instanceof Error ? lastError.message : String(lastError)}`));
    }
  }
  
  return fetch(url, withSessionAuthorization(url, init));
};
