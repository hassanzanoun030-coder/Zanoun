
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import './i18n';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const detailedErrors = (window as any).__detailedErrors || [];
(window as any).__detailedErrors = detailedErrors;
const maxDetailedErrors = 100;
const origConsoleError = console.error.bind(console);

const describeErrorValue = (value: unknown): string => {
  if (value instanceof Error) {
    return value.stack || `${value.name}: ${value.message}`;
  }
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

const recordDetailedError = (error: Record<string, unknown>) => {
  detailedErrors.push(error);
  if (detailedErrors.length > maxDetailedErrors) {
    detailedErrors.splice(0, detailedErrors.length - maxDetailedErrors);
  }
};

window.onerror = (message, source, lineno, colno, error) => {
  const details = {
    type: 'error',
    message,
    source,
    lineno,
    colno,
    stack: error ? error.stack : null,
    time: Date.now()
  };
  recordDetailedError(details);
  origConsoleError('Uncaught application error:', details);
  return false;
};

window.onunhandledrejection = (event) => {
  const details = {
    type: 'unhandledrejection',
    reason: describeErrorValue(event.reason).slice(0, 4000),
    time: Date.now()
  };
  recordDetailedError(details);
  origConsoleError('Unhandled application rejection:', details);
};

const root = ReactDOM.createRoot(rootElement);

const clearStaleRuntimeCaches = async () => {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }

    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((name) => caches.delete(name)));
    }
  } catch (error) {
    console.warn('Failed to clear stale runtime caches:', error);
  }
};

// Instrument console.error to capture detailed errors (duplicate-key debugging)
console.error = (...args: any[]) => {
  try {
    const stack = new Error().stack;
    recordDetailedError({
      type: 'console.error',
      message: args.map(describeErrorValue).join(' ').slice(0, 4000),
      stack,
      time: Date.now()
    });
  } catch (e) {
    // ignore
  }
  origConsoleError(...args);
};

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

void clearStaleRuntimeCaches();
