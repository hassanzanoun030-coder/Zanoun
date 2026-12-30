import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { fileURLToPath } from 'url';

// Define __dirname for ESM environments
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const normalizeModuleId = (id: string) => id.replace(/\\/g, '/');

const inNodeModule = (id: string, pkg: string) => id.includes(`/node_modules/${pkg}/`);

const includesPackage = (id: string, pkg: string) =>
  id.includes(`/node_modules/${pkg}`) || id.includes(`${pkg}/`);

const toChunkName = (value: string) =>
  value
    .replace(/^@/, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

const cryptoChunkPackages = [
  'crypto-browserify',
  'browserify-sign',
  'browserify-cipher',
  'browserify-aes',
  'browserify-des',
  'browserify-rsa',
  'create-hash',
  'create-hmac',
  'hash-base',
  'sha.js',
  'cipher-base',
  'public-encrypt',
  'parse-asn1',
  'pbkdf2',
  'diffie-hellman',
  'create-ecdh',
  'miller-rabin',
  'elliptic',
  'bn.js',
  'brorand',
  'hmac-drbg',
  'randombytes',
  'randomfill',
  'to-buffer',
  'ripemd160',
  'md5.js',
  'evp_bytestokey',
  'des.js',
  'minimalistic-assert',
  'minimalistic-crypto-utils',
  'stream-browserify',
  'readable-stream',
  'safe-buffer',
  'string_decoder',
  'base64-js',
  'ieee754',
  'events',
  'inherits',
  'process',
  'util',
  'path-browserify',
  'vm-browserify',
] as const;

const tinyPackagesToKeepTogether = [
  'void-elements',
  'html-parse-stringify',
  'is-url',
] as const;

const matchesAnyPackage = (id: string, packages: readonly string[]) =>
  packages.some((pkg) => includesPackage(id, pkg));

const getPackageChunkName = (id: string) => {
  const normalized = normalizeModuleId(id);
  const nodeModulesIndex = normalized.lastIndexOf('/node_modules/');
  if (nodeModulesIndex === -1) return 'vendor';

  const packagePath = normalized.slice(nodeModulesIndex + '/node_modules/'.length);
  const segments = packagePath.split('/');

  if (segments[0]?.startsWith('@') && segments[1]) {
    return `vendor-${toChunkName(`${segments[0]}-${segments[1]}`)}`;
  }

  if (segments[0]) {
    return `vendor-${toChunkName(segments[0])}`;
  }

  return 'vendor';
};

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      base: './',
      publicDir: 'public',
      server: {
        port: 3000,
        host: '0.0.0.0',
        watch: {
          ignored: ['**/release/**'],
        },
      },
      plugins: [
        react(),
        tailwindcss(),
        tsconfigPaths(),
      ],
      optimizeDeps: {
        force: true,
        include: [
          'react',
          'react-dom',
          'react-dom/client',
          'react/jsx-dev-runtime',
          'react-i18next',
          'i18next',
          'framer-motion',
        ],
      },
      build: {
        outDir: 'dist',
        base: './',
        emptyOutDir: true,
        minify: 'esbuild',
        target: 'chrome120', // تحسين التوافق مع نسخة Chromium داخل Electron
        sourcemap: false,
        assetsInlineLimit: 0, // منع الـ base64 للأصول لسرعة الوصول من القرص في Electron
        rollupOptions: {
          onwarn(warning, warn) {
            const message = String(warning.message ?? '');
            const id = String(warning.id ?? '');
            const isVmBrowserifyEvalWarning =
              warning.code === 'EVAL' &&
              (id.includes('vm-browserify') || message.includes('vm-browserify'));

            if (isVmBrowserifyEvalWarning) {
              return;
            }

            warn(warning);
          },
          output: {
            entryFileNames: 'assets/[name]-[hash].js',
            chunkFileNames: 'assets/[name]-[hash].js',
            assetFileNames: 'assets/[name]-[hash].[ext]',
            manualChunks(id) {
              const normalized = normalizeModuleId(id);

              if (id.includes('node_modules')) {
                if (matchesAnyPackage(normalized, tinyPackagesToKeepTogether)) {
                  return 'vendor';
                }

                if (matchesAnyPackage(normalized, cryptoChunkPackages)) {
                  return 'vendor-crypto';
                }

                if (
                  normalized.includes('browserify') ||
                  normalized.includes('crypto-browserify') ||
                  normalized.includes('elliptic') ||
                  normalized.includes('brorand') ||
                  normalized.includes('bn.js') ||
                  normalized.includes('sha.js') ||
                  normalized.includes('pbkdf2') ||
                  normalized.includes('randombytes') ||
                  normalized.includes('randomfill') ||
                  normalized.includes('readable-stream') ||
                  normalized.includes('stream-browserify') ||
                  normalized.includes('vm-browserify')
                ) {
                  return 'vendor-crypto';
                }

                if (inNodeModule(normalized, 'exceljs')) return 'exceljs';
                if (inNodeModule(normalized, 'jspdf')) return 'jspdf';
                if (inNodeModule(normalized, 'html2canvas')) return 'html2canvas';
                if (inNodeModule(normalized, 'recharts')) return 'recharts';
                if (inNodeModule(normalized, '@react-pdf')) return 'react-pdf';
                if (inNodeModule(normalized, 'react-dom')) return 'react-dom';
                if (inNodeModule(normalized, 'react')) return 'react';
                if (inNodeModule(normalized, 'lucide-react')) return 'lucide';
                if (inNodeModule(normalized, 'framer-motion')) return 'framer-motion';
                if (inNodeModule(normalized, '@tanstack/react-query')) return 'react-query';
                if (inNodeModule(normalized, 'axios')) return 'axios';
                if (inNodeModule(normalized, 'date-fns')) return 'date-fns';
                if (inNodeModule(normalized, 'lodash')) return 'lodash';
                if (inNodeModule(normalized, 'socket.io-client')) return 'socketio-client';
                if (inNodeModule(normalized, 'zod')) return 'zod';
                if (inNodeModule(normalized, 'i18next') || inNodeModule(normalized, 'react-i18next')) return 'i18n';
                if (inNodeModule(normalized, 'sonner')) return 'ui-notify';
                return getPackageChunkName(normalized);
              }

              if (id.includes('AppContext.tsx')) {
                return 'app-core-logic';
              }
            }
          }
        },
        commonjsOptions: {
          transformMixedEsModules: true,
        },
        chunkSizeWarningLimit: 3000,
      },
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        global: 'globalThis',
      },
      resolve: {
        alias: {
          '@root': path.resolve(__dirname, './'),
          '@': path.resolve(__dirname, './src'),
          '@services': path.resolve(__dirname, './src/services'),
          '@components': path.resolve(__dirname, './src/components'),
          buffer: 'buffer/',
          process: 'process/browser',
          stream: 'stream-browserify',
          util: 'util/',
          crypto: 'crypto-browserify',
          path: 'path-browserify',
          vm: 'vm-browserify', // حل تحذير externalized vm في سجل البناء
        }
      }
    };
});
