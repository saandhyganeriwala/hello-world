import React, { useEffect, useId, useState } from "react";
import { formatINR, formatINRWords, parseINR, LAKH, CRORE } from "@fdl/finance-engine";

interface BaseProps {
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  unit?: string;
  id?: string;
}

function Shell({ id, label, unit, hint, error, children }: BaseProps & { id: string; children: React.ReactNode }) {
  return (
    <div className="fdl-field">
      <label className="fdl-field__label" htmlFor={id}>
        <span>{label}</span>
        {unit ? <span className="fdl-field__unit">{unit}</span> : null}
      </label>
      {children}
      {error ? <p className="fdl-field__error" id={`${id}-err`} role="alert">{error}</p> : hint ? <p className="fdl-field__hint" id={`${id}-hint`}>{hint}</p> : null}
    </div>
  );
}

function compactHint(v: number | null): string | null {
  if (v == null) return null;
  const a = Math.abs(v);
  if (a >= CRORE) return `${formatINR(v)} · ${+(v / CRORE).toFixed(2)} crore`;
  if (a >= LAKH) return `${formatINR(v)} · ${+(v / LAKH).toFixed(2)} lakh`;
  return null;
}

/** Rupee input: accepts 12,50,000 · 12.5L · 1.2cr · 50k. Empty means "unknown" (null), distinct from 0. */
export function MoneyField(props: BaseProps & { value: number | null; onChange: (v: number | null) => void; allowNegative?: boolean; placeholder?: string; slider?: { min: number; max: number; step: number } }) {
  const auto = useId();
  const id = props.id ?? auto;
  const [text, setText] = useState(props.value == null ? "" : formatINR(props.value).replace("₹", ""));
  const [focus, setFocus] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    if (!focus) setText(props.value == null ? "" : formatINR(props.value).replace("₹", "").replace("−", "-"));
  }, [props.value, focus]);
  const commit = (s: string) => {
    const v = parseINR(s);
    if (s.trim() !== "" && v == null) { setBad("Enter an amount like 12,50,000 or 12.5L or 1.2cr"); return; }
    if (v != null && v < 0 && !props.allowNegative) { setBad("Amount cannot be negative"); return; }
    setBad(null);
    props.onChange(v);
  };
  const err = props.error ?? bad;
  const hint = (focus ? null : compactHint(props.value)) ?? props.hint;
  return (
    <Shell {...props} id={id} error={err} hint={hint}>
      <div className="fdl-field__control">
        <span className="fdl-field__prefix" aria-hidden="true">₹</span>
        <input
          id={id} className="fdl-input fdl-input--prefixed" inputMode="decimal" autoComplete="off" spellCheck={false}
          value={text} placeholder={props.placeholder ?? "e.g. 12.5L"}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${id}-err` : hint ? `${id}-hint` : undefined}
          onFocus={() => setFocus(true)}
          onChange={(e) => { setText(e.target.value); const v = parseINR(e.target.value); if (v != null && (v >= 0 || props.allowNegative)) { setBad(null); props.onChange(v); } else if (e.target.value.trim() === "") props.onChange(null); }}
          onBlur={(e) => { setFocus(false); commit(e.target.value); }}
        />
      </div>
      {props.slider && props.value != null ? (
        <input type="range" className="fdl-range" aria-label={`${props.label} slider`} aria-valuetext={formatINRWords(props.value)}
          min={props.slider.min} max={props.slider.max} step={props.slider.step} value={Math.min(props.slider.max, Math.max(props.slider.min, props.value))}
          onChange={(e) => props.onChange(Number(e.target.value))} />
      ) : null}
    </Shell>
  );
}

/** Generic number input with optional unit suffix. `scale` converts display→stored (e.g. 100 for percent). */
export function NumberField(props: BaseProps & { value: number | null; onChange: (v: number | null) => void; suffix?: string; scale?: number; min?: number; max?: number; step?: number; decimals?: number; slider?: boolean; placeholder?: string }) {
  const auto = useId();
  const id = props.id ?? auto;
  const scale = props.scale ?? 1;
  const toText = (v: number | null) => (v == null ? "" : String(+(v * scale).toFixed(props.decimals ?? 4)));
  const [text, setText] = useState(toText(props.value));
  const [focus, setFocus] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => { if (!focus) setText(toText(props.value)); }, [props.value, focus]); // eslint-disable-line
  const parse = (s: string): number | null | undefined => {
    const t = s.trim().replace(/,/g, "").replace(/%$/, "");
    if (t === "") return null;
    const n = Number(t);
    return Number.isFinite(n) ? n / scale : undefined;
  };
  const rangeMsg = () => {
    const lo = props.min !== undefined ? +(props.min * scale).toFixed(4) : null;
    const hi = props.max !== undefined ? +(props.max * scale).toFixed(4) : null;
    return `Enter a value${lo != null ? ` from ${lo}` : ""}${hi != null ? ` to ${hi}` : ""}${props.suffix ? ` ${props.suffix}` : ""}`;
  };
  const err = props.error ?? bad;
  return (
    <Shell {...props} id={id} error={err}>
      <div className="fdl-field__control">
        <input id={id} className={`fdl-input${props.suffix ? " fdl-input--suffixed" : ""}`} inputMode="decimal" autoComplete="off"
          value={text} placeholder={props.placeholder}
          aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-err` : props.hint ? `${id}-hint` : undefined}
          onFocus={() => setFocus(true)}
          onChange={(e) => {
            setText(e.target.value);
            const v = parse(e.target.value);
            if (v === undefined) return;
            if (v !== null && ((props.min !== undefined && v < props.min) || (props.max !== undefined && v > props.max))) { setBad(rangeMsg()); return; }
            setBad(null); props.onChange(v);
          }}
          onBlur={(e) => { setFocus(false); const v = parse(e.target.value); if (v === undefined) setBad("Enter a number"); }}
        />
        {props.suffix ? <span className="fdl-field__suffix" aria-hidden="true">{props.suffix}</span> : null}
      </div>
      {props.slider && props.value != null && props.min !== undefined && props.max !== undefined ? (
        <input type="range" className="fdl-range" aria-label={`${props.label} slider`} min={props.min * scale} max={props.max * scale} step={props.step ?? 1}
          value={props.value * scale} onChange={(e) => props.onChange(Number(e.target.value) / scale)} />
      ) : null}
    </Shell>
  );
}

export const PercentField = (p: Omit<React.ComponentProps<typeof NumberField>, "scale" | "suffix">) => <NumberField {...p} scale={100} suffix="%" decimals={2} />;

export function SelectField<T extends string>(props: BaseProps & { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const auto = useId();
  const id = props.id ?? auto;
  return (
    <Shell {...props} id={id}>
      <select id={id} className="fdl-select" value={props.value} onChange={(e) => props.onChange(e.target.value as T)} aria-describedby={props.hint ? `${id}-hint` : undefined}>
        {props.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Shell>
  );
}

export function Segmented<T extends string>(props: { legend: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: React.ReactNode }) {
  const name = useId();
  return (
    <fieldset className="fdl-fieldset">
      <legend>{props.legend}</legend>
      <div className="fdl-seg">
        {props.options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} value={o.value} checked={props.value === o.value} onChange={() => props.onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {props.hint ? <p className="fdl-field__hint">{props.hint}</p> : null}
    </fieldset>
  );
}

export function Check(props: { label: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; hint?: React.ReactNode }) {
  const id = useId();
  return (
    <div className="fdl-field">
      <label className="fdl-check" htmlFor={id}>
        <input id={id} type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
        <span>{props.label}</span>
      </label>
      {props.hint ? <p className="fdl-field__hint" style={{ paddingLeft: 28 }}>{props.hint}</p> : null}
    </div>
  );
}
