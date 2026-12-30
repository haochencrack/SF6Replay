import http from 'node:http';
import {
  createAutoScannerState,
  handleLocalApiRequest,
  scanAllPaths,
} from './sf6-auto-scanner.mjs';

const PORT = Number(process.env.SF6_BRIDGE_PORT || 47621);
const HOST = '127.0.0.1';
const state = createAutoScannerState(`http://${HOST}:${PORT}/api`);

const initial = scanAllPaths(state);
console.log(
  `[SF6 Replay Lab Bridge] Ready at http://${HOST}:${PORT} | ` +
    `paths=${initial.detectedPaths.filter((p) => p.exists).length} | ` +
    `replays=${initial.replays.length} | videos=${initial.videos.length}`
);

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = req.url || '/';
  if (url.startsWith('/api/')) {
    const subPath = url.slice('/api'.length) || '/';
    void handleLocalApiRequest(req, res, state, subPath);
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(
    JSON.stringify({
      service: 'sf6-replay-lab-bridge',
      status: 'running',
      api: `/api/status`,
    })
  );
});

server.listen(PORT, HOST);
