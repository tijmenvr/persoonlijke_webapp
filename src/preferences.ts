import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useStore } from "./store";
// Alleen schermkeuzes; de persoonlijke gegevens zelf staan in de accountcache.
export function usePreference<T>(
  name: string,
  initial: T,
): [T, Dispatch<SetStateAction<T>>] {
  const { userId } = useStore();
  const key = `progressie:view:${userId}:${name}`;
  const [value, setValue] = useState<T>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "null") ?? initial;
    } catch {
      return initial;
    }
  });
  const update: Dispatch<SetStateAction<T>> = (next) =>
    setValue((previous) => {
      const resolved =
        typeof next === "function" ? (next as (p: T) => T)(previous) : next;
      sessionStorage.setItem(key, JSON.stringify(resolved));
      return resolved;
    });
  return [value, update];
}
