"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type SyncStatus =
  | "idle"            // no draft stored
  | "saved_locally"   // draft saved to localStorage
  | "syncing"         // currently uploading
  | "synced"          // successfully synced to server
  | "offline"         // browser is offline, saved locally
  | "error";          // sync failed, will retry

export interface PendingSubmission<T> {
  id: string;
  payload: T;
  queuedAt: number;
}

export interface UseOfflineDraftOptions<T> {
  /** Unique storage key — e.g. "case-draft-new" or "case-draft-{id}" */
  storageKey: string;
  /** Offline queue key — forms that submit elsewhere (visit links) keep their own */
  queueKey?: string;
  /** Debounce delay in ms for auto-save (default 800) */
  debounceMs?: number;
  /** Called when a queued submission should be sent to the server */
  onSync?: (payload: T) => Promise<void>;
}

export interface UseOfflineDraftReturn<T> {
  /** Load a previously stored draft (call once on mount) */
  loadDraft: () => T | null;
  /** Save draft to localStorage (debounced) */
  saveDraft: (data: T) => void;
  /** Save draft immediately without debounce */
  saveDraftNow: (data: T) => void;
  /** Clear stored draft from localStorage */
  clearDraft: () => void;
  /** Queue a submission for offline sync */
  queueSubmission: (payload: T) => void;
  /** Current sync status */
  syncStatus: SyncStatus;
  /** Whether browser is currently online */
  isOnline: boolean;
  /** Timestamp of last local save */
  lastSavedAt: number | null;
  /** Number of pending offline submissions */
  pendingCount: number;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const QUEUE_KEY = "ethos-offline-queue";
const DRAFT_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function readJSON<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota exceeded — silently ignore
  }
}

function readQueue<T>(key: string): PendingSubmission<T>[] {
  return readJSON<PendingSubmission<T>[]>(key) ?? [];
}

function writeQueue<T>(key: string, queue: PendingSubmission<T>[]) {
  writeJSON(key, queue);
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useOfflineDraft<T>(
  options: UseOfflineDraftOptions<T>,
): UseOfflineDraftReturn<T> {
  const { storageKey, queueKey = QUEUE_KEY, debounceMs = 800, onSync } = options;

  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncingRef = useRef(false);

  // Track online/offline
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Update pending count on mount
  useEffect(() => {
    setPendingCount(readQueue(queueKey).length);
  }, [queueKey]);

  // Flush the queue when back online — and on the next visit too (pendingCount
  // is only known after mount, so it must be a dependency).
  useEffect(() => {
    if (isOnline && pendingCount > 0) {
      void flushQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, pendingCount]);

  // ---- Draft persistence ----

  const loadDraft = useCallback((): T | null => {
    const data = readJSON<{ data: T; savedAt: number }>(storageKey);
    // ponytail: fixed 3-day expiry so an abandoned draft can't resurface with
    // stale family data; make it an option if a caller needs another window.
    if (data && Date.now() - data.savedAt < DRAFT_MAX_AGE_MS) {
      setLastSavedAt(data.savedAt);
      setSyncStatus("saved_locally");
      return data.data;
    }
    return null;
  }, [storageKey]);

  const saveDraftNow = useCallback(
    (data: T) => {
      const now = Date.now();
      writeJSON(storageKey, { data, savedAt: now });
      setLastSavedAt(now);
      setSyncStatus(isOnline ? "saved_locally" : "offline");
    },
    [storageKey, isOnline],
  );

  const saveDraft = useCallback(
    (data: T) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => saveDraftNow(data), debounceMs);
    },
    [saveDraftNow, debounceMs],
  );

  const clearDraft = useCallback(() => {
    // a pending debounced save must not rewrite the draft we are clearing
    if (timerRef.current) clearTimeout(timerRef.current);
    localStorage.removeItem(storageKey);
    setLastSavedAt(null);
    setSyncStatus("idle");
  }, [storageKey]);

  // ---- Offline queue ----

  const queueSubmission = useCallback(
    (payload: T) => {
      if (isOnline && onSync) {
        // Try to send immediately
        setSyncStatus("syncing");
        onSync(payload)
          .then(() => {
            setSyncStatus("synced");
            clearDraft();
          })
          .catch(() => {
            // Failed — add to queue
            const queue = readQueue<T>(queueKey);
            queue.push({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              payload,
              queuedAt: Date.now(),
            });
            writeQueue(queueKey, queue);
            setPendingCount(queue.length);
            setSyncStatus("error");
          });
      } else {
        // Offline — add to queue
        const queue = readQueue<T>(queueKey);
        queue.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          payload,
          queuedAt: Date.now(),
        });
        writeQueue(queueKey, queue);
        setPendingCount(queue.length);
        setSyncStatus("offline");
      }
    },
    [isOnline, onSync, clearDraft, queueKey],
  );

  const flushQueue = useCallback(async () => {
    if (!onSync || syncingRef.current) return;
    syncingRef.current = true;

    let failed = false;
    for (const entry of readQueue<T>(queueKey)) {
      try {
        setSyncStatus("syncing");
        await onSync(entry.payload);
        // Remove only what was sent: a case queued meanwhile must survive the flush.
        writeQueue(
          queueKey,
          readQueue<T>(queueKey).filter((item) => item.id !== entry.id),
        );
      } catch {
        failed = true;
      }
    }

    setPendingCount(readQueue(queueKey).length);
    setSyncStatus(failed ? "error" : "synced");
    syncingRef.current = false;
  }, [onSync, queueKey]);

  // Cleanup timer
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return {
    loadDraft,
    saveDraft,
    saveDraftNow,
    clearDraft,
    queueSubmission,
    syncStatus,
    isOnline,
    lastSavedAt,
    pendingCount,
  };
}
