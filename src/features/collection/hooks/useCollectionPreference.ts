"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useMe } from "@/features/auth/hooks/useAuth";

const CHANGE = "mochi:collection-preference-change";
const temporary = new Map<string, string | null>();

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

export function useCollectionPreference(name: "card-wish" | "table" | "housing-layout") {
  const { data: me } = useMe();
  const key = me ? `mochi:${name}:${me.id}` : null;
  const getValue = useCallback(() => {
    if (!key) return null;
    if (temporary.has(key)) return temporary.get(key) ?? null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);
  const value = useSyncExternalStore(subscribe, getValue, () => null);

  function save(next: string | null) {
    if (!key) return;
    try {
      if (next === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, next);
      temporary.delete(key);
    } catch {
      temporary.set(key, next);
    }
    window.dispatchEvent(new Event(CHANGE));
  }

  return { value, save, ready: key !== null };
}
