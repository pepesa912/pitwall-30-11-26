import {
  CALENDAR,
  MAX_RACES,
  MAX_TEAMS,
  MIN_RACES,
  MIN_TEAMS,
  POINTS,
  SAVE_VERSION,
  STRICT_MAX_RACES,
  STRICT_MAX_TEAMS,
  STRICT_MIN_RACES,
  STRICT_MIN_TEAMS,
  TRACK_POOL,
  hydrateTrack,
} from "./data";
import { clonePack, isStockDbId, stockDatabase, stockPack, STOCK_PACKS, type StockPackMeta } from "./packs";
import { clamp, carOverall } from "./format";
import { cloneScheduled, defaultScheduledChanges } from "./schedule";
import { applyDefaultDeals, cloneSponsors, STOCK_SPONSORS } from "./sponsors";
import type { Driver, GameDatabase, GameWorld, RaceWeekend, StockDbId, Team, WorldRules } from "./types";

const LEGACY_DB_KEY = "pitwall-db-v1";
const CATALOG_KEY = "pitwall-db-catalog-v1";
const SHARED_KEY = "pitwall-db-shared-v1";

export function defaultRules(): WorldRules {
  return {
    minTeams: STRICT_MIN_TEAMS,
    maxTeams: STRICT_MAX_TEAMS,
    minRaces: STRICT_MIN_RACES,
    maxRaces: STRICT_MAX_RACES,
    pointsTable: [...POINTS],
    dynamicPoints: true,
    allowTeamChanges: true,
    allowCalendarChanges: true,
    allowFiring: true,
  };
}

export function worldRules(w: { rules?: WorldRules | null }): WorldRules {
  const d = defaultRules();
  const r = w.rules;
  if (!r) return d;
  const table = Array.isArray(r.pointsTable) && r.pointsTable.length ? r.pointsTable.map((n) => Math.max(0, Math.round(Number(n) || 0))) : [...POINTS];
  return {
    minTeams: Math.max(1, Math.round(Number(r.minTeams ?? d.minTeams) || d.minTeams)),
    maxTeams: Math.max(1, Math.round(Number(r.maxTeams ?? d.maxTeams) || d.maxTeams)),
    minRaces: Math.max(1, Math.round(Number(r.minRaces ?? d.minRaces) || d.minRaces)),
    maxRaces: Math.max(1, Math.round(Number(r.maxRaces ?? d.maxRaces) || d.maxRaces)),
    pointsTable: table,
    dynamicPoints: r.dynamicPoints !== false,
    allowTeamChanges: r.allowTeamChanges !== false,
    allowCalendarChanges: r.allowCalendarChanges !== false,
    allowFiring: r.allowFiring !== false,
  };
}

export type RulePresetId = "unlimited" | "fluid" | "flexible" | "strict";

export function rulePresetBounds(
  db: { teams: { id: string }[]; tracks: { id: string }[] },
  id: RulePresetId,
): Pick<WorldRules, "minTeams" | "maxTeams" | "minRaces" | "maxRaces"> {
  const poolTeams = Math.max(1, db.teams.length);
  const poolTracks = Math.max(1, db.tracks.length);
  switch (id) {
    case "unlimited":
      return { minTeams: 1, maxTeams: poolTeams, minRaces: 1, maxRaces: poolTracks };
    case "fluid":
      return { minTeams: MIN_TEAMS, maxTeams: MAX_TEAMS, minRaces: MIN_RACES, maxRaces: MAX_RACES };
    case "flexible":
      return { minTeams: 9, maxTeams: 12, minRaces: 20, maxRaces: 26 };
    case "strict":
      return { minTeams: STRICT_MIN_TEAMS, maxTeams: STRICT_MAX_TEAMS, minRaces: STRICT_MIN_RACES, maxRaces: STRICT_MAX_RACES };
  }
}

export function matchingRulePreset(db: GameDatabase): RulePresetId | null {
  const r = worldRules(db);
  for (const id of ["strict", "flexible", "fluid", "unlimited"] as const) {
    const b = rulePresetBounds(db, id);
    if (
      r.minTeams === b.minTeams &&
      r.maxTeams === b.maxTeams &&
      r.minRaces === b.minRaces &&
      r.maxRaces === b.maxRaces
    ) {
      return id;
    }
  }
  return null;
}

export function applyRulePreset(db: GameDatabase, id: RulePresetId): GameDatabase {
  const b = rulePresetBounds(db, id);
  return { ...db, rules: { ...db.rules, ...b } };
}

export function originalDatabase(): GameDatabase {
  return cloneDatabase(stockDatabase("2026-original"));
}

type SharedPool = { teams: Team[]; tracks: RaceWeekend[] };

function emptyShared(): SharedPool {
  return { teams: [], tracks: [] };
}

function readShared(): SharedPool {
  try {
    const raw = localStorage.getItem(SHARED_KEY);
    if (!raw) return emptyShared();
    const parsed = JSON.parse(raw) as SharedPool;
    return {
      teams: Array.isArray(parsed.teams) ? parsed.teams.map((t) => ({ ...t, car: { ...t.car }, academy: [...(t.academy ?? [])], recentWcc: [...(t.recentWcc ?? [])] })) : [],
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks.map((r) => hydrateTrack(r)) : [],
    };
  } catch {
    return emptyShared();
  }
}

function writeShared(pool: SharedPool) {
  try {
    localStorage.setItem(SHARED_KEY, JSON.stringify(pool));
    pingDb();
  } catch {
    /* quota */
  }
}

function stockTeamIds(): Set<string> {
  const ids = new Set<string>();
  for (const id of ["2026-original", "2026-updated", "2025"] as StockDbId[]) {
    for (const t of stockDatabase(id).teams) ids.add(t.id);
  }
  return ids;
}

function stockTrackIds(): Set<string> {
  return new Set(TRACK_POOL.map((t) => t.id));
}

export function absorbCustomIntoShared(db: GameDatabase) {
  const knownTeams = stockTeamIds();
  const knownTracks = stockTrackIds();
  const extraTeams = db.teams.filter((t) => Boolean(t.custom) || !knownTeams.has(t.id));
  const extraTracks = db.tracks.filter((t) => !knownTracks.has(t.id));
  if (!extraTeams.length && !extraTracks.length) return;
  const shared = readShared();
  const haveT = new Set(shared.teams.map((t) => t.id));
  const haveR = new Set(shared.tracks.map((t) => t.id));
  const teams = [...shared.teams];
  const tracks = [...shared.tracks];
  for (const t of extraTeams) {
    if (haveT.has(t.id)) continue;
    teams.push({
      ...t,
      active: false,
      car: { ...t.car },
      academy: [...(t.academy ?? [])],
      recentWcc: [],
    });
    haveT.add(t.id);
  }
  for (const r of extraTracks) {
    if (haveR.has(r.id)) continue;
    tracks.push(hydrateTrack(r));
    haveR.add(r.id);
  }
  writeShared({ teams, tracks });
}

function mergeSharedPool(db: GameDatabase): GameDatabase {
  const orig = stockDatabase("2026-original");
  const shared = readShared();
  const teamIds = new Set(db.teams.map((t) => t.id));
  const trackIds = new Set(db.tracks.map((t) => t.id));
  const extras: Team[] = [];
  for (const t of [...orig.teams, ...shared.teams]) {
    if (teamIds.has(t.id)) continue;
    extras.push({ ...t, active: false, car: { ...t.car }, academy: [...(t.academy ?? [])], recentWcc: [], sponsors: t.sponsors?.map((d) => ({ ...d })) });
    teamIds.add(t.id);
  }
  const extraTracks: RaceWeekend[] = [];
  for (const r of [...orig.tracks, ...shared.tracks]) {
    if (trackIds.has(r.id)) continue;
    extraTracks.push(hydrateTrack(r));
    trackIds.add(r.id);
  }
  const teams = [
    ...db.teams.map((t) => ({ ...t, car: { ...t.car }, academy: [...(t.academy ?? [])], recentWcc: [...(t.recentWcc ?? [])], sponsors: t.sponsors?.map((d) => ({ ...d })) })),
    ...extras,
  ];
  const tracks = [...db.tracks.map((r) => hydrateTrack(r)), ...extraTracks];
  const knownTeams = new Set(teams.map((t) => t.id));
  const knownTracks = new Set(tracks.map((t) => t.id));
  return {
    ...db,
    teams,
    tracks,
    initialTeamIds: (db.initialTeamIds ?? orig.initialTeamIds).filter((id) => knownTeams.has(id)),
    initialTrackIds: (db.initialTrackIds ?? orig.initialTrackIds).filter((id) => knownTracks.has(id)),
  };
}

function sanitizeDb(raw: Partial<GameDatabase> | null | undefined, fallbackId: StockDbId = "2026-original"): GameDatabase {
  const orig = stockDatabase(fallbackId);
  if (!raw || typeof raw !== "object") return orig;
  const stockId: StockDbId = isStockDbId(raw.stockId) ? raw.stockId : fallbackId;
  const meta = stockPack(stockId);
  const teamsRaw = Array.isArray(raw.teams) && raw.teams.length ? raw.teams.map((t) => ({ ...t })) : orig.teams;
  const drivers = Array.isArray(raw.drivers) ? raw.drivers.map((d) => ({ ...d })) : orig.drivers;
  const tracks = Array.isArray(raw.tracks) && raw.tracks.length ? raw.tracks.map((r) => hydrateTrack(r)) : orig.tracks;
  const teamIds = new Set(teamsRaw.map((t) => t.id));
  const trackIds = new Set(tracks.map((r) => r.id));
  const initialTeamIds = (raw.initialTeamIds ?? orig.initialTeamIds).filter((id) => teamIds.has(id));
  const initialTrackIds = (raw.initialTrackIds ?? orig.initialTrackIds).filter((id) => trackIds.has(id));
  const supportsHistorical = Boolean(raw.supportsHistorical ?? meta.retro);
  const catalog = Array.isArray(raw.sponsors) && raw.sponsors.length ? raw.sponsors.map((s) => ({ ...s })) : cloneSponsors(orig.sponsors ?? STOCK_SPONSORS);
  const teams = applyDefaultDeals(teamsRaw, catalog, stockId);
  return mergeSharedPool({
    version: SAVE_VERSION,
    teams,
    drivers,
    tracks,
    initialTeamIds: initialTeamIds.length ? initialTeamIds : orig.initialTeamIds.filter((id) => teamIds.has(id)),
    initialTrackIds: initialTrackIds.length ? initialTrackIds : orig.initialTrackIds.filter((id) => trackIds.has(id)),
    rules: worldRules({ rules: raw.rules ?? orig.rules }),
    stockId,
    packVersion: raw.packVersion ?? meta.version,
    packName: raw.packName ?? meta.name,
    startYear: raw.startYear ?? meta.startYear,
    historicalTransitions: supportsHistorical ? Boolean(raw.historicalTransitions) : false,
    supportsHistorical,
    sponsors: catalog,
    scheduledChanges: Array.isArray(raw.scheduledChanges)
      ? cloneScheduled(raw.scheduledChanges)
      : cloneScheduled(orig.scheduledChanges ?? defaultScheduledChanges(stockId)),
    scheduledChangesEnabled: raw.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(raw.allowExtraOnScheduled ?? orig.allowExtraOnScheduled),
  });
}

export function cloneDatabase(db: GameDatabase): GameDatabase {
  return clonePack(sanitizeDb(db, db.stockId && isStockDbId(db.stockId) ? db.stockId : "2026-original"));
}

export type EditedRecord = {
  id: string;
  name: string;
  stockId: StockDbId;
  packVersion: string;
  historicalTransitions: boolean;
  updatedAt: number;
  db: GameDatabase;
};

export type DbChoice = {
  id: string;
  kind: "stock" | "edited";
  name: string;
  version: string;
  startYear: number;
  stockId: StockDbId;
  historical: boolean;
  retro: boolean;
  blurb: string;
};

type Catalog = {
  selectedId: string;
  edited: EditedRecord[];
};

function emptyCatalog(): Catalog {
  return { selectedId: stockKey("2026-original"), edited: [] };
}

export function stockKey(id: StockDbId) {
  return `stock:${id}`;
}

export function editKey(id: string) {
  return `edit:${id}`;
}

export function parseChoiceId(id: string | undefined | null): { kind: "stock" | "edited"; value: string } {
  if (!id) return { kind: "stock", value: "2026-original" };
  if (id.startsWith("stock:")) {
    const value = id.slice(6);
    return { kind: "stock", value: isStockDbId(value) ? value : "2026-original" };
  }
  if (id.startsWith("edit:")) return { kind: "edited", value: id.slice(5) };
  if (isStockDbId(id)) return { kind: "stock", value: id };
  return { kind: "edited", value: id };
}

function newEditId() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `ed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function pingDb() {
  try {
    window.dispatchEvent(new Event("pitwall-db"));
  } catch {
    /* ignore */
  }
}

function readCatalogRaw(): Catalog {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Catalog;
      if (parsed && Array.isArray(parsed.edited)) {
        return {
          selectedId: parsed.selectedId || stockKey("2026-original"),
          edited: parsed.edited
            .filter((e) => e && e.id && e.db)
            .map((e) => {
              const stockId: StockDbId = isStockDbId(e.stockId) ? e.stockId : "2026-original";
              const meta = stockPack(stockId);
              return {
                id: e.id,
                name: e.name || "Edición",
                stockId,
                packVersion: e.packVersion || meta.version,
                historicalTransitions: Boolean(e.historicalTransitions),
                updatedAt: e.updatedAt || Date.now(),
                db: sanitizeDb(e.db, stockId),
              };
            }),
        };
      }
    }
  } catch {
    /* ignore */
  }
  return migrateLegacyEdited();
}

function writeCatalog(cat: Catalog) {
  try {
    localStorage.setItem(
      CATALOG_KEY,
      JSON.stringify({
        selectedId: cat.selectedId,
        edited: cat.edited.map((e) => ({
          id: e.id,
          name: e.name,
          stockId: e.stockId,
          packVersion: e.packVersion,
          historicalTransitions: e.historicalTransitions,
          updatedAt: e.updatedAt,
          db: e.db,
        })),
      }),
    );
    pingDb();
  } catch {
    /* quota */
  }
}

function migrateLegacyEdited(): Catalog {
  try {
    const raw = localStorage.getItem(LEGACY_DB_KEY);
    if (!raw) return emptyCatalog();
    const parsed = JSON.parse(raw) as GameDatabase;
    const db = sanitizeDb(parsed, "2026-original");
    const rec: EditedRecord = {
      id: "legacy",
      name: "Edición anterior",
      stockId: "2026-original",
      packVersion: stockPack("2026-original").version,
      historicalTransitions: false,
      updatedAt: Date.now(),
      db,
    };
    const cat: Catalog = { selectedId: editKey(rec.id), edited: [rec] };
    writeCatalog(cat);
    return cat;
  } catch {
    return emptyCatalog();
  }
}

export function listDatabaseChoices(): DbChoice[] {
  const cat = readCatalogRaw();
  const stock: DbChoice[] = STOCK_PACKS.map((p) => ({
    id: stockKey(p.id),
    kind: "stock" as const,
    name: p.name,
    version: p.version,
    startYear: p.startYear,
    stockId: p.id,
    historical: false,
    retro: p.retro,
    blurb: p.blurb,
  }));
  const edited: DbChoice[] = cat.edited.map((e) => {
    const meta = stockPack(e.stockId);
    return {
      id: editKey(e.id),
      kind: "edited" as const,
      name: e.name,
      version: e.db.packVersion || e.packVersion || meta.version,
      startYear: e.db.startYear ?? meta.startYear,
      stockId: e.stockId,
      historical: Boolean(e.db.historicalTransitions ?? e.historicalTransitions),
      retro: meta.retro,
      blurb: `Edición de ${meta.name}`,
    };
  });
  return [...stock, ...edited];
}

export function selectedDatabaseId(): string {
  return readCatalogRaw().selectedId || stockKey("2026-original");
}

export function setSelectedDatabaseId(id: string) {
  const cat = readCatalogRaw();
  writeCatalog({ ...cat, selectedId: id });
}

export function loadEditedRecord(id: string): EditedRecord | null {
  return readCatalogRaw().edited.find((e) => e.id === id) ?? null;
}

export function listEditedRecords(): EditedRecord[] {
  return readCatalogRaw().edited;
}

export function hasEditedDatabase() {
  return readCatalogRaw().edited.length > 0;
}

export function loadEditedDatabase(): GameDatabase | null {
  const cat = readCatalogRaw();
  const parsed = parseChoiceId(cat.selectedId);
  if (parsed.kind === "edited") {
    const rec = cat.edited.find((e) => e.id === parsed.value);
    if (rec) return cloneDatabase(rec.db);
  }
  const first = cat.edited[0];
  return first ? cloneDatabase(first.db) : null;
}

export function saveEditedDatabase(db: GameDatabase, opts?: { id?: string; name?: string; asNew?: boolean }) {
  const cat = readCatalogRaw();
  const stockId: StockDbId = isStockDbId(db.stockId) ? db.stockId : "2026-original";
  const meta = stockPack(stockId);
  const clean = sanitizeDb(db, stockId);
  const existingId = opts?.asNew
    ? undefined
    : (opts?.id ?? (parseChoiceId(cat.selectedId).kind === "edited" ? parseChoiceId(cat.selectedId).value : undefined));
  const recId = existingId && cat.edited.some((e) => e.id === existingId) ? existingId : newEditId();
  const prev = cat.edited.find((e) => e.id === recId);
  const rec: EditedRecord = {
    id: recId,
    name: (opts?.name ?? prev?.name ?? `${meta.name} editada`).trim().slice(0, 48) || `${meta.name} editada`,
    stockId,
    packVersion: clean.packVersion || meta.version,
    historicalTransitions: Boolean(clean.historicalTransitions),
    updatedAt: Date.now(),
    db: clean,
  };
  const edited = [rec, ...cat.edited.filter((e) => e.id !== rec.id)];
  writeCatalog({ selectedId: editKey(rec.id), edited });
  absorbCustomIntoShared(clean);
  try {
    localStorage.setItem(LEGACY_DB_KEY, JSON.stringify(clean));
  } catch {
    /* ignore */
  }
  return rec;
}

export function deleteEditedDatabase(id: string) {
  const cat = readCatalogRaw();
  const edited = cat.edited.filter((e) => e.id !== id);
  const selectedId = cat.selectedId === editKey(id) ? stockKey("2026-original") : cat.selectedId;
  writeCatalog({ selectedId, edited });
}

export function clearEditedDatabase() {
  const cat = readCatalogRaw();
  writeCatalog({ selectedId: stockKey("2026-original"), edited: [] });
  try {
    localStorage.removeItem(LEGACY_DB_KEY);
  } catch {
    /* ignore */
  }
  void cat;
}

export function renameEditedDatabase(id: string, name: string) {
  const cat = readCatalogRaw();
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 48);
  if (clean.length < 2) return;
  writeCatalog({
    ...cat,
    edited: cat.edited.map((e) => (e.id === id ? { ...e, name: clean, updatedAt: Date.now() } : e)),
  });
}

export function keepDriverAges(db: GameDatabase, fromYear: number, toYear: number): GameDatabase {
  const delta = Math.round(toYear - fromYear);
  if (!delta) return db;
  return {
    ...db,
    drivers: db.drivers.map((d) => ({ ...d, birthYear: d.birthYear + delta })),
  };
}

/**
 * agesChange = true: el año de nacimiento no se toca y la edad sigue al año nuevo.
 * agesChange = false: la edad queda como en el año base y se corre el nacimiento.
 */
export function projectDriverAges(
  drivers: Driver[],
  baseYear: number,
  baseBirths: Record<string, number>,
  targetYear: number,
  agesChange: boolean,
): Driver[] {
  const delta = Math.round(targetYear - baseYear);
  return drivers.map((d) => {
    const base = baseBirths[d.id];
    if (base == null || !Number.isFinite(base)) return d;
    const birth = agesChange ? base : base + delta;
    return birth === d.birthYear ? d : { ...d, birthYear: birth };
  });
}

/** Checked = las edades cambian. Unchecked = se mantienen y se corre el nacimiento. */
export function applyStartYearChange(
  db: GameDatabase,
  fromYear: number,
  toYear: number,
  agesChange: boolean,
): GameDatabase {
  const nextYear = Math.max(1950, Math.min(2100, Math.round(toYear)));
  const next: GameDatabase = { ...db, startYear: nextYear };
  if (agesChange) return next;
  return keepDriverAges(next, fromYear, nextYear);
}

export function resolveStartDatabase(choiceId?: string | boolean): GameDatabase {
  if (typeof choiceId === "boolean") {
    if (choiceId) {
      const edited = loadEditedDatabase();
      if (edited) return cloneDatabase(edited);
    }
    return cloneDatabase(stockDatabase("2026-original"));
  }
  const id = choiceId || selectedDatabaseId();
  const parsed = parseChoiceId(id);
  if (parsed.kind === "stock") {
    return cloneDatabase(stockDatabase(isStockDbId(parsed.value) ? parsed.value : "2026-original"));
  }
  const rec = loadEditedRecord(parsed.value);
  if (rec) return cloneDatabase(rec.db);
  return cloneDatabase(stockDatabase("2026-original"));
}

export function choiceMeta(choiceId?: string): DbChoice {
  const id = choiceId || selectedDatabaseId();
  return listDatabaseChoices().find((c) => c.id === id) ?? listDatabaseChoices()[0]!;
}

export function startingTeams(db: GameDatabase): Team[] {
  const byId = new Map(db.teams.map((t) => [t.id, t]));
  const listed = db.initialTeamIds.map((id) => byId.get(id)).filter((t): t is Team => Boolean(t));
  const source = listed.length ? listed : db.teams.filter((t) => t.active);
  const grid = source.length ? source : db.teams;
  return [...grid].sort((a, b) => carOverall(b.car) - carOverall(a.car) || a.name.localeCompare(b.name, "es"));
}

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export type RuleIssue = {
  id: string;
  message: string;
};

export function collectRuleIssues(db: GameDatabase): RuleIssue[] {
  const r = worldRules(db);
  const issues: RuleIssue[] = [];
  if (r.minTeams > r.maxTeams) {
    issues.push({
      id: "team-bounds",
      message: `El mínimo de escuderías (${r.minTeams}) es mayor que el máximo (${r.maxTeams}).`,
    });
  }
  if (r.minRaces > r.maxRaces) {
    issues.push({
      id: "race-bounds",
      message: `El mínimo de circuitos (${r.minRaces}) es mayor que el máximo (${r.maxRaces}).`,
    });
  }
  const teamIds = db.initialTeamIds.filter((id) => db.teams.some((t) => t.id === id));
  const trackIds = db.initialTrackIds.filter((id) => db.tracks.some((t) => t.id === id));
  if (teamIds.length < r.minTeams) {
    issues.push({
      id: "teams-low",
      message: `La parrilla tiene ${teamIds.length} escuderías; el mínimo del reglamento es ${r.minTeams}.`,
    });
  }
  if (teamIds.length > r.maxTeams) {
    issues.push({
      id: "teams-high",
      message: `La parrilla tiene ${teamIds.length} escuderías; el máximo del reglamento es ${r.maxTeams}.`,
    });
  }
  if (trackIds.length < r.minRaces) {
    issues.push({
      id: "races-low",
      message: `El calendario tiene ${trackIds.length} circuitos; el mínimo del reglamento es ${r.minRaces}.`,
    });
  }
  if (trackIds.length > r.maxRaces) {
    issues.push({
      id: "races-high",
      message: `El calendario tiene ${trackIds.length} circuitos; el máximo del reglamento es ${r.maxRaces}.`,
    });
  }
  return issues;
}

export function autoFixRules(db: GameDatabase, opts?: { keepTeamId?: string; year?: number }): GameDatabase {
  const next = cloneDatabase(db);
  const r = { ...worldRules(next) };
  if (r.minTeams > r.maxTeams) r.maxTeams = r.minTeams;
  if (r.minRaces > r.maxRaces) r.maxRaces = r.minRaces;
  next.rules = r;

  const year = opts?.year ?? next.startYear ?? 2026;
  const keep = opts?.keepTeamId;

  let teamIds = next.initialTeamIds.filter((id) => next.teams.some((t) => t.id === id));
  if (keep && next.teams.some((t) => t.id === keep) && !teamIds.includes(keep)) {
    teamIds = [keep, ...teamIds];
  }
  const extras = shuffled(next.teams.filter((t) => !teamIds.includes(t.id)));
  let extraAt = 0;
  while (teamIds.length < r.minTeams) {
    const extra = extras[extraAt++];
    if (extra) {
      teamIds.push(extra.id);
    } else {
      const t = blankTeam({ active: true, joinYear: year });
      next.teams = [...next.teams, t];
      teamIds.push(t.id);
    }
  }
  while (teamIds.length > r.maxTeams) {
    const droppable = teamIds.filter((id) => id !== keep);
    if (!droppable.length) break;
    const drop = droppable[Math.floor(Math.random() * droppable.length)]!;
    teamIds = teamIds.filter((id) => id !== drop);
  }
  next.initialTeamIds = teamIds;
  next.teams = next.teams.map((t) => ({ ...t, active: teamIds.includes(t.id) }));

  let trackIds = next.initialTrackIds.filter((id) => next.tracks.some((t) => t.id === id));
  const extraTracks = shuffled(next.tracks.filter((t) => !trackIds.includes(t.id)));
  let trackAt = 0;
  while (trackIds.length < r.minRaces) {
    const extra = extraTracks[trackAt++];
    if (extra) {
      trackIds.push(extra.id);
    } else {
      const t = blankTrack({ slot: 50 + trackIds.length, month: 6, day: 15 });
      next.tracks = [...next.tracks, t];
      trackIds.push(t.id);
    }
  }
  while (trackIds.length > r.maxRaces) {
    if (!trackIds.length) break;
    const dropAt = Math.floor(Math.random() * trackIds.length);
    trackIds.splice(dropAt, 1);
  }
  next.initialTrackIds = trackIds;
  return next;
}

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function codeFromName(name: string) {
  const parts = name.toUpperCase().split(" ").filter(Boolean);
  const last = parts[parts.length - 1] ?? "XXX";
  return last.replace(/[^A-Z]/g, "").slice(0, 3).padEnd(3, "X");
}

export function shortFromName(name: string) {
  const clean = name.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return (clean.slice(0, 3) || "EQP").padEnd(3, "X");
}

export function worldToDraft(w: GameWorld): GameDatabase {
  const calendarIds = (w.calendar ?? []).map((r) => r.id);
  const pool = (w.trackPool?.length ? w.trackPool : [...(w.calendar ?? []), ...TRACK_POOL]).map((r) => hydrateTrack(r));
  const seen = new Set<string>();
  const tracks: RaceWeekend[] = [];
  for (const r of [...pool, ...(w.calendar ?? [])]) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    tracks.push(hydrateTrack(r));
  }
  const stockId: StockDbId = isStockDbId(w.stockId) ? w.stockId : "2026-original";
  const meta = stockPack(stockId);
  return mergeSharedPool({
    version: SAVE_VERSION,
    teams: w.teams.map((t) => ({
      ...t,
      car: { ...t.car },
      academy: [...t.academy],
      recentWcc: [...(t.recentWcc ?? [])],
      sponsors: t.sponsors?.map((d) => ({ ...d })),
    })),
    drivers: w.drivers.map((d) => ({ ...d })),
    tracks,
    initialTeamIds: w.teams.filter((t) => t.active).map((t) => t.id),
    initialTrackIds: calendarIds.length ? calendarIds : tracks.filter((t) => t.core).map((t) => t.id),
    rules: worldRules(w),
    stockId,
    packVersion: w.dbVersion ?? meta.version,
    packName: w.dbName ?? meta.name,
    startYear: w.startYear ?? meta.startYear,
    historicalTransitions: Boolean(w.historicalTransitions),
    supportsHistorical: meta.retro,
    sponsors: cloneSponsors(w.sponsors),
    scheduledChanges: cloneScheduled(w.scheduledChanges ?? defaultScheduledChanges(stockId)),
    scheduledChangesEnabled: w.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(w.allowExtraOnScheduled),
    liveSeatId: w.managerFree || !w.playerTeamId ? "" : w.playerTeamId,
  });
}

export function blankTeam(partial?: Partial<Team>): Team {
  return {
    id: partial?.id ?? uid("team"),
    name: partial?.name ?? "Nueva escudería",
    shortName: partial?.shortName ?? "NEW",
    color: partial?.color ?? "#C41E3A",
    engine: partial?.engine ?? "Independiente",
    country: partial?.country ?? "INT",
    prestige: partial?.prestige ?? 62,
    budget: partial?.budget ?? 110,
    factory: partial?.factory ?? 5,
    car: partial?.car ?? { chassis: 70, aero: 70, pu: 72, reliability: 70 },
    morale: partial?.morale ?? 78,
    active: partial?.active ?? false,
    joinYear: partial?.joinYear ?? 2026,
    academy: partial?.academy ?? [],
    brief: partial?.brief ?? "Proyecto propio.",
    challenge: partial?.challenge ?? 5,
    consecutiveLast: 0,
    origin: partial?.origin ?? "newcomer",
    recentWcc: [],
    custom: true,
  };
}

export function blankDriver(year: number, partial?: Partial<Driver>): Driver {
  return {
    id: partial?.id ?? uid("drv"),
    name: partial?.name ?? "Nuevo piloto",
    code: partial?.code ?? "NEW",
    number: partial?.number ?? 99,
    nationality: partial?.nationality ?? "INT",
    birthYear: partial?.birthYear ?? year - 22,
    pace: partial?.pace ?? 74,
    racecraft: partial?.racecraft ?? 72,
    wet: partial?.wet ?? 72,
    development: partial?.development ?? 80,
    consistency: partial?.consistency ?? 72,
    potential: partial?.potential ?? 86,
    reputation: partial?.reputation ?? 55,
    salaryDemand: partial?.salaryDemand ?? 1.2,
    status: partial?.status ?? "free",
    teamId: partial?.teamId ?? null,
    contractYears: partial?.contractYears ?? 0,
    salary: partial?.salary ?? 0,
    morale: partial?.morale ?? 80,
    careerWins: partial?.careerWins ?? 0,
    championships: partial?.championships ?? 0,
    generated: true,
  };
}

export function blankTrack(partial?: Partial<RaceWeekend>): RaceWeekend {
  return hydrateTrack({
    id: partial?.id ?? uid("gp"),
    name: partial?.name ?? "Nuevo GP",
    city: partial?.city ?? "Ciudad",
    country: partial?.country ?? "INT",
    kind: partial?.kind ?? "balanced",
    slot: partial?.slot ?? 50,
    core: partial?.core ?? false,
    month: partial?.month ?? 6,
    day: partial?.day ?? 15,
  });
}

export function subscribeDatabase(cb: () => void) {
  const handler = () => cb();
  window.addEventListener("pitwall-db", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("pitwall-db", handler);
    window.removeEventListener("storage", handler);
  };
}

export { STOCK_PACKS, stockPack, stockDatabase, isStockDbId };
export type { StockPackMeta };
