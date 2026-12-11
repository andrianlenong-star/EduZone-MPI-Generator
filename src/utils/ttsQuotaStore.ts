import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { GoogleQuotaState } from './ttsVoices.ts';

export interface PersistentQuotaState {
  dayKey: string;
  totalRequests: number;
  geminiApiCalls: number;
  serverCacheHits: number;
  deduplicatedHits: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  recentCallTimestamps: number[];
  googleQuotaState: GoogleQuotaState;
  googleResetHintSeconds: number | null;
  googleLast429At: number | null;
}

export interface QuotaReservationLimits {
  dailyRequestLimit: number;
  dailySpendCapUsd: number;
  rpmLimit: number;
}

export interface QuotaReservationResult {
  allowed: boolean;
  reason?: 'APP_DAILY_LIMIT_REACHED' | 'APP_SPEND_CAP_REACHED' | 'APP_RPM_LIMIT';
  state: PersistentQuotaState;
  persistenceMode: 'file_atomic' | 'tmp_atomic';
}

export function getUtcDayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function createEmptyState(dayKey: string): PersistentQuotaState {
  return {
    dayKey,
    totalRequests: 0,
    geminiApiCalls: 0,
    serverCacheHits: 0,
    deduplicatedHits: 0,
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    recentCallTimestamps: [],
    googleQuotaState: 'unknown',
    googleResetHintSeconds: null,
    googleLast429At: null,
  };
}

let resolvedDefaultPath: { filePath: string; mode: 'file_atomic' | 'tmp_atomic' } | null = null;

async function resolveStoreTarget(
  overridePath?: string,
): Promise<{ filePath: string; mode: 'file_atomic' | 'tmp_atomic' }> {
  if (overridePath) {
    const dir = path.dirname(overridePath);
    await fs.mkdir(dir, { recursive: true });
    return { filePath: overridePath, mode: 'file_atomic' };
  }

  if (process.env.TTS_QUOTA_STORE_PATH) {
    const customPath = process.env.TTS_QUOTA_STORE_PATH;
    await fs.mkdir(path.dirname(customPath), { recursive: true });
    return { filePath: customPath, mode: 'file_atomic' };
  }

  if (resolvedDefaultPath) {
    return resolvedDefaultPath;
  }

  const workspaceDataPath = path.join(process.cwd(), '.data', 'tts-quota-state.json');
  try {
    await fs.mkdir(path.dirname(workspaceDataPath), { recursive: true });
    const probeFile = path.join(path.dirname(workspaceDataPath), `.probe-${process.pid}`);
    await fs.writeFile(probeFile, 'ok', 'utf8');
    await fs.unlink(probeFile);
    resolvedDefaultPath = { filePath: workspaceDataPath, mode: 'file_atomic' };
    return resolvedDefaultPath;
  } catch {
    const tmpPath = path.join(os.tmpdir(), 'eduzone-tts-quota-state.json');
    await fs.mkdir(path.dirname(tmpPath), { recursive: true });
    resolvedDefaultPath = { filePath: tmpPath, mode: 'tmp_atomic' };
    return resolvedDefaultPath;
  }
}

const mutexByPath = new Map<string, Promise<unknown>>();

async function acquireFileLock(lockPath: string): Promise<fs.FileHandle> {
  const maxAttempts = 60;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fs.open(lockPath, 'wx');
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'EEXIST') throw err;
      try {
        const stat = await fs.stat(lockPath);
        if (Date.now() - stat.mtimeMs > 5000) {
          await fs.unlink(lockPath).catch(() => {});
        }
      } catch {
        // Ignore stat/unlink race
      }
      await new Promise((r) => setTimeout(r, 15));
    }
  }
  throw new Error('Timeout acquiring persistent TTS quota store lock.');
}

async function withAtomicStore<T>(
  nowMs: number,
  overridePath: string | undefined,
  mutator: (
    state: PersistentQuotaState,
    persistenceMode: 'file_atomic' | 'tmp_atomic',
  ) => { result: T; changed: boolean },
): Promise<{ result: T; state: PersistentQuotaState; persistenceMode: 'file_atomic' | 'tmp_atomic' }> {
  const target = await resolveStoreTarget(overridePath);
  const previous = mutexByPath.get(target.filePath) || Promise.resolve();

  const task = previous
    .catch(() => {})
    .then(async () => {
      const lockPath = `${target.filePath}.lock`;
      const lockHandle = await acquireFileLock(lockPath);
      try {
        const today = getUtcDayKey(nowMs);
        let state = createEmptyState(today);
        let dayRolledOver = false;

        try {
          const raw = await fs.readFile(target.filePath, 'utf8');
          const parsed = JSON.parse(raw) as Partial<PersistentQuotaState>;
          if (parsed && parsed.dayKey === today) {
            state = {
              dayKey: today,
              totalRequests: Number(parsed.totalRequests) || 0,
              geminiApiCalls: Number(parsed.geminiApiCalls) || 0,
              serverCacheHits: Number(parsed.serverCacheHits) || 0,
              deduplicatedHits: Number(parsed.deduplicatedHits) || 0,
              inputTokens: Number(parsed.inputTokens) || 0,
              outputTokens: Number(parsed.outputTokens) || 0,
              estimatedCostUsd: Number(parsed.estimatedCostUsd) || 0,
              recentCallTimestamps: Array.isArray(parsed.recentCallTimestamps)
                ? parsed.recentCallTimestamps.filter((t) => typeof t === 'number')
                : [],
              googleQuotaState:
                parsed.googleQuotaState === 'available' ||
                parsed.googleQuotaState === 'exhausted'
                  ? parsed.googleQuotaState
                  : 'unknown',
              googleResetHintSeconds:
                typeof parsed.googleResetHintSeconds === 'number'
                  ? parsed.googleResetHintSeconds
                  : null,
              googleLast429At:
                typeof parsed.googleLast429At === 'number'
                  ? parsed.googleLast429At
                  : null,
            };
          } else {
            dayRolledOver = true;
          }
        } catch {
          dayRolledOver = true;
        }

        const oneMinuteAgo = nowMs - 60_000;
        state.recentCallTimestamps = state.recentCallTimestamps.filter(
          (t) => t > oneMinuteAgo,
        );

        const { result, changed } = mutator(state, target.mode);
        if (changed || dayRolledOver) {
          const tmpFile = `${target.filePath}.${process.pid}.${Math.random()
            .toString(36)
            .slice(2, 8)}.tmp`;
          await fs.writeFile(tmpFile, JSON.stringify(state), 'utf8');
          await fs.rename(tmpFile, target.filePath);
        }

        return { result, state, persistenceMode: target.mode };
      } finally {
        await lockHandle.close().catch(() => {});
        await fs.unlink(lockPath).catch(() => {});
      }
    });

  mutexByPath.set(target.filePath, task);
  try {
    return await task;
  } finally {
    if (mutexByPath.get(target.filePath) === task) {
      mutexByPath.delete(target.filePath);
    }
  }
}

export async function readQuotaState(
  nowMs = Date.now(),
  storePath?: string,
): Promise<{ state: PersistentQuotaState; persistenceMode: 'file_atomic' | 'tmp_atomic' }> {
  const { state, persistenceMode } = await withAtomicStore(
    nowMs,
    storePath,
    () => ({ result: true, changed: false }),
  );
  return { state, persistenceMode };
}

export async function recordRequestArrival(
  nowMs = Date.now(),
  storePath?: string,
): Promise<{ state: PersistentQuotaState; persistenceMode: 'file_atomic' | 'tmp_atomic' }> {
  const { state, persistenceMode } = await withAtomicStore(
    nowMs,
    storePath,
    (s) => {
      s.totalRequests += 1;
      return { result: true, changed: true };
    },
  );
  return { state, persistenceMode };
}

export async function recordCacheOrDedupeHit(
  kind: 'cache' | 'dedupe',
  nowMs = Date.now(),
  storePath?: string,
): Promise<{ state: PersistentQuotaState; persistenceMode: 'file_atomic' | 'tmp_atomic' }> {
  const { state, persistenceMode } = await withAtomicStore(
    nowMs,
    storePath,
    (s) => {
      if (kind === 'cache') {
        s.serverCacheHits += 1;
      } else {
        s.deduplicatedHits += 1;
      }
      return { result: true, changed: true };
    },
  );
  return { state, persistenceMode };
}

export async function reserveDailyGeminiSlot(
  nowMs: number,
  limits: QuotaReservationLimits,
  storePath?: string,
): Promise<QuotaReservationResult> {
  const { result, state, persistenceMode } = await withAtomicStore<
    Omit<QuotaReservationResult, 'state' | 'persistenceMode'>
  >(nowMs, storePath, (s) => {
    if (s.geminiApiCalls >= limits.dailyRequestLimit) {
      return {
        result: { allowed: false, reason: 'APP_DAILY_LIMIT_REACHED' },
        changed: false,
      };
    }
    if (s.estimatedCostUsd >= limits.dailySpendCapUsd) {
      return {
        result: { allowed: false, reason: 'APP_SPEND_CAP_REACHED' },
        changed: false,
      };
    }
    if (s.recentCallTimestamps.length >= limits.rpmLimit) {
      return {
        result: { allowed: false, reason: 'APP_RPM_LIMIT' },
        changed: false,
      };
    }
    s.geminiApiCalls += 1;
    s.recentCallTimestamps.push(nowMs);
    return {
      result: { allowed: true },
      changed: true,
    };
  });

  return {
    ...result,
    state,
    persistenceMode,
  };
}

export async function releaseReservedGeminiSlot(
  reservedTs: number,
  nowMs = Date.now(),
  storePath?: string,
): Promise<void> {
  await withAtomicStore(nowMs, storePath, (s) => {
    if (s.geminiApiCalls > 0) {
      s.geminiApiCalls -= 1;
    }
    const idx = s.recentCallTimestamps.indexOf(reservedTs);
    if (idx !== -1) {
      s.recentCallTimestamps.splice(idx, 1);
    }
    return { result: true, changed: true };
  });
}

export async function recordGeminiSuccessUsage(
  inputTokens: number,
  outputTokens: number,
  costUsd: number,
  nowMs = Date.now(),
  storePath?: string,
): Promise<{ state: PersistentQuotaState; persistenceMode: 'file_atomic' | 'tmp_atomic' }> {
  const { state, persistenceMode } = await withAtomicStore(
    nowMs,
    storePath,
    (s) => {
      s.inputTokens += inputTokens;
      s.outputTokens += outputTokens;
      s.estimatedCostUsd = Number((s.estimatedCostUsd + costUsd).toFixed(6));
      s.googleQuotaState = 'available';
      s.googleResetHintSeconds = null;
      s.googleLast429At = null;
      return { result: true, changed: true };
    },
  );
  return { state, persistenceMode };
}

export async function markGoogleQuotaExhausted(
  resetHintSeconds: number | null,
  nowMs = Date.now(),
  storePath?: string,
): Promise<{ state: PersistentQuotaState; persistenceMode: 'file_atomic' | 'tmp_atomic' }> {
  const { state, persistenceMode } = await withAtomicStore(
    nowMs,
    storePath,
    (s) => {
      s.googleQuotaState = 'exhausted';
      s.googleResetHintSeconds = resetHintSeconds;
      s.googleLast429At = nowMs;
      return { result: true, changed: true };
    },
  );
  return { state, persistenceMode };
}

export async function resetQuotaStoreFile(storePath?: string): Promise<void> {
  const target = await resolveStoreTarget(storePath);
  await fs.unlink(target.filePath).catch(() => {});
  await fs.unlink(`${target.filePath}.lock`).catch(() => {});
}
