import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {
  createAutoScannerState,
  handleLocalApiRequest,
} from './scripts/sf6-auto-scanner.mjs';

function sf6LocalAutoImportPlugin() {
  return {
    name: 'sf6-local-auto-import',
    apply: 'serve' as const,
    configureServer(server: {
      middlewares: {
        use: (
          route: string,
          handler: (
            req: import('node:http').IncomingMessage,
            res: import('node:http').ServerResponse,
            next: () => void
          ) => void
        ) => void;
      };
    }) {
      const state = createAutoScannerState('/api/local');
      server.middlewares.use('/api/local', (req, res, next) => {
        const subPath = req.url || '/';
        if (!subPath.startsWith('/')) {
          next();
          return;
        }
        void handleLocalApiRequest(req, res, state, subPath);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), sf6LocalAutoImportPlugin()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
