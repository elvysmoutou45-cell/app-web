import type { Lesson, OfflineLessonPack } from '../types/mayelio';
import { getLocalMediaDataUrl } from './clientBackend';

const DB_NAME = 'mayelio-offline-v1';
const DB_VERSION = 1;
const STORE_LESSONS = 'lessons';
const STORE_SYNC = 'sync_queue';
const STORE_META = 'entitlement_meta';

export interface SyncQueueItem {
  id: string;
  lessonId: string;
  completedSteps: string[];
  quizPercent: number | null;
  weakTopics: string[];
  queuedAt: string;
}

export interface OfflineEntitlementMeta {
  phone: string;
  premiumStatus: 'none' | 'active' | 'expired';
  premiumExpiresAt: string | null;
  updatedAt: string;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LESSONS)) {
        db.createObjectStore(STORE_LESSONS, { keyPath: 'lesson.id' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC)) {
        db.createObjectStore(STORE_SYNC, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'));
  });
}

export async function saveOfflineEntitlement(meta: OfflineEntitlementMeta): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'current', ...meta });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors on restricted browsers
  }
}

export async function getOfflineEntitlement(): Promise<OfflineEntitlementMeta | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineEntitlementMeta | null>((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('current');
      req.onsuccess = () => resolve((req.result as OfflineEntitlementMeta) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function fetchUrlAsDataUrl(url: string): Promise<{ dataUrl: string; sizeBytes: number } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    // Guard memory on modest Android devices (max 25 MB cached per asset)
    if (blob.size > 25 * 1024 * 1024) return null;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    return { dataUrl, sizeBytes: blob.size };
  } catch {
    return null;
  }
}

export async function saveLessonOffline(
  lesson: Lesson,
  mode: 'light' | 'full',
  entitlementPhone: string,
  expiresAt: string | null
): Promise<OfflineLessonPack> {
  const mediaDataUrls: Record<string, string> = {};
  let cachedBytes = new TextEncoder().encode(JSON.stringify(lesson)).length;

  const assetsToCache = [lesson.mindMapAsset, lesson.infographicAsset];
  if (mode === 'full' && lesson.videoAsset) {
    assetsToCache.push(lesson.videoAsset);
  }

  for (const asset of assetsToCache) {
    if (!asset?.url) continue;
    if (asset.url.startsWith('local-idb:')) {
      const id = asset.url.slice('local-idb:'.length);
      const dataUrl = await getLocalMediaDataUrl(id);
      if (dataUrl) {
        mediaDataUrls[asset.id] = dataUrl;
        cachedBytes += asset.sizeBytes || Math.round(dataUrl.length * 0.75);
      }
    } else if (asset.url.startsWith('http://') || asset.url.startsWith('https://')) {
      const fetched = await fetchUrlAsDataUrl(asset.url);
      if (fetched) {
        mediaDataUrls[asset.id] = fetched.dataUrl;
        cachedBytes += fetched.sizeBytes;
      }
    }
  }

  const pack: OfflineLessonPack = {
    lesson,
    mode,
    downloadedAt: new Date().toISOString(),
    sizeBytes: cachedBytes,
    expiresAt: lesson.isFree ? null : expiresAt,
    isFree: lesson.isFree,
    entitlementPhone,
    mediaDataUrls,
  };

  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LESSONS, 'readwrite');
    tx.objectStore(STORE_LESSONS).put(pack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return pack;
}

export async function listOfflineLessons(): Promise<OfflineLessonPack[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineLessonPack[]>((resolve) => {
      const tx = db.transaction(STORE_LESSONS, 'readonly');
      const req = tx.objectStore(STORE_LESSONS).getAll();
      req.onsuccess = () => resolve((req.result as OfflineLessonPack[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function getOfflineLesson(lessonId: string): Promise<{ pack: OfflineLessonPack | null; expired: boolean }> {
  try {
    const db = await openOfflineDb();
    const pack = await new Promise<OfflineLessonPack | null>((resolve) => {
      const tx = db.transaction(STORE_LESSONS, 'readonly');
      const req = tx.objectStore(STORE_LESSONS).get(lessonId);
      req.onsuccess = () => resolve((req.result as OfflineLessonPack) || null);
      req.onerror = () => resolve(null);
    });
    if (!pack) return { pack: null, expired: false };
    // Enforce offline Premium expiration even without internet
    if (!pack.isFree && pack.expiresAt) {
      if (new Date(pack.expiresAt).getTime() <= Date.now()) {
        await removeOfflineLesson(lessonId);
        return { pack: null, expired: true };
      }
    }
    return { pack, expired: false };
  } catch {
    return { pack: null, expired: false };
  }
}

export async function removeOfflineLesson(lessonId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LESSONS, 'readwrite');
      tx.objectStore(STORE_LESSONS).delete(lessonId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore errors
  }
}

export async function pruneExpiredOfflinePacks(): Promise<number> {
  const packs = await listOfflineLessons();
  let removedCount = 0;
  for (const pack of packs) {
    if (!pack.isFree && pack.expiresAt && new Date(pack.expiresAt).getTime() <= Date.now()) {
      await removeOfflineLesson(pack.lesson.id);
      removedCount += 1;
    }
  }
  return removedCount;
}

export async function queueSyncItem(item: Omit<SyncQueueItem, 'id' | 'queuedAt'>): Promise<void> {
  try {
    const db = await openOfflineDb();
    const record: SyncQueueItem = {
      id: `${item.lessonId}-${Date.now()}`,
      ...item,
      queuedAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SYNC, 'readwrite');
      tx.objectStore(STORE_SYNC).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore errors
  }
}

export async function getPendingSyncItems(): Promise<SyncQueueItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<SyncQueueItem[]>((resolve) => {
      const tx = db.transaction(STORE_SYNC, 'readonly');
      const req = tx.objectStore(STORE_SYNC).getAll();
      req.onsuccess = () => resolve((req.result as SyncQueueItem[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function clearPendingSyncItems(): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SYNC, 'readwrite');
      tx.objectStore(STORE_SYNC).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore errors
  }
}
