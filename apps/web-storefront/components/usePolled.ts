"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAutoRefresh } from "@/components/useAutoRefresh";

/**
 * patch-missing-thread-files: loads `load()` once, then again every `intervalMs` while the page is open and visible (quietly: a failed
 * refresh keeps what is shown). `loading` is true only until the first answer; `error` is the first load's error; `reload()` loads now.
 */
export function usePolled<T>(load: () => Promise<T>, intervalMs: number, enabled = true): { data: T | null; error: Error | null; loading: boolean; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(load);
  latest.current = load;
  const reload = useCallback(async () => {
    try { setData(await latest.current()); setError(null); }
    catch (err) { setError(err instanceof Error ? err : new Error(String(err))); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (enabled) void reload(); }, [enabled, load, reload]);
  useAutoRefresh(async () => { setData(await latest.current()); }, { intervalMs, enabled });
  return { data, error, loading, reload };
}
