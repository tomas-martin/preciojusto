const CACHE_PREFIX = 'pj_cache_v1_';
const PENDING_QUEUE_KEY = 'pj_pending_sync_v1';

export interface PendingSyncAction {
  id: string;
  type: 'SUBMIT_PRICE' | 'CONFIRM_PRICE' | 'REPORT_PRICE';
  payload: Record<string, unknown>;
  createdAt: string;
}

export function saveToOfflineCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ updatedAt: new Date().toISOString(), data })
    );
  } catch {
    // Ignorar si localStorage está lleno o bloqueado
  }
}

export function loadFromOfflineCache<T>(key: string): { data: T; updatedAt: string } | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as { data: T; updatedAt: string };
  } catch {
    return null;
  }
}

export function getPendingSyncQueue(): PendingSyncAction[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PendingSyncAction[];
  } catch {
    return [];
  }
}

export function enqueuePendingSync(action: Omit<PendingSyncAction, 'id' | 'createdAt'>): void {
  const queue = getPendingSyncQueue();
  queue.push({
    ...action,
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    createdAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPendingSyncQueue(): void {
  try {
    localStorage.removeItem(PENDING_QUEUE_KEY);
  } catch {
    // Ignore
  }
}
