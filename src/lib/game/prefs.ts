import { useSyncExternalStore } from "react";
import { selectedDatabaseId, setSelectedDatabaseId, stockKey } from "./database";
import type { Difficulty, Locale, SeasonPace } from "./types";

export type GamePrefs = {
  useEditedDb: boolean;
  useLiveEditor: boolean;
  locale: Locale;
  difficulty: Difficulty;
  seasonPace: SeasonPace;
  skipSim: boolean;
  showSponsors: boolean;
  selectedDbId: string;
  slotNameDraft: string;
};

const KEY = "pitwall-prefs-v1";

const DEFAULTS: GamePrefs = {
  useEditedDb: false,
  useLiveEditor: true,
  locale: "es",
  difficulty: "easy",
  seasonPace: "season",
  skipSim: false,
  showSponsors: true,
  selectedDbId: stockKey("2026-original"),
  slotNameDraft: "",
};

const listeners = new Set<() => void>();
let cache: GamePrefs | null = null;
let cacheKey: string | null = null;

function emit() {
  listeners.forEach((l) => l());
}

export function subscribePrefs(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function parseDifficulty(v: unknown): Difficulty {
  return v === "normal" || v === "hard" ? v : "easy";
}

function parsePace(v: unknown): SeasonPace {
  return v === "race" ? "race" : "season";
}

function parseLocale(v: unknown): Locale {
  return v === "en" ? "en" : "es";
}

export function readPrefs(): GamePrefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  const key = raw ?? "\0";
  if (cache && cacheKey === key) return cache;
  cacheKey = key;
  cache = parsePrefs(raw);
  return cache;
}

function parsePrefs(raw: string | null): GamePrefs {
  try {
    if (!raw) {
      return { ...DEFAULTS, selectedDbId: selectedDatabaseId() };
    }
    const parsed = JSON.parse(raw) as Partial<GamePrefs>;
    const selectedDbId =
      typeof parsed.selectedDbId === "string" && parsed.selectedDbId
        ? parsed.selectedDbId
        : parsed.useEditedDb
          ? selectedDatabaseId()
          : stockKey("2026-original");
    return {
      useEditedDb: Boolean(parsed.useEditedDb),
      useLiveEditor: parsed.useLiveEditor !== false,
      locale: parseLocale(parsed.locale),
      difficulty: parseDifficulty(parsed.difficulty),
      seasonPace: parsePace(parsed.seasonPace),
      skipSim: Boolean(parsed.skipSim),
      showSponsors: parsed.showSponsors !== false,
      selectedDbId,
      slotNameDraft: typeof parsed.slotNameDraft === "string" ? parsed.slotNameDraft : "",
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writePrefs(patch: Partial<GamePrefs>): GamePrefs {
  const next = { ...readPrefs(), ...patch };
  if (patch.selectedDbId) {
    setSelectedDatabaseId(patch.selectedDbId);
  }
  let stored = "";
  try {
    stored = JSON.stringify(next);
    localStorage.setItem(KEY, stored);
  } catch {
    stored = "";
  }
  cache = next;
  cacheKey = stored || "\0";
  emit();
  return next;
}

export function usePrefs(): GamePrefs {
  return useSyncExternalStore(subscribePrefs, readPrefs, readPrefs);
}
