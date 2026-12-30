import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const target = path.join(process.cwd(), 'dist');
const maxAttempts = 10;
const baseRetryDelayMs = 750;
const retryableCodes = new Set(['EBUSY', 'EPERM', 'ENOTEMPTY', 'EACCES', 'UNKNOWN']);

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function isRetryableError(error: any) {
  const code = error?.code;
  const message = `${error?.message || ''} ${code || ''}`.toLowerCase();

  return (
    retryableCodes.has(code) ||
    message.includes('being used by another process') ||
    message.includes('resource busy') ||
    message.includes('access is denied') ||
    message.includes('used by another process')
  );
}

function getEntrySummary(root: string) {
  if (!fs.existsSync(root)) {
    return '(missing)';
  }

  try {
    const entries = fs.readdirSync(root, { withFileTypes: true }).slice(0, 15);
    return entries.length
      ? entries
          .map(entry => {
            const fullPath = path.join(root, entry.name);
            try {
              const stat = fs.statSync(fullPath);
              const kind = entry.isDirectory() ? 'dir' : 'file';
              return `${kind}: ${entry.name} (${stat.size} bytes)`;
            } catch {
              return `${entry.isDirectory() ? 'dir' : 'file'}: ${entry.name}`;
            }
          })
          .join(' | ')
      : '(empty)';
  } catch (error) {
    return `unavailable: ${error instanceof Error ? error.message : String(error)}`;
  }
}

function findLikelyBlockingEntry(root: string): string | null {
  if (!fs.existsSync(root)) {
    return null;
  }

  try {
    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(root, entry.name);
      try {
        const probePath = `${fullPath}.probe-${Date.now()}`;
        fs.renameSync(fullPath, probePath);
        fs.renameSync(probePath, fullPath);
      } catch (error) {
        return fullPath;
      }
    }
  } catch (error) {
    console.warn(`Unable to inspect dist entries: ${error instanceof Error ? error.message : String(error)}`);
  }

  return null;
}

function removeWithWindowsFallback() {
  const isWindows = process.platform === 'win32';

  if (!isWindows) {
    fs.rmSync(target, { recursive: true, force: true });
    return;
  }

  const escapedTarget = target.replace(/'/g, "''");

  try {
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `if (Test-Path '${escapedTarget}') { Remove-Item -LiteralPath '${escapedTarget}' -Force -Recurse -ErrorAction Stop }`,
      ],
      {
        stdio: 'ignore',
        windowsHide: true,
      }
    );
  } catch (firstError) {
    try {
      const tempTarget = `${target}.delete-${Date.now()}`;
      fs.renameSync(target, tempTarget);
      fs.rmSync(tempTarget, { recursive: true, force: true });
    } catch (secondError) {
      const likelyBlockingEntry = findLikelyBlockingEntry(target);
      const extraContext = likelyBlockingEntry
        ? ` Likely blocking entry: ${likelyBlockingEntry}`
        : '';
      const entrySummary = getEntrySummary(target);
      throw new Error(
        `Windows fallback failed: ${firstError instanceof Error ? firstError.message : String(firstError)} | ${secondError instanceof Error ? secondError.message : String(secondError)}${extraContext}. Entries: ${entrySummary}`
      );
    }
  }
}

async function removeDist() {
  if (!fs.existsSync(target)) {
    console.log(`Nothing to remove at ${target}`);
    return;
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      fs.rmSync(target, { recursive: true, force: true });
      console.log(`Removed ${target}`);
      return;
    } catch (error: any) {
      const canRetry = isRetryableError(error);

      if (canRetry && attempt < maxAttempts) {
        const delayMs = baseRetryDelayMs * attempt;
        const likelyBlockingEntry = findLikelyBlockingEntry(target);
        const entrySummary = getEntrySummary(target);
        console.warn(
          `Failed to remove dist on attempt ${attempt} (${error.code || error.message}). Retrying in ${delayMs}ms...` +
            (likelyBlockingEntry ? ` Likely blocking entry: ${likelyBlockingEntry}` : '') +
            ` Entries: ${entrySummary}`
        );
        await sleep(delayMs);
        continue;
      }

      try {
        removeWithWindowsFallback();
        if (!fs.existsSync(target)) {
          console.log(`Removed ${target} via Windows fallback`);
          return;
        }
      } catch (fallbackError: any) {
        console.error(`Unable to remove dist directory: ${fallbackError.message || fallbackError}`);
        process.exit(1);
      }

      if (fs.existsSync(target)) {
        const likelyBlockingEntry = findLikelyBlockingEntry(target);
        const entrySummary = getEntrySummary(target);
        console.error(
          `Unable to remove dist directory: ${error.message || error}` +
            (likelyBlockingEntry ? ` Likely blocking entry: ${likelyBlockingEntry}` : '') +
            ` Entries: ${entrySummary}`
        );
        process.exit(1);
      }
    }
  }
}

void removeDist().catch(error => {
  console.error(`Unable to remove dist directory: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
