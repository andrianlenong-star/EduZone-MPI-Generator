import type { TTSLanguage, TTSStyleKey, TTSVoiceName } from './ttsVoices.ts';

const DB_NAME = 'eduzone_tts_cache_v3';
const LEGACY_DB_NAME = 'eduzone_tts_cache_v2';
const STORE_NAME = 'audio_clips';
const MAX_LOCAL_CLIPS = 40;
export const CLIENT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

export interface AudioLibraryMetadata {
  text: string;
  voiceName: TTSVoiceName;
  styleKey: TTSStyleKey;
  language: TTSLanguage;
  model: string;
  isPublicContent: boolean;
}

export interface StoredAudioClip {
  key: string;
  audioBlob: Blob;
  mimeType: string;
  sizeBytes: number;
  savedAt: number;
  expiresAt: number;
  metadata?: AudioLibraryMetadata;
}

export function base64ToAudioBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal mengonversi audio Blob ke Data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

let clearedLegacyDb = false;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (!clearedLegacyDb) {
    clearedLegacyDb = true;
    try {
      window.indexedDB.deleteDatabase(LEGACY_DB_NAME);
    } catch {
      // Ignore legacy cleanup failures
    }
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function normalizeRecord(raw: unknown): StoredAudioClip | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const key = typeof r.key === 'string' ? r.key : '';
  const mimeType = typeof r.mimeType === 'string' ? r.mimeType : 'audio/wav';
  let blob: Blob | null = null;
  if (r.audioBlob instanceof Blob) {
    blob = r.audioBlob;
  } else if (typeof r.audioBase64 === 'string' && r.audioBase64) {
    blob = base64ToAudioBlob(r.audioBase64, mimeType);
  }
  if (!key || !blob || blob.size === 0) return null;
  return {
    key,
    audioBlob: blob,
    mimeType: blob.type || mimeType,
    sizeBytes: blob.size,
    savedAt: typeof r.savedAt === 'number' ? r.savedAt : Date.now(),
    expiresAt:
      typeof r.expiresAt === 'number' ? r.expiresAt : Date.now() + CLIENT_CACHE_TTL_MS,
    metadata: r.metadata as AudioLibraryMetadata | undefined,
  };
}

export async function getPersistentAudioClip(
  key: string,
  now = Date.now(),
): Promise<StoredAudioClip | null> {
  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const normalized = normalizeRecord(req.result);
        if (!normalized) {
          resolve(null);
          return;
        }
        if (normalized.expiresAt <= now) {
          store.delete(key);
          resolve(null);
          return;
        }
        resolve(normalized);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePersistentAudioClip(
  key: string,
  audioInput: Blob | string,
  mimeType = 'audio/wav',
  metadata?: AudioLibraryMetadata,
  ttlMs = CLIENT_CACHE_TTL_MS,
): Promise<StoredAudioClip | null> {
  const audioBlob =
    audioInput instanceof Blob
      ? audioInput
      : base64ToAudioBlob(audioInput, mimeType);

  const now = Date.now();
  const record: StoredAudioClip = {
    key,
    audioBlob,
    mimeType: audioBlob.type || mimeType,
    sizeBytes: audioBlob.size,
    savedAt: now,
    expiresAt: now + ttlMs,
    metadata,
  };

  const db = await openCacheDb();
  if (!db) return record;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);

      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const items = ((allReq.result as unknown[]) || [])
          .map(normalizeRecord)
          .filter((item): item is StoredAudioClip => item !== null);
        for (const item of items) {
          if (item.expiresAt <= now) {
            store.delete(item.key);
          }
        }
        const validItems = items.filter((item) => item.expiresAt > now);
        if (validItems.length > MAX_LOCAL_CLIPS) {
          validItems.sort((a, b) => a.savedAt - b.savedAt);
          const toDelete = validItems.slice(0, validItems.length - MAX_LOCAL_CLIPS);
          for (const old of toDelete) {
            store.delete(old.key);
          }
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  return record;
}

export async function listPersistentAudioClips(
  now = Date.now(),
): Promise<StoredAudioClip[]> {
  const db = await openCacheDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = ((req.result as unknown[]) || [])
          .map(normalizeRecord)
          .filter((item): item is StoredAudioClip => item !== null);
        const valid: StoredAudioClip[] = [];
        for (const item of items) {
          if (item.expiresAt <= now) {
            store.delete(item.key);
          } else {
            valid.push(item);
          }
        }
        valid.sort((a, b) => b.savedAt - a.savedAt);
        resolve(valid);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function cleanupExpiredAudioClips(
  now = Date.now(),
): Promise<number> {
  const db = await openCacheDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      let removed = 0;
      req.onsuccess = () => {
        const items = ((req.result as unknown[]) || [])
          .map(normalizeRecord)
          .filter((item): item is StoredAudioClip => item !== null);
        for (const item of items) {
          if (item.expiresAt <= now) {
            store.delete(item.key);
            removed += 1;
          }
        }
      };
      tx.oncomplete = () => resolve(removed);
      tx.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function deletePersistentAudioClip(key: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
