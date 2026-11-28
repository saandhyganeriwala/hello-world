import { useCallback, useEffect, useRef, useState } from "react";

const KEY = (toolId: string) => `fdl:v1:${toolId}`;

function safeGet(k: string): string | null { try { return typeof localStorage !== "undefined" ? localStorage.getItem(k) : null; } catch { return null; } }
function safeSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } }
function safeDel(k: string) { try { localStorage.removeItem(k); } catch { /* storage blocked */ } }

/** In-memory tool state. Local save is strictly opt-in, per tool, and clearable. */
export function useToolState<T extends object>(toolId: string, demo: T, blank: T, initial?: Partial<T>) {
  const [state, setState] = useState<T>(() => ({ ...demo, ...(initial ?? {}) }));
  const [isDemo, setIsDemo] = useState(!initial);
  const [saving, setSaving] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    const raw = safeGet(KEY(toolId));
    if (raw) {
      try { const parsed = JSON.parse(raw); if (parsed && parsed.state) { setState({ ...blank, ...parsed.state }); setIsDemo(false); setSaving(true); } } catch { /* ignore corrupt */ }
    }
  }, [toolId]); // eslint-disable-line

  useEffect(() => { if (saving) safeSet(KEY(toolId), JSON.stringify({ savedAt: new Date().toISOString(), state })); }, [state, saving, toolId]);

  const set = useCallback((patch: Partial<T>) => { setState((s) => ({ ...s, ...patch })); setIsDemo(false); }, []);
  const replace = useCallback((next: T) => { setState(next); setIsDemo(false); }, []);
  const reset = useCallback(() => { setState(blank); setIsDemo(false); }, [blank]);
  const loadDemo = useCallback(() => { setState(demo); setIsDemo(true); }, [demo]);
  const enableSave = useCallback((on: boolean) => { setSaving(on); if (!on) safeDel(KEY(toolId)); }, [toolId]);
  return { state, set, replace, reset, loadDemo, isDemo, saving, enableSave };
}

/** Opt-in, in-memory hand-off between tools (e.g. Buy/Rent → Down payment). Never persisted. */
const handoff = new Map<string, unknown>();
export const setHandoff = (toolId: string, data: unknown) => handoff.set(toolId, data);
export const takeHandoff = <T,>(toolId: string): T | undefined => { const v = handoff.get(toolId) as T | undefined; handoff.delete(toolId); return v; };
export const peekHandoff = (toolId: string) => handoff.has(toolId);
