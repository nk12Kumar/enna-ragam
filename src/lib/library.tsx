import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import type { Identification } from './types';

interface LibraryCtx {
  favourites: { kind: string; refId: string }[];
  isFavourite: (kind: string, refId: string) => boolean;
  toggleFavourite: (kind: string, refId: string) => Promise<void>;
  history: Identification[];
  refresh: () => Promise<void>;
  addToHistory: (entry: Partial<Identification>) => Promise<void>;
  clearHistory: () => Promise<void>;
}

const Ctx = createContext<LibraryCtx>({
  favourites: [],
  isFavourite: () => false,
  toggleFavourite: async () => {},
  history: [],
  refresh: async () => {},
  addToHistory: async () => {},
  clearHistory: async () => {},
});

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [favourites, setFavourites] = useState<{ kind: string; refId: string }[]>([]);
  const [history, setHistory] = useState<Identification[]>([]);

  const refresh = useCallback(async () => {
    try {
      const [fav, hist] = await Promise.all([api.favourites(), api.history()]);
      setFavourites(fav.items ?? []);
      setHistory(hist.items ?? []);
    } catch {
      /* offline: keep what we have */
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const isFavourite = useCallback(
    (kind: string, refId: string) => favourites.some((f) => f.kind === kind && f.refId === refId),
    [favourites],
  );

  const toggleFavourite = useCallback(async (kind: string, refId: string) => {
    const exists = favourites.some((f) => f.kind === kind && f.refId === refId);
    setFavourites((prev) => (exists ? prev.filter((f) => !(f.kind === kind && f.refId === refId)) : [{ kind, refId }, ...prev]));
    try {
      if (exists) await api.removeFavourite(kind, refId);
      else await api.addFavourite(kind, refId);
    } catch {
      /* keep optimistic state; the next refresh will settle it */
    }
  }, [favourites]);

  const addToHistory = useCallback(async (entry: Partial<Identification>) => {
    await api.saveIdentification(entry);
    setHistory((prev) => [{ id: Date.now(), createdAt: new Date().toISOString(), title: '', artist: '', album: '', songId: null, ragaId: null, ragaName: null, talaId: null, confidence: null, method: '', provider: '', ...entry } as Identification, ...prev].slice(0, 60));
  }, []);

  const clearHistory = useCallback(async () => {
    await api.clearHistory();
    setHistory([]);
  }, []);

  const value = useMemo(
    () => ({ favourites, isFavourite, toggleFavourite, history, refresh, addToHistory, clearHistory }),
    [favourites, isFavourite, toggleFavourite, history, refresh, addToHistory, clearHistory],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLibrary = () => useContext(Ctx);
