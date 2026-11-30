import { useEffect, useRef, useState, type ReactNode } from "react";
import { nationalityOptions } from "@/lib/game/data";
import { cn } from "@/lib/utils";

export const fieldInput =
  "h-11 w-full rounded-md bg-bg-subtle px-3 text-sm text-fg placeholder:text-muted";

/** Extra bottom space so the last editor button sits above the chrome. */
export const editorPagePad =
  "pb-[max(8rem,calc(env(safe-area-inset-bottom)+5.5rem))]";

function decimalsFor(step: number) {
  if (step >= 1) return 0;
  const raw = Math.round(-Math.log10(step));
  return Math.max(0, Math.min(2, raw));
}

function formatNum(n: number, step: number) {
  if (!Number.isFinite(n)) return "0";
  const d = decimalsFor(step);
  if (d === 0) return String(Math.round(n));
  const v = Math.round(n * 10 ** d) / 10 ** d;
  return String(v);
}

function quantize(n: number, step: number, min?: number, max?: number) {
  let v = n;
  if (min != null && v < min) v = min;
  if (max != null && v > max) v = max;
  const d = decimalsFor(step);
  if (d === 0) return Math.round(v);
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
        {label}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </label>
  );
}

export function NationalitySelect({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (code: string) => void;
  className?: string;
}) {
  const options = nationalityOptions();
  const known = options.some((n) => n.code === value);
  return (
    <select
      value={known ? value : "INT"}
      onChange={(e) => onChange(e.target.value)}
      className={cn(fieldInput, className)}
    >
      {!known && value ? <option value={value}>{value}</option> : null}
      {options.map((n) => (
        <option key={n.code} value={n.code}>
          {n.code} · {n.name}
        </option>
      ))}
    </select>
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  className,
  blank,
  placeholder,
}: {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (n: number) => void;
  className?: string;
  blank?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState(() => (blank ? "" : formatNum(value, step)));
  const [focused, setFocused] = useState(false);
  const last = useRef(value);

  useEffect(() => {
    if (!focused) {
      setText(blank ? "" : formatNum(value, step));
      if (!blank) last.current = value;
    }
  }, [value, focused, step, blank]);

  function parseRaw(raw: string): number | null {
    const t = raw.trim().replace(",", ".");
    if (t === "" || t === "-" || t === "." || t === "-.") return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  function clampTo(n: number) {
    return quantize(n, step, min, max);
  }

  const input = (
    <input
      inputMode={step === 1 ? "numeric" : "decimal"}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.target.value.replace(",", ".");
        if (raw === "" || /^-?\d*\.?\d*$/.test(raw)) {
          setText(raw);
          const n = parseRaw(raw);
          if (n == null) return;
          if (min != null && n < min) return;
          if (max != null && n > max) return;
          onChange(clampTo(n));
        }
      }}
      onBlur={() => {
        setFocused(false);
        const n = parseRaw(text);
        if (n == null) {
          setText(blank ? "" : String(last.current));
          return;
        }
        const v = clampTo(n);
        last.current = v;
        onChange(v);
        setText(formatNum(v, step));
      }}
      placeholder={blank ? (placeholder ?? "Varios") : placeholder}
      className={cn(fieldInput, "font-mono tabular-nums", className)}
    />
  );

  if (!label) return input;
  return <Field label={label}>{input}</Field>;
}

export function ColorField({
  label,
  value,
  onChange,
  blank,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  blank?: boolean;
}) {
  const shown = blank ? "" : value;
  const picker = !blank && value.startsWith("#") ? value.slice(0, 7) : "#c41e3a";
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={picker}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-11 w-14 cursor-pointer rounded-md bg-bg-subtle p-1"
        />
        <input
          value={shown}
          placeholder={blank ? "Varios" : undefined}
          onChange={(e) => onChange(e.target.value)}
          maxLength={9}
          className={cn(fieldInput, "font-mono uppercase")}
        />
      </div>
    </Field>
  );
}
