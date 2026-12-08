"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useMe } from "@/features/auth/hooks/useAuth";

const CHANGE = "mochi:card-wish-change";
const temporaryWishes = new Map<string, string | null>();

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

export function useCardWish() {
  const { data: me } = useMe();
  const key = me ? `mochi:card-wish:${me.id}` : null;
  const getWish = useCallback(() => {
    if (!key) return null;
    if (temporaryWishes.has(key)) return temporaryWishes.get(key) ?? null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);
  const wishId = useSyncExternalStore(subscribe, getWish, () => null);

  function setWish(cardId: string | null) {
    if (!key) return;
    try {
      if (cardId === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, cardId);
      temporaryWishes.delete(key);
    } catch {
      temporaryWishes.set(key, cardId);
    }
    window.dispatchEvent(new Event(CHANGE));
  }

  return { wishId, setWish, canWish: key !== null };
}
