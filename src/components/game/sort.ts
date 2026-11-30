import { useCallback, useState } from "react";

export type SortDir = "asc" | "desc";
export type SortSpec = { key: string; dir: SortDir } | null;

export function cycleSort(current: SortSpec, key: string): SortSpec {
  if (!current || current.key !== key) return { key, dir: "asc" };
  if (current.dir === "asc") return { key, dir: "desc" };
  return null;
}

export function cmp(a: number | string, b: number | string, dir: SortDir) {
  const mul = dir === "asc" ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") {
    if (a === b) return 0;
    return (a - b) * mul;
  }
  return String(a).localeCompare(String(b), "es") * mul;
}

export function sortRows<T>(rows: T[], spec: SortSpec, getter: (row: T, key: string) => number | string): T[] {
  if (!spec) return rows;
  return [...rows].sort((a, b) => cmp(getter(a, spec.key), getter(b, spec.key), spec.dir));
}

export function useSort() {
  const [spec, setSpec] = useState<SortSpec>(null);
  const toggle = useCallback((key: string) => {
    setSpec((cur) => cycleSort(cur, key));
  }, []);
  const reset = useCallback(() => setSpec(null), []);
  return { spec, toggle, reset };
}
