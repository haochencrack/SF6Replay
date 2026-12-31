import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAutoRecorder, getAutoRecordOutputDir } from './sf6-auto-recorder.mjs';

const SKIP_DIRS = new Set([
  'natives',
  'movie',
  'movies',
  'dlc',
  'node_modules',
  '.git',
  'shadercache',
  'crashreport',
  '__pycache__',
  '$recycle.bin',
  'system volume information',
]);

const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv']);
const MIME_MAP = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
};

const MAX_SCAN_DEPTH = 3;
const MAX_JSON_SIZE = 25 * 1024 * 1024; // 25 MB safety limit
const MAX_VIDEOS = 60;
const MAX_REPLAYS = 80;

export function parseSteamLibraryVdf(content) {
  const roots = new Set();
  if (!content || typeof content !== 'string') return [];
  const regex = /"path"\s+"([^"]+)"/gi;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const raw = match[1].replace(/\\\\/g, '\\').trim();
    if (raw) roots.add(path.normalize(raw));
  }
  return Array.from(roots);
}

function safeExistsDir(p) {
  try {
    return fs.existsSync(p) && fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function safeReadFile(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

function isValidReplayJson(data) {
  if (!data || typeof data !== 'object') return false;
  return (
    typeof data.matchId === 'string' &&
    data.matchId.length > 0 &&
    (data.playerSide === 1 || data.playerSide === 2) &&
    !!data.p1 &&
    typeof data.p1.characterId === 'string' &&
    !!data.p2 &&
    typeof data.p2.characterId === 'string' &&
    Array.isArray(data.rounds)
  );
}

export function detectWindowsPaths(customPaths = []) {
  const results = [];
  const seen = new Set();

  const pushPath = (dirPath, kind, label) => {
    if (!dirPath) return;
    const normalized = path.normalize(dirPath);
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      path: normalized,
      kind,
      label,
      exists: safeExistsDir(normalized),
    });
  };

  // 1. Discover Steam roots & SF6 installations
  const steamCandidates = [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
  ];
  for (const drive of ['C', 'D', 'E', 'F', 'G', 'H']) {
    steamCandidates.push(`${drive}:\\Steam`);
    steamCandidates.push(`${drive}:\\SteamLibrary`);
    steamCandidates.push(`${drive}:\\Games\\Steam`);
  }

  const steamRoots = new Set();
  for (const root of steamCandidates) {
    if (!safeExistsDir(root)) continue;
    steamRoots.add(path.normalize(root));
    const vdf = safeReadFile(path.join(root, 'steamapps', 'libraryfolders.vdf'));
    if (vdf) {
      for (const lib of parseSteamLibraryVdf(vdf)) {
        steamRoots.add(lib);
      }
    }
  }

  let foundAnySf6 = false;
  for (const root of steamRoots) {
    const sf6Dir = path.join(root, 'steamapps', 'common', 'Street Fighter 6');
    const replayDir = path.join(sf6Dir, 'reframework', 'data', 'sf6_replay_lab', 'replays');
    const refDataDir = path.join(sf6Dir, 'reframework', 'data');
    const sf6VideoDir = path.join(sf6Dir, 'reframework', 'data', 'sf6_replay_lab', 'videos');

    if (safeExistsDir(replayDir)) {
      foundAnySf6 = true;
      pushPath(replayDir, 'sf6_replays', 'SF6 REFramework 回放导出目录');
    } else if (safeExistsDir(refDataDir)) {
      foundAnySf6 = true;
      pushPath(refDataDir, 'sf6_replays', 'SF6 REFramework 数据目录');
    } else if (safeExistsDir(sf6Dir)) {
      foundAnySf6 = true;
      pushPath(sf6Dir, 'sf6_replays', 'Street Fighter 6 安装目录');
    }
    if (safeExistsDir(sf6VideoDir)) {
      pushPath(sf6VideoDir, 'videos', 'SF6 回放录像目录');
    }

    // Steam native game recordings
    const userDataDir = path.join(root, 'userdata');
    if (safeExistsDir(userDataDir)) {
      try {
        for (const sub of fs.readdirSync(userDataDir)) {
          const recDir = path.join(userDataDir, sub, 'gamerecordings');
          if (safeExistsDir(recDir)) {
            pushPath(recDir, 'videos', `Steam 游戏录制 (${sub})`);
          }
        }
      } catch {
        // ignore permission errors
      }
    }
  }

  if (!foundAnySf6) {
    pushPath(
      'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Street Fighter 6\\reframework\\data\\sf6_replay_lab\\replays',
      'sf6_replays',
      'SF6 REFramework 默认回放目录'
    );
  }

  // 2. Standard Windows recording directories (SF6Replay auto-record dir first)
  const home = os.homedir();
  const videoCandidates = [
    { p: getAutoRecordOutputDir(), label: 'SF6Replay 自动录制' },
    { p: path.join(home, 'Videos', 'Street Fighter 6'), label: '系统视频 / Street Fighter 6' },
    { p: path.join(home, 'Videos', 'OBS'), label: '系统视频 / OBS' },
    { p: path.join(home, 'Videos', 'Captures'), label: '系统视频 / Windows 捕获' },
    { p: path.join(home, 'Videos'), label: '系统视频目录 (Videos)' },
  ];

  for (const vc of videoCandidates) {
    pushPath(vc.p, 'videos', vc.label);
  }

  // 3. User-added custom paths
  for (const cp of customPaths) {
    if (typeof cp === 'string' && cp.trim()) {
      pushPath(cp.trim(), 'custom', '自定义扫描目录');
    }
  }

  return results;
}

function walkDirBounded(rootDir, maxDepth, onFile) {
  const stack = [{ dir: rootDir, depth: 0 }];
  const visited = new Set();

  while (stack.length > 0) {
    const { dir, depth } = stack.pop();
    const key = path.resolve(dir).toLowerCase();
    if (visited.has(key)) continue;
    visited.add(key);

    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth >= maxDepth) continue;
        if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
        stack.push({ dir: fullPath, depth: depth + 1 });
      } else if (entry.isFile()) {
        onFile(fullPath, entry.name);
      }
    }
  }
}

export function createAutoScannerState(apiPrefix = '/api/local') {
  const customPathsFile = path.join(os.homedir(), '.sf6-replay-lab-paths.json');
  let customPaths = [];
  try {
    const saved = safeReadFile(customPathsFile);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        customPaths = parsed.filter((x) => typeof x === 'string' && x.trim());
      }
    }
  } catch {
    customPaths = [];
  }

  const state = {
    apiPrefix,
    customPaths,
    detectedPaths: [],
    replays: [],
    videos: [],
    videoRegistry: new Map(), // opaque id -> absolutePath
    scannedAt: null,
    saveCustomPaths() {
      try {
        fs.writeFileSync(customPathsFile, JSON.stringify(state.customPaths, null, 2), 'utf8');
      } catch {
        // ignore write errors
      }
    },
    recorder: null,
  };

  state.recorder = createAutoRecorder({
    getSignalPaths: () =>
      state.detectedPaths
        .filter((d) => d.kind === 'sf6_replays')
        .map((d) => path.join(path.dirname(d.path), 'recorder_signal.json')),
    onRecordingComplete: () => {
      try {
        scanAllPaths(state);
      } catch {
        // ignore rescan errors
      }
    },
  });
  scanAllPaths(state);
  state.recorder.start();

  return state;
}

export function scanAllPaths(state) {
  const detected = detectWindowsPaths(state.customPaths);
  const replaysById = new Map();
  const videosById = new Map();
  const nextRegistry = new Map();

  for (const dp of detected) {
    dp.jsonCount = 0;
    dp.videoCount = 0;
    if (!dp.exists) continue;

    // Avoid scanning Videos twice when subdirectories already exist in `detected`
    const isVideosRoot = path.basename(dp.path).toLowerCase() === 'videos';
    const depth = isVideosRoot ? 1 : MAX_SCAN_DEPTH;

    walkDirBounded(dp.path, depth, (fullPath, name) => {
      const ext = path.extname(name).toLowerCase();

      if (ext === '.json' && replaysById.size < MAX_REPLAYS) {
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size <= 0 || stat.size > MAX_JSON_SIZE) return;
          const raw = fs.readFileSync(fullPath, 'utf8');
          const parsed = JSON.parse(raw);
          if (!isValidReplayJson(parsed)) return;
          dp.jsonCount++;
          if (!replaysById.has(parsed.matchId)) {
            replaysById.set(parsed.matchId, {
              ...parsed,
              schemaVersion: '1.0',
              source: 'folder',
              sourceFileName: name,
            });
          }
        } catch {
          // ignore non-replay or half-written JSON files
        }
      } else if (VIDEO_EXTS.has(ext) && videosById.size < MAX_VIDEOS) {
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size <= 0) return;
          const id = crypto.createHash('sha1').update(fullPath.toLowerCase()).digest('hex').slice(0, 16);
          dp.videoCount++;
          nextRegistry.set(id, fullPath);
          if (!videosById.has(id)) {
            videosById.set(id, {
              id,
              name,
              size: stat.size,
              lastModified: stat.mtimeMs,
              folderLabel: dp.label,
              streamUrl: `${state.apiPrefix}/video?id=${id}`,
              source: 'local_auto',
            });
          }
        } catch {
          // ignore stat errors
        }
      }
    });
  }

  state.detectedPaths = detected;
  state.replays = Array.from(replaysById.values()).sort((a, b) =>
    String(b.playedAt || '') > String(a.playedAt || '') ? 1 : -1
  );
  state.videos = Array.from(videosById.values()).sort((a, b) => b.lastModified - a.lastModified);
  state.videoRegistry = nextRegistry;
  state.scannedAt = new Date().toISOString();

  return {
    detectedPaths: state.detectedPaths,
    replays: state.replays,
    videos: state.videos,
    scannedAt: state.scannedAt,
    customPaths: state.customPaths,
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function streamVideoFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.statusCode = 404;
    res.end('Video not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.end();
      return;
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
    if (start >= fileSize || start > end) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.end();
      return;
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.statusCode = 200;
    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(filePath).pipe(res);
  }
}

export async function handleLocalApiRequest(req, res, state, subPath) {
  if (!state.scannedAt) {
    scanAllPaths(state);
  }

  const parsedUrl = new URL(subPath, 'http://127.0.0.1');
  const route = parsedUrl.pathname;

  if (req.method === 'GET' && route === '/status') {
    if (state.recorder?.refreshObsStatus) {
      await state.recorder.refreshObsStatus(false, 450);
    }
    sendJson(res, 200, {
      ok: true,
      detectedPaths: state.detectedPaths,
      customPaths: state.customPaths,
      replayCount: state.replays.length,
      videoCount: state.videos.length,
      scannedAt: state.scannedAt,
      recorder: state.recorder?.getStatus() ?? null,
    });
    return;
  }

  if (req.method === 'POST' && route === '/recorder') {
    try {
      const body = await readJsonBody(req);
      if (body.testObs && state.recorder?.refreshObsStatus) {
        await state.recorder.refreshObsStatus(true, 1200);
      }
      const recorder = state.recorder?.updateSettings({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        preferredBackend: body.preferredBackend,
      });
      sendJson(res, 200, { ok: true, recorder });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: String(err?.message || err) });
    }
    return;
  }

  if (req.method === 'GET' && route === '/replays') {
    sendJson(res, 200, { replays: state.replays, scannedAt: state.scannedAt });
    return;
  }

  if (req.method === 'GET' && route === '/videos') {
    sendJson(res, 200, { videos: state.videos, scannedAt: state.scannedAt });
    return;
  }

  if (req.method === 'GET' && route === '/video') {
    const id = parsedUrl.searchParams.get('id') || '';
    const filePath = state.videoRegistry.get(id);
    if (!filePath) {
      res.statusCode = 404;
      res.end('Unknown video id');
      return;
    }
    streamVideoFile(req, res, filePath);
    return;
  }

  if (req.method === 'POST' && route === '/rescan') {
    const result = scanAllPaths(state);
    sendJson(res, 200, { ok: true, ...result });
    return;
  }

  if (req.method === 'POST' && route === '/paths') {
    try {
      const body = await readJsonBody(req);
      const action = body.action || 'add';
      const dirPath = typeof body.path === 'string' ? body.path.trim() : '';
      if (!dirPath) {
        sendJson(res, 400, { ok: false, error: '路径不能为空' });
        return;
      }
      const norm = path.normalize(dirPath);
      if (action === 'remove') {
        state.customPaths = state.customPaths.filter(
          (p) => path.normalize(p).toLowerCase() !== norm.toLowerCase()
        );
      } else {
        if (!state.customPaths.some((p) => path.normalize(p).toLowerCase() === norm.toLowerCase())) {
          state.customPaths.push(norm);
        }
      }
      state.saveCustomPaths();
      const result = scanAllPaths(state);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: String(err?.message || err) });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${route}` });
}
