export interface RememberedCredentials {
  username: string;
  password: string;
}

interface CredentialResult {
  success: boolean;
  username?: string;
  password?: string;
  error?: string;
  errorCode?: string;
  storageMode?: 'browser';
}

const browserPasswordCredentialsAvailable = () =>
  window.isSecureContext &&
  typeof PasswordCredential !== 'undefined' &&
  typeof navigator.credentials?.get === 'function' &&
  typeof navigator.credentials?.store === 'function';

const isCredentialManagerUnsupported = (error: unknown) =>
  error instanceof DOMException && error.name === 'NotSupportedError';

export async function saveRememberedCredentials(
  credentials: RememberedCredentials
): Promise<'browser' | 'secure'> {
  if (window.electronAPI?.saveRememberedCredentials) {
    const result = await window.electronAPI.saveRememberedCredentials(credentials);
    if (!result.success) throw new Error(result.error || 'Secure credential storage failed.');
    return 'secure';
  }

  if (!browserPasswordCredentialsAvailable()) {
    return 'browser';
  }

  try {
    const saved = new PasswordCredential({
      id: credentials.username.trim(),
      name: credentials.username.trim(),
      password: credentials.password,
    });
    await navigator.credentials.store(saved);
    return 'secure';
  } catch (error) {
    if (isCredentialManagerUnsupported(error)) return 'browser';
    throw error;
  }
}

export async function loadRememberedCredentials(): Promise<CredentialResult> {
  if (window.electronAPI?.loadRememberedCredentials) {
    return window.electronAPI.loadRememberedCredentials();
  }

  if (!browserPasswordCredentialsAvailable()) {
    return { success: true, username: '', password: '', storageMode: 'browser' };
  }

  let credential: Credential | null;
  try {
    credential = await navigator.credentials.get({
      password: true,
      mediation: 'silent',
    });
  } catch (error) {
    if (isCredentialManagerUnsupported(error)) {
      return { success: true, username: '', password: '', storageMode: 'browser' };
    }
    throw error;
  }
  if (!(credential instanceof PasswordCredential)) {
    return { success: true, username: '', password: '', storageMode: 'browser' };
  }

  return {
    success: true,
    username: credential.id,
    password: credential.password,
  };
}

export async function clearRememberedCredentials(): Promise<void> {
  if (window.electronAPI?.clearRememberedCredentials) {
    const result = await window.electronAPI.clearRememberedCredentials();
    if (!result.success) throw new Error(result.error || 'Could not clear remembered credentials.');
    return;
  }

  try {
    await navigator.credentials?.preventSilentAccess?.();
  } catch (error) {
    if (!isCredentialManagerUnsupported(error)) throw error;
  }
}
