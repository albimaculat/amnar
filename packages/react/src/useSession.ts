import { parseSession, reduce, type Session } from '@amnar/core';
import { useEffect, useReducer } from 'react';

/** Synchronous key-value storage: localStorage on desktop, expo-sqlite kv-store on mobile. */
export type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const SESSION_KEY = 'amnar.session.v1';

/** Session state with the core reducer, restored from and saved to `store`. */
export function useSession(store: KeyValueStore) {
  const [session, dispatch] = useReducer(reduce, store, load);
  useEffect(() => {
    try {
      store.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Storage full or unavailable: the session just won't survive a restart.
    }
  }, [session, store]);
  return [session, dispatch] as const;
}

/** Stored JSON is external data: parseSession validates it and falls back to a fresh session. */
function load(store: KeyValueStore): Session {
  try {
    return parseSession(JSON.parse(store.getItem(SESSION_KEY) ?? 'null'));
  } catch {
    return parseSession(null);
  }
}
