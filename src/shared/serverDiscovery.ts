/**
 * نظام اكتشاف السيرفر التلقائي
 * يتعامل مع البحث عن السيرفر على الشبكة المحلية
 */

let os: any = null;
let http: any = null;
try {
  // require only when running in Node (main process)
  // in renderer (browser) these modules are unavailable and will throw
  // so guard with try/catch
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  os = require('os');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  http = require('http');
} catch (e) {
  os = null;
  http = null;
}

export interface ServerInfo {
  ip: string;
  port: number;
  version: string;
  isOnline: boolean;
  timestamp: number;
}

export class ServerDiscovery {
  private static readonly DEFAULT_PORT = 3000;
  private static readonly FALLBACK_PORTS = [3000, 3001] as const;
  private static readonly BROADCAST_PORT = 4000;
  private static readonly TIMEOUT = 2000;
  private static readonly CACHE_TIME = 30000; // 30 ثانية

  private static cache: { server: ServerInfo | null; timestamp: number } = {
    server: null,
    timestamp: 0
  };

  /**
   * احصل على عنوان IP المحلي للجهاز
   */
  static getLocalIP(): string {
    try {
      if (os) {
        const interfaces = os.networkInterfaces();
        for (const name of Object.keys(interfaces)) {
          for (const iface of interfaces[name] || []) {
            if (iface.family === 'IPv4' && !iface.internal) {
              return iface.address;
            }
          }
        }
      }
    } catch (e) {
      // ignore
    }
    // In renderer we can't reliably get local interface; fallback to hostname
    if (typeof window !== 'undefined' && window.location) {
      return window.location.hostname || 'localhost';
    }
    return 'localhost';
  }

  /**
   * احصل على نطاق الشبكة من عنوان IP المحلي
   */
  static getNetworkRange(): string[] {
    const localIP = this.getLocalIP();
    const parts = localIP.split('.');
    const baseIP = `${parts[0]}.${parts[1]}.${parts[2]}`;
    const ips: string[] = [];

    // البحث في نطاق 1-254
    for (let i = 1; i <= 254; i++) {
      ips.push(`${baseIP}.${i}`);
    }
    return ips;
  }

  /**
   * Normalize host input and optionally extract explicit port.
   */
  static normalizeHost(input: string): { host: string; port?: number } {
    const raw = String(input || '').trim();
    if (!raw) return { host: '' };

    const withoutProtocol = raw.replace(/^https?:\/\//i, '').split('/')[0];
    const [host, portStr] = withoutProtocol.split(':');
    const parsedPort = portStr ? Number(portStr) : NaN;
    const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : undefined;
    return { host: host || withoutProtocol, port };
  }

  /**
   * Probe compatible server endpoints and return normalized server info.
   */
  static async probeServer(host: string, port: number): Promise<ServerInfo | null> {
    if (!host) return null;

    const tryJson = async (path: string): Promise<any | null> => {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), this.TIMEOUT);
      try {
        const resp = await fetch(`http://${host}:${port}${path}`, { method: 'GET', signal: ac.signal });
        clearTimeout(timer);
        if (!resp.ok) return null;
        return await resp.json().catch(() => null);
      } catch (_e) {
        clearTimeout(timer);
        return null;
      }
    };

    const serverInfo = await tryJson('/api/server-info');
    if (serverInfo) {
      return {
        ip: host,
        port,
        version: serverInfo.version || '1.0.0',
        isOnline: true,
        timestamp: Date.now(),
      };
    }

    const discoveryInfo = await tryJson('/api/discovery');
    if (discoveryInfo && (discoveryInfo.isAdFactoryServer || discoveryInfo.status === 'ready' || discoveryInfo.status === 'ok')) {
      return {
        ip: host,
        port,
        version: discoveryInfo.version || '1.0.0',
        isOnline: true,
        timestamp: Date.now(),
      };
    }

    const healthInfo = await tryJson('/api/health');
    if (healthInfo && healthInfo.status === 'ok') {
      return {
        ip: host,
        port,
        version: '1.0.0',
        isOnline: true,
        timestamp: Date.now(),
      };
    }

    return null;
  }

  /**
   * تحقق من توفر السيرفر على عنوان IP معين
   */
  static async checkServer(ip: string, port: number = this.DEFAULT_PORT): Promise<boolean> {
    const normalized = this.normalizeHost(ip);
    const host = normalized.host;
    const candidatePorts = normalized.port
      ? [normalized.port]
      : [port, ...this.FALLBACK_PORTS.filter((p) => p !== port)];

    if (!host) return false;

    // If fetch is available (renderer), use it with AbortController
    if (typeof fetch === 'function') {
      for (const candidatePort of candidatePorts) {
        const info = await this.probeServer(host, candidatePort);
        if (info) return true;
      }
      return false;
    }

    // Node fallback using http
    if (http) {
      return new Promise((resolve) => {
        const req = http.get(
          {
            hostname: host,
            port,
            path: '/api/health',
            timeout: this.TIMEOUT,
          },
          (res: any) => {
            resolve(res.statusCode === 200);
            req.destroy();
          }
        );

        req.on('error', () => resolve(false));
        req.on('timeout', () => {
          req.destroy();
          resolve(false);
        });
      });
    }

    return false;
  }

  /**
   * احصل على معلومات السيرفر
   */
  static async getServerInfo(ip: string, port: number = this.DEFAULT_PORT): Promise<ServerInfo | null> {
    const normalized = this.normalizeHost(ip);
    const host = normalized.host;
    const candidatePorts = normalized.port
      ? [normalized.port]
      : [port, ...this.FALLBACK_PORTS.filter((p) => p !== port)];

    if (!host) return null;

    if (typeof fetch === 'function') {
      for (const candidatePort of candidatePorts) {
        const info = await this.probeServer(host, candidatePort);
        if (info) return info;
      }
      return null;
    }

    if (http) {
      return new Promise((resolve) => {
        const req = http.get(
          {
            hostname: host,
            port,
            path: '/api/server-info',
            timeout: this.TIMEOUT,
          },
          (res: any) => {
            let data = '';
            res.on('data', (chunk: any) => (data += chunk));
            res.on('end', () => {
              try {
                const info = JSON.parse(data);
                resolve({
                  ip: host,
                  port,
                  version: info.version || '1.0.0',
                  isOnline: true,
                  timestamp: Date.now(),
                });
              } catch {
                resolve(null);
              }
              req.destroy();
            });
          }
        );

        req.on('error', () => resolve(null));
        req.on('timeout', () => {
          req.destroy();
          resolve(null);
        });
      });
    }

    return null;
  }

  /**
   * ابحث عن السيرفر على الشبكة
   */
  static async findServer(customIP?: string): Promise<ServerInfo | null> {
    // تحقق من الذاكرة المؤقتة
    const now = Date.now();
    if (this.cache.server && now - this.cache.timestamp < this.CACHE_TIME) {
      if (await this.checkServer(this.cache.server.ip)) {
        return this.cache.server;
      }
    }

    // إذا تم توفير IP مخصص، جرب أولاً
    if (customIP) {
      const info = await this.getServerInfo(customIP);
      if (info) {
        this.cache = { server: info, timestamp: now };
        return info;
      }
    }

    // If running in a browser renderer, avoid large network scans
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      // Try localhost and current host as a best-effort
      const currentHost = window.location.hostname || 'localhost';
      const candidates = Array.from(new Set([currentHost, 'localhost', '127.0.0.1']));
      for (const cand of candidates) {
        const info = await this.getServerInfo(cand);
        if (info) {
          this.cache = { server: info, timestamp: now };
          return info;
        }
      }
      return null;
    }

    // Node: scan network range (as before)
    const networkRange = this.getNetworkRange();
    const promises = networkRange.map((ip) => this.getServerInfo(ip));

    const results = await Promise.race([
      Promise.all(promises),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);

    if (results) {
      const server = (results as (ServerInfo | null)[]).find((s) => s !== null);
      if (server) {
        this.cache = { server, timestamp: now };
        return server;
      }
    }

    return null;
  }

  /**
   * امسح الذاكرة المؤقتة
   */
  static clearCache(): void {
    this.cache = { server: null, timestamp: 0 };
  }
}
