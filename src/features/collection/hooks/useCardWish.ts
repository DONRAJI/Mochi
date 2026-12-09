"use client";

import { useCollectionPreference } from "./useCollectionPreference";

export function useCardWish() {
  const { value, save, ready } = useCollectionPreference("card-wish");
  return { wishId: value, setWish: save, canWish: ready };
}
