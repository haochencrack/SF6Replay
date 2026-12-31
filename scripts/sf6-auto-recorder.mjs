import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MAX_RECORD_MS = 8 * 60 * 1000; // 8 min safety cutoff
const POLL_INTERVAL_MS = 400;
const SETTINGS_FILE = path.join(os.homedir(), '.sf6-replay-lab-recorder.json');

export function getAutoRecordOutputDir() {
  return path.join(os.homedir(), 'Videos', 'SF6Replay');
}

export function findFfmpegPath() {
  // 1. Check PATH first
  try {
    const res = spawnSync('where.exe', ['ffmpeg'], { encoding: 'utf8', timeout: 3000 });
    if (res.status === 0 && res.stdout) {
      const first = res.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l && fs.existsSync(l));
      if (first) return first;
    }
  } catch {
    // ignore
  }

  // 2. Check WinGet package folder (works even before terminal PATH refresh)
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const pkgRoot = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(pkgRoot)) {
    try {
      const dirs = fs.readdirSync(pkgRoot, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory() || !d.name.toLowerCase().includes('ffmpeg')) continue;
        const found = findFileRecursive(path.join(pkgRoot, d.name), 'ffmpeg.exe', 4);
        if (found) return found;
      }
    } catch {
      // ignore
    }
  }

  // 3. Common static locations
  const candidates = [
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  return null;
}

function findFileRecursive(dir, targetLower, maxDepth) {
  if (maxDepth < 0) return null;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isFile() && e.name.toLowerCase() === targetLower) return full;
    if (e.isDirectory()) {
      const hit = findFileRecursive(full, targetLower, maxDepth - 1);
      if (hit) return hit;
    }
  }
  return null;
}

function detectNvenc(ffmpegPath) {
  if (!ffmpegPath) return false;
  try {
    const res = spawnSync(ffmpegPath, ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      timeout: 5000,
    });
    return res.status === 0 && /h264_nvenc/i.test(res.stdout || '');
  } catch {
    return false;
  }
}

function readObsWsConfig() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const cfgPath = path.join(appData, 'obs-studio', 'plugin_config', 'obs-websocket', 'config.json');
  try {
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (!raw.server_enabled) return null;
    return {
      port: Number(raw.server_port) || 4455,
      authRequired: Boolean(raw.auth_required),
      password: typeof raw.server_password === 'string' ? raw.server_password : '',
    };
  } catch {
    return null;
  }
}

// Minimal zero-dependency OBS WebSocket v5 client (uses Node built-in global WebSocket)
function sendObsRequest(obsCfg, requestType, requestData = {}, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    if (!obsCfg || typeof WebSocket === 'undefined') {
      reject(new Error('OBS WebSocket unavailable'));
      return;
    }

    let settled = false;
    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(val);
    };

    const ws = new WebSocket(`ws://127.0.0.1:${obsCfg.port}`);
    const timer = setTimeout(() => finish(new Error('OBS WS timeout')), timeoutMs);
    const reqId = `sf6-${Date.now()}`;

    ws.addEventListener('error', () => finish(new Error('OBS WS connect failed')));
    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }

      // Op 0: Hello
      if (msg.op === 0) {
        const identify = { rpcVersion: 1 };
        const auth = msg.d?.authentication;
        if (obsCfg.authRequired && auth?.salt && auth?.challenge) {
          const secret = crypto
            .createHash('sha256')
            .update(obsCfg.password + auth.salt)
            .digest('base64');
          identify.authentication = crypto
            .createHash('sha256')
            .update(secret + auth.challenge)
            .digest('base64');
        }
        ws.send(JSON.stringify({ op: 1, d: identify }));
        return;
      }

      // Op 2: Identified
      if (msg.op === 2) {
        ws.send(
          JSON.stringify({
            op: 6,
            d: { requestType, requestId: reqId, requestData },
          })
        );
        return;
      }

      // Op 7: RequestResponse
      if (msg.op === 7 && msg.d?.requestId === reqId) {
        if (msg.d.requestStatus?.result) {
          finish(null, msg.d.responseData || {});
        } else {
          finish(new Error(msg.d.requestStatus?.comment || `OBS ${requestType} failed`));
        }
      }
    });
  });
}

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      return {
        enabled: parsed.enabled !== false,
        preferredBackend:
          parsed.preferredBackend === 'obs' ||
          parsed.preferredBackend === 'ffmpeg' ||
          parsed.preferredBackend === 'auto'
            ? parsed.preferredBackend
            : 'obs',
      };
    }
  } catch {
    // ignore
  }
  return { enabled: true, preferredBackend: 'obs' };
}

export function getObsTargetMp4Path(outputDir, matchId, sourceExt = '.mp4') {
  const safeName = String(matchId || `sf6-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = sourceExt && sourceExt.startsWith('.') ? sourceExt.toLowerCase() : '.mp4';
  return path.join(outputDir, `${safeName}${ext}`);
}

async function moveFileWithRetry(srcPath, destPath) {
  if (!srcPath || !destPath) return srcPath;
  if (path.resolve(srcPath).toLowerCase() === path.resolve(destPath).toLowerCase()) {
    return destPath;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      if (fs.existsSync(srcPath) && fs.statSync(srcPath).size > 1024) {
        try {
          fs.renameSync(srcPath, destPath);
          return destPath;
        } catch {
          fs.copyFileSync(srcPath, destPath);
          try {
            fs.unlinkSync(srcPath);
          } catch {
            // ignore unlink error if still locked briefly
          }
          return destPath;
        }
      }
    } catch {
      // wait for OBS hybrid_mp4 finalize
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return srcPath;
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

export function deriveSignalTransition(prevMatchId, isRecordingNow, signal) {
  if (!signal || typeof signal !== 'object') return { action: 'none' };
  const sigState = signal.state;
  const sigMatchId = typeof signal.matchId === 'string' && signal.matchId ? signal.matchId : '';

  if (sigState === 'recording' && sigMatchId) {
    if (!isRecordingNow || prevMatchId !== sigMatchId) {
      return { action: 'start', matchId: sigMatchId };
    }
    return { action: 'none' };
  }

  if (sigState === 'idle' && isRecordingNow) {
    return { action: 'stop', matchId: prevMatchId || signal.lastMatchId || '' };
  }

  return { action: 'none' };
}

export function buildFfmpegCaptureArgs(outputPath, useNvenc, useDesktopFallback = false) {
  const inputTarget = useDesktopFallback ? 'desktop' : 'title=Street Fighter 6';
  const common = [
    '-y',
    '-f',
    'gdigrab',
    '-framerate',
    '60',
    '-draw_mouse',
    '0',
    '-i',
    inputTarget,
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
  ];

  const encoder = useNvenc
    ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '23', '-pix_fmt', 'yuv420p']
    : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p'];

  return [...common, ...encoder, '-movflags', '+faststart', outputPath];
}

export function createAutoRecorder({ getSignalPaths, onRecordingComplete }) {
  const outputDir = getAutoRecordOutputDir();
  const settings = loadSettings();
  let ffmpegPath = findFfmpegPath();
  let nvencAvailable = detectNvenc(ffmpegPath);

  let isRecording = false;
  let activeBackend = null; // 'obs' | 'ffmpeg' | null
  let activeMatchId = null;
  let activeOutputPath = null;
  let lastRecordedFile = null;
  let lastError = null;
  let activeProc = null;
  let maxTimer = null;
  let obsAvailable = false;
  let lastObsProbeAt = 0;
  let pollTimer = null;
  let busy = false;
  let lastSignalStamp = '';

  async function refreshObsStatus(force = false, timeoutMs = 450) {
    const obsCfg = readObsWsConfig();
    if (!obsCfg) {
      obsAvailable = false;
      lastObsProbeAt = Date.now();
      return false;
    }
    if (!force && Date.now() - lastObsProbeAt < 4000) {
      return obsAvailable;
    }
    lastObsProbeAt = Date.now();
    try {
      await sendObsRequest(obsCfg, 'GetVersion', {}, timeoutMs);
      obsAvailable = true;
    } catch {
      obsAvailable = false;
    }
    return obsAvailable;
  }

  function ensureOutputDir() {
    try {
      fs.mkdirSync(outputDir, { recursive: true });
    } catch {
      // ignore
    }
  }

  function refreshBinaries() {
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
      ffmpegPath = findFfmpegPath();
      nvencAvailable = detectNvenc(ffmpegPath);
    }
  }

  function readLatestSignal() {
    const paths = getSignalPaths();
    let best = null;
    let bestMtime = 0;
    for (const p of paths) {
      try {
        if (!fs.existsSync(p)) continue;
        const stat = fs.statSync(p);
        if (stat.mtimeMs < bestMtime) continue;
        const rawText = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
        const raw = JSON.parse(rawText);
        best = raw;
        bestMtime = stat.mtimeMs;
      } catch {
        // ignore half-written JSON
      }
    }
    return { signal: best, mtimeMs: bestMtime };
  }

  async function startCapture(matchId, options = {}) {
    if (isRecording) return;
    ensureOutputDir();
    refreshBinaries();
    lastError = null;

    const safeName = matchId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetMp4 = path.join(outputDir, `${safeName}.mp4`);

    // 1. Try OBS WebSocket first when allowed
    if (settings.preferredBackend !== 'ffmpeg') {
      const obsCfg = readObsWsConfig();
      if (obsCfg) {
        try {
          await sendObsRequest(obsCfg, 'StartRecord');
          obsAvailable = true;
          isRecording = true;
          activeBackend = 'obs';
          activeMatchId = matchId;
          activeOutputPath = null;
          scheduleMaxStop();
          return;
        } catch (err) {
          obsAvailable = false;
          if (settings.preferredBackend === 'obs') {
            lastError = `OBS 连接失败：${err.message}`;
            return;
          }
        }
      } else if (settings.preferredBackend === 'obs') {
        obsAvailable = false;
        lastError = 'OBS WebSocket 未开启（请在 OBS → 工具 → WebSocket 服务器设置 中启用）';
        return;
      }
    }

    // 2. Fallback to FFmpeg capture
    if (!ffmpegPath) {
      lastError = '未找到 ffmpeg.exe，请安装 Gyan.FFmpeg.Essentials 或启用 OBS WebSocket';
      return;
    }

    const args = buildFfmpegCaptureArgs(
      targetMp4,
      nvencAvailable,
      Boolean(options.desktopFallback)
    );

    const child = spawn(ffmpegPath, args, {
      stdio: ['pipe', 'ignore', 'pipe'],
      windowsHide: true,
    });

    activeProc = child;
    isRecording = true;
    activeBackend = 'ffmpeg';
    activeMatchId = matchId;
    activeOutputPath = targetMp4;

    let stderrBuf = '';
    child.stderr?.on('data', (chunk) => {
      if (stderrBuf.length < 4000) stderrBuf += String(chunk);
    });

    child.once('exit', (code) => {
      const finishedFile = activeOutputPath;
      const wasActive = activeProc === child;
      if (wasActive) {
        clearMaxStop();
        activeProc = null;
        isRecording = false;
        activeBackend = null;
        activeMatchId = null;
        activeOutputPath = null;
      }
      if (finishedFile && fs.existsSync(finishedFile) && fs.statSync(finishedFile).size > 1024) {
        lastRecordedFile = path.basename(finishedFile);
        lastError = null;
        onRecordingComplete?.(finishedFile);
      } else if (code !== 0 && !options.desktopFallback && /can't find window/i.test(stderrBuf)) {
        // SF6 window title unavailable (e.g. minimized or test mode) -> do not spam desktop in normal mode
        lastError = '未找到 Street Fighter 6 窗口（请确保游戏窗口打开并处于回放中）';
      } else if (code !== 0 && stderrBuf.trim()) {
        lastError = stderrBuf.trim().split(/\r?\n/).slice(-1)[0];
      }
    });

    scheduleMaxStop();
  }

  async function stopCapture() {
    if (!isRecording) return;
    clearMaxStop();

    if (activeBackend === 'obs') {
      const obsCfg = readObsWsConfig();
      const finishedMatchId = activeMatchId;
      isRecording = false;
      activeBackend = null;
      activeMatchId = null;
      if (obsCfg) {
        try {
          const resp = await sendObsRequest(obsCfg, 'StopRecord', {}, 5000);
          let finalPath = resp?.outputPath || null;
          if (finalPath && finishedMatchId) {
            const ext = path.extname(finalPath) || '.mp4';
            const targetPath = getObsTargetMp4Path(outputDir, finishedMatchId, ext);
            finalPath = await moveFileWithRetry(finalPath, targetPath);
          }
          if (finalPath) {
            lastRecordedFile = path.basename(finalPath);
          }
          onRecordingComplete?.(finalPath);
        } catch (err) {
          lastError = `停止 OBS 录制失败：${err.message}`;
        }
      }
      return;
    }

    if (activeBackend === 'ffmpeg' && activeProc) {
      const child = activeProc;
      await new Promise((resolve) => {
        const killTimer = setTimeout(() => {
          try {
            child.kill('SIGTERM');
          } catch {
            // ignore
          }
          resolve();
        }, 4000);
        child.once('exit', () => {
          clearTimeout(killTimer);
          resolve();
        });
        try {
          child.stdin?.write('q\n');
          child.stdin?.end();
        } catch {
          try {
            child.kill('SIGTERM');
          } catch {
            // ignore
          }
          clearTimeout(killTimer);
          resolve();
        }
      });
    }
  }

  function scheduleMaxStop() {
    clearMaxStop();
    maxTimer = setTimeout(() => {
      void stopCapture();
    }, MAX_RECORD_MS);
  }

  function clearMaxStop() {
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
  }

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const { signal, mtimeMs } = readLatestSignal();
      if (!signal) return;

      const stamp = `${mtimeMs}:${signal.state}:${signal.matchId || signal.lastMatchId || ''}`;
      if (stamp === lastSignalStamp) return;
      lastSignalStamp = stamp;

      if (!settings.enabled && !isRecording) return;

      const transition = deriveSignalTransition(activeMatchId, isRecording, signal);
      if (transition.action === 'start' && settings.enabled) {
        // Ignore stale "recording" signals older than 60s on server startup
        if (Date.now() - mtimeMs > 60 * 1000) return;
        await startCapture(transition.matchId, { desktopFallback: Boolean(signal.desktopFallback) });
      } else if (transition.action === 'stop') {
        await stopCapture();
      }
    } finally {
      busy = false;
    }
  }

  function start() {
    if (pollTimer) return;
    ensureOutputDir();
    void refreshObsStatus(true, 1000);
    pollTimer = setInterval(() => {
      void tick();
    }, POLL_INTERVAL_MS);
    const cleanup = () => {
      if (activeProc) {
        try {
          activeProc.stdin?.write('q\n');
          activeProc.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
    };
    process.once('exit', cleanup);
  }

  function stop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    void stopCapture();
  }

  function updateSettings(patch = {}) {
    if (typeof patch.enabled === 'boolean') {
      settings.enabled = patch.enabled;
      if (!settings.enabled && isRecording) {
        void stopCapture();
      }
    }
    if (
      patch.preferredBackend === 'auto' ||
      patch.preferredBackend === 'obs' ||
      patch.preferredBackend === 'ffmpeg'
    ) {
      settings.preferredBackend = patch.preferredBackend;
    }
    saveSettings(settings);
    return getStatus();
  }

  function getStatus() {
    refreshBinaries();
    const obsCfg = readObsWsConfig();
    return {
      enabled: settings.enabled,
      preferredBackend: settings.preferredBackend,
      isRecording,
      activeBackend,
      activeMatchId,
      ffmpegAvailable: Boolean(ffmpegPath),
      nvencAvailable,
      obsWsEnabled: Boolean(obsCfg),
      obsAvailable,
      outputDir,
      lastRecordedFile,
      lastError,
    };
  }

  return { start, stop, tick, getStatus, updateSettings, refreshObsStatus };
}
