"use client";

import { useEffect, useRef } from "react";
import { setParam } from "./url-state";

/** Reflète l'élément ouvert d'un niveau de zoom dans l'URL (et le retire à la fermeture). */
export function useUrlSync(key: "d" | "h", activeId: string | null) {
  const wrote = useRef(false);
  useEffect(() => {
    if (activeId) {
      setParam(key, activeId);
      wrote.current = true;
    } else if (wrote.current) {
      // On ne retire que ce qu'on a écrit : un lien profond reste lisible au chargement.
      setParam(key, null);
      wrote.current = false;
    }
  }, [key, activeId]);
  useEffect(
    () => () => {
      if (wrote.current) setParam(key, null);
    },
    [key],
  );
}
