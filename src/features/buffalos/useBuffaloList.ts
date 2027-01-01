import { useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildBuffaloQueryString, getBuffalos } from "@/api/jaothui";
import type { MobileBuffaloList, MobileBuffaloQuery } from "@/types/mobile-api";

const REQUEST_TIMEOUT_MS = 20_000;
const REUSE_MS = 30_000;
const MAX_PAGES = 3;
type Page = { scope: string; data: MobileBuffaloList; savedAt: number };
type Result = {
  status: "loading" | "success" | "error";
  data: MobileBuffaloList | null;
};

// Keep the last complete page together with its counts while a new public search runs.
export function useBuffaloList(query: MobileBuffaloQuery, waitingForTyping: boolean) {
  const [result, setResult] = useState<Result>({ status: "loading", data: null });
  const focused = useIsFocused();
  const lastSuccess = useRef<{ query: MobileBuffaloQuery; attempt: number } | null>(null);
  // Keep only this mounted screen's recent public pages, never credentials or disk state.
  const recent = useRef(new Map<string, Page>());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!focused) return;
    if (!waitingForTyping && lastSuccess.current?.query === query && lastSuccess.current.attempt === attempt) {
      setResult(previous => previous.status === "success" ? previous : { ...previous, status: "success" });
      return;
    }
    setResult(previous => previous.status === "loading" ? previous : { ...previous, status: "loading" });
    if (waitingForTyping) return;
    const key = buildBuffaloQueryString(query);
    const pages = recent.current;
    const now = Date.now();
    for (const [id, page] of pages) {
      if (now < page.savedAt || now - page.savedAt >= REUSE_MS) pages.delete(id);
    }
    const cached = pages.get(key);
    if (cached) {
      pages.delete(key);
      pages.set(key, cached);
      lastSuccess.current = { query, attempt };
      setResult({ status: "success", data: cached.data });
      return;
    }
    const controller = new AbortController();
    const deadline = setTimeout(() => {
      controller.abort();
      setResult(previous => ({ ...previous, status: "error" }));
    }, REQUEST_TIMEOUT_MS);

    getBuffalos(query, controller.signal).then(data => {
      if (!controller.signal.aborted) {
        const scope = buildBuffaloQueryString({ ...query, page: 1 });
        // A changed count can shift other pages of this search.
        for (const [id, page] of pages) {
          if (page.scope === scope && page.data.pagination.totalCount !== data.pagination.totalCount) {
            pages.delete(id);
          }
        }
        if (data.items.length > 0) {
          pages.set(key, { scope, data, savedAt: Date.now() });
          if (pages.size > MAX_PAGES) {
            const oldest = pages.keys().next();
            if (!oldest.done) pages.delete(oldest.value);
          }
        }
        lastSuccess.current = { query, attempt };
        setResult({ status: "success", data });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setResult(previous => ({ ...previous, status: "error" }));
    }).finally(() => clearTimeout(deadline));

    return () => {
      clearTimeout(deadline);
      controller.abort();
    };
  }, [query, waitingForTyping, attempt, focused]);

  const reload = () => {
    recent.current.delete(buildBuffaloQueryString(query));
    setAttempt(previous => previous + 1);
  };
  const invalidatePages = useCallback(() => recent.current.clear(), []);
  return { ...result, reload, invalidatePages };
}
