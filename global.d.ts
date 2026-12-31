import type { User } from './types';

declare global {
  interface ScreenOrientation {
    lock(orientation: 'any' | 'natural' | 'landscape' | 'landscape-primary' | 'landscape-secondary' | 'portrait' | 'portrait-primary' | 'portrait-secondary'): Promise<void>;
  }

  interface PasswordCredential extends Credential {
    readonly password: string;
  }

  interface PasswordCredentialData {
    id: string;
    password: string;
    name?: string;
    iconURL?: string;
  }

  interface CredentialRequestOptions {
    password?: boolean;
  }

  var PasswordCredential: {
    prototype: PasswordCredential;
    new(data: PasswordCredentialData): PasswordCredential;
  };

  namespace React {
    interface CSSProperties {
      WebkitAppRegion?: 'drag' | 'no-drag' | 'inherit';
    }
  }

  declare module '*.PNG' {
    const source: string;
    export default source;
  }

  interface FileSystemDirectoryHandle {
    kind: 'directory';
    name: string;
  }

  interface Window {
    showDirectoryPicker?(): Promise<FileSystemDirectoryHandle>;
    electronAPI?: {
      getServerInfo?: () => Promise<{ ip: string; port: number; status: string }>;
      requestRestart?: () => Promise<{ success: boolean; error?: string }>;
      openDateTimeSettings?: () => Promise<{ success: boolean; error?: string }>;
      getTrustedNetworkTime?: () => Promise<{ trustedTime: number }>;
      printPreview?: () => Promise<{ success: boolean; filePath?: string; error?: string }>;
      getPrinters?: () => Promise<{
        success: boolean;
        printers?: Array<{ name: string; displayName: string; description: string; isDefault: boolean; status: number }>;
        error?: string;
      }>;
      printDocument?: (options: {
        deviceName: string;
        orientation: 'portrait' | 'landscape';
        paperSize: 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal' | 'Tabloid';
        copies: number;
        color: boolean;
        duplexMode: 'simplex' | 'shortEdge' | 'longEdge';
      }) => Promise<{ success: boolean; error?: string }>;
      saveRememberedCredentials?: (credentials: { username: string; password: string }) => Promise<{ success: boolean; error?: string; errorCode?: string }>;
      loadRememberedCredentials?: () => Promise<{ success: boolean; username?: string; password?: string; error?: string; errorCode?: string }>;
      clearRememberedCredentials?: () => Promise<{ success: boolean; error?: string; errorCode?: string }>;
      loginToLocalDataServer?: (credentials: { username: string; password: string }) => Promise<{
        reachable: boolean;
        status?: number;
        data?: { user?: User; token?: string; expiresAt?: number };
        error?: string;
      }>;
      windowControl?: (action: 'minimize' | 'maximize' | 'close') => Promise<{ success: boolean; maximized?: boolean }>;
      setEmergencySessionUser?: (user: User | null) => void;
      getEmergencyRecoveryState?: () => { user: User | null; action: 'hub' | 'logout' | null } | null;
      acknowledgeEmergencyRecovery?: (action: 'hub' | 'logout') => void;
      openItemInFolder?: (filePath: string) => Promise<{ success: boolean; error?: string }>;
      runElectronDev?: (projectPath: string) => Promise<{ success: boolean; error?: string }>;
    };
    emergencyControls?: {
      requestAction: (action: 'hub' | 'logout' | 'restart') => Promise<{ success: boolean }>;
    };
  }
}

export {};
