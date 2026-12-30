class DeviceService {
  private fingerprint: string | null = null;

  private buildStableFingerprint(): string {
    const raw = [
      typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      typeof navigator !== 'undefined' ? navigator.platform : 'unknown',
      typeof navigator !== 'undefined' ? navigator.language : 'unknown',
      typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : 'unknown',
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'unknown',
      typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 'unknown') : 'unknown',
      typeof navigator !== 'undefined' ? ((navigator as any).deviceMemory || 'unknown') : 'unknown',
      typeof process !== 'undefined' ? process.platform : 'unknown',
      typeof process !== 'undefined' ? process.arch : 'unknown',
      typeof process !== 'undefined' ? process.version : 'unknown',
    ].join('|');

    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    return (hash >>> 0).toString(16).padStart(8, '0').repeat(4).slice(0, 32);
  }

  async getFingerprint(): Promise<string> {
    if (this.fingerprint) return this.fingerprint;

    try {
      this.fingerprint = this.buildStableFingerprint();
    } catch (e) {
      console.warn('Stable fingerprint generation failed, using fallback:', e);
      const info = this.getDeviceInfo();
      this.fingerprint = btoa(`${info.userAgent}-${info.screenResolution}-${info.language}`).replace(/[^a-f0-9]/gi, '').substring(0, 32);
    }

    return this.fingerprint;
  }

  getDeviceInfo(_arg?: any) {
    return {
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      platform: typeof navigator !== 'undefined' ? navigator.platform : 'unknown',
      language: typeof navigator !== 'undefined' ? navigator.language : 'unknown',
      screenResolution: typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : 'unknown',
      timeZone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'unknown',
      cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 'unknown' : 'unknown',
      memory: typeof navigator !== 'undefined' ? (navigator as any).deviceMemory || 'unknown' : 'unknown',
      fingerprint: this.fingerprint || undefined,
      licenseKey: undefined
    };
  }
}

export const deviceService = new DeviceService();
