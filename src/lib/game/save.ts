import { slotLabel, slotMode, seasonFinished } from "./career";
import { CALENDAR, SAVE_VERSION, hydrateTrack } from "./data";
import { healCareer } from "./engine";
import type { Difficulty, GamePhase, GameWorld, HubTab, Locale, RaceWeekend, SeasonLog, SeasonPace, Team } from "./types";

const LEGACY = "pitwall-save-v1";
const LEGACY_BAK = "pitwall-save-v1-bak";
const INDEX_KEY = "pitwall-slots-v1";
const SLOT_PREFIX = "pitwall-slot-";

export type SlotMeta = {
  id: string;
  name: string;
  year: number;
  mode: "manager" | "driver" | "spectator" | "free";
  label: string;
  updatedAt: number;
  difficulty?: Difficulty;
};

type SlotIndex = {
  activeId: string | null;
  slots: SlotMeta[];
};

function emptyIndex(): SlotIndex {
  return { activeId: null, slots: [] };
}

function readIndex(): SlotIndex {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SlotIndex;
      if (parsed && Array.isArray(parsed.slots)) {
        return { activeId: parsed.activeId ?? null, slots: parsed.slots };
      }
    }
  } catch {
    /* ignore */
  }
  return migrateLegacy();
}

function writeIndex(idx: SlotIndex) {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(idx));
  } catch {
    /* quota */
  }
}

function slotKey(id: string) {
  return `${SLOT_PREFIX}${id}`;
}

function newSlotId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function allocSlotId() {
  return newSlotId();
}

export function newUntitledSlot(): string {
  return newSlotId();
}

function metaFrom(world: GameWorld, id: string): SlotMeta {
  return {
    id,
    name: world.slotName || slotLabel(world),
    year: world.year,
    mode: slotMode(world),
    label: slotLabel(world),
    updatedAt: Date.now(),
    difficulty: world.difficulty,
  };
}

function migrateLegacy(): SlotIndex {
  try {
    const raw = localStorage.getItem(LEGACY);
    if (!raw) return emptyIndex();
    const parsed = JSON.parse(raw) as GameWorld;
    if (!parsed || typeof parsed.year !== "number") return emptyIndex();
    const id = parsed.slotId || "legacy";
    const healed = migrate(parsed);
    healed.slotId = id;
    localStorage.setItem(slotKey(id), JSON.stringify({ ...healed, version: SAVE_VERSION }));
    const idx: SlotIndex = { activeId: id, slots: [metaFrom(healed, id)] };
    writeIndex(idx);
    return idx;
  } catch {
    return emptyIndex();
  }
}

function migrate(raw: GameWorld): GameWorld {
  const calendar: RaceWeekend[] = (raw.calendar?.length ? raw.calendar : CALENDAR).map((r) =>
    hydrateTrack(r),
  );
  const seasonLog: SeasonLog | null = raw.seasonLog
    ? {
        ...raw.seasonLog,
        calendar: (raw.seasonLog.calendar?.length ? raw.seasonLog.calendar : calendar).map((r) =>
          hydrateTrack(r),
        ),
      }
    : null;
  const archive: SeasonLog[] = (raw.archive ?? []).map((a) => ({
    ...a,
    calendar: (a.calendar?.length ? a.calendar : calendar).map((r) => hydrateTrack(r)),
  }));
  if (seasonLog && !archive.some((a) => a.year === seasonLog.year)) {
    archive.push(seasonLog);
  }
  const rawTab = String(raw.hubTab ?? "oficina");
  const hubTab: HubTab =
    rawTab === "parrilla" || rawTab === "tablas" || rawTab === "noticias" || rawTab === "oficina"
      ? rawTab
      : rawTab === "tabla"
        ? "tablas"
        : "oficina";
  const teams: Team[] = raw.teams.map((t) => ({
    ...t,
    origin: t.origin ?? "grid",
    recentWcc: t.recentWcc ?? [],
  }));
  const phase: GamePhase = raw.phase ?? "hub";
  const playPhase: GamePhase | undefined =
    raw.playPhase ??
    (phase !== "boot" && phase !== "title" && phase !== "select" ? phase : undefined);
  const difficulty: Difficulty =
    raw.difficulty === "normal" || raw.difficulty === "hard" ? raw.difficulty : "easy";
  const locale: Locale = raw.locale === "en" ? "en" : "es";
  const seasonPace: SeasonPace = raw.seasonPace === "race" ? "race" : "season";
  const healed = healCareer({
    ...raw,
    version: SAVE_VERSION,
    calendar,
    seasonLog,
    archive,
    teams,
    hubTab,
    pendingDecision: raw.pendingDecision ?? null,
    lastDecisionResult: raw.lastDecisionResult ?? null,
    decisionTaken: Boolean(raw.decisionTaken),
    decisionIdsThisYear: raw.decisionIdsThisYear ?? [],
    quietYear: Boolean(raw.quietYear),
    pendingJobOffers: raw.pendingJobOffers ?? [],
    pendingRenewals: raw.pendingRenewals ?? [],
    pendingRetireTalks: raw.pendingRetireTalks ?? [],
    pendingBids: raw.pendingBids ?? [],
    lastChampionId: raw.lastChampionId,
    driverDevSpent: Boolean(raw.driverDevSpent),
    spectator: Boolean(raw.spectator) && !raw.driverMode && !raw.managerFree,
    driverMode: Boolean(raw.driverMode && raw.playerDriverId),
    managerFree: Boolean(raw.managerFree) && !raw.driverMode,
    exDriver: Boolean(raw.exDriver),
    playerDriverId: raw.playerDriverId,
    pendingDriverOffers: raw.pendingDriverOffers ?? [],
    driverDeal: raw.driverDeal ?? null,
    nextGridShake: raw.nextGridShake ?? raw.year + 2,
    nextCalendarShake: raw.nextCalendarShake ?? raw.year + 3,
    phase,
    playPhase,
    rules: raw.rules,
    trackPool: raw.trackPool,
    customTeam: Boolean(raw.customTeam),
    usedEditedDb: Boolean(raw.usedEditedDb),
    freshAchievements: raw.freshAchievements ?? [],
    exitRequested: Boolean(raw.exitRequested),
    difficulty,
    locale,
    seasonPace,
    objective: raw.objective ?? null,
    missedObjectives: raw.missedObjectives ?? 0,
    seasonSim: raw.seasonSim ?? null,
    autoLaunchAfterDecision: Boolean(raw.autoLaunchAfterDecision),
    firedThisYear: Boolean(raw.firedThisYear),
    slotId: raw.slotId,
    slotName: raw.slotName,
    dbId: raw.dbId,
    dbName: raw.dbName,
    dbVersion: raw.dbVersion,
    stockId: raw.stockId,
    startYear: raw.startYear,
    historicalTransitions: Boolean(raw.historicalTransitions),
    playerName: raw.playerName,
  });
  if (healed.retired) {
    healed.phase = "retired";
    healed.playPhase = "retired";
  } else if (healed.phase === "boot" || healed.phase === "sim") {
    healed.phase = seasonFinished(healed) ? "review" : "hub";
  }
  const play = healed.playPhase;
  if (!play || play === "boot" || play === "title" || play === "select") {
    healed.playPhase = healed.phase === "title" ? "hub" : healed.phase;
  }
  return healed;
}

function writeSlot(id: string, world: GameWorld) {
  try {
    localStorage.setItem(slotKey(id), JSON.stringify({ ...world, version: SAVE_VERSION, slotId: id }));
  } catch {
    /* quota */
  }
}

function readSlotRaw(id: string): GameWorld | null {
  try {
    const raw = localStorage.getItem(slotKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameWorld;
    if (!parsed || typeof parsed !== "object" || typeof parsed.year !== "number") return null;
    return migrate(parsed);
  } catch {
    return null;
  }
}

export function listSlots(): SlotMeta[] {
  return [...readIndex().slots].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function activeSlotId(): string | null {
  return readIndex().activeId;
}

export function persist(world: GameWorld) {
  if (!Array.isArray(world.teams) || world.teams.length === 0) return;
  const idx = readIndex();
  const id = world.slotId || idx.activeId || newSlotId();
  const nextWorld = { ...world, version: SAVE_VERSION, slotId: id };
  writeSlot(id, nextWorld);
  const rest = idx.slots.filter((s) => s.id !== id);
  const next: SlotIndex = {
    activeId: id,
    slots: [metaFrom(nextWorld, id), ...rest],
  };
  writeIndex(next);
  try {
    localStorage.setItem(LEGACY, JSON.stringify(nextWorld));
  } catch {
    /* ignore */
  }
}

export function readSave(): GameWorld | null {
  const idx = readIndex();
  if (idx.activeId) {
    const w = readSlotRaw(idx.activeId);
    if (w) return w;
  }
  for (const s of idx.slots) {
    const w = readSlotRaw(s.id);
    if (w) {
      writeIndex({ ...idx, activeId: s.id });
      return w;
    }
  }
  try {
    const raw = localStorage.getItem(LEGACY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameWorld;
    if (!parsed || typeof parsed.year !== "number" || !Array.isArray(parsed.teams)) return null;
    if (
      !parsed.playerTeamId &&
      !parsed.spectator &&
      !parsed.driverMode &&
      !parsed.managerFree
    ) {
      parsed.spectator = true;
    }
    return migrate(parsed);
  } catch {
    try {
      const bak = localStorage.getItem(LEGACY_BAK);
      if (!bak) return null;
      const parsed = JSON.parse(bak) as GameWorld;
      if (!parsed || typeof parsed.year !== "number") return null;
      return migrate(parsed);
    } catch {
      return null;
    }
  }
}

export function loadSlot(id: string): GameWorld | null {
  const w = readSlotRaw(id);
  if (!w) return null;
  const idx = readIndex();
  writeIndex({ ...idx, activeId: id });
  return w;
}

export function deleteSlot(id: string) {
  try {
    localStorage.removeItem(slotKey(id));
  } catch {
    /* ignore */
  }
  const idx = readIndex();
  const slots = idx.slots.filter((s) => s.id !== id);
  const activeId = idx.activeId === id ? (slots[0]?.id ?? null) : idx.activeId;
  writeIndex({ activeId, slots });
  if (activeId === null) {
    try {
      localStorage.removeItem(LEGACY);
      localStorage.removeItem(LEGACY_BAK);
    } catch {
      /* ignore */
    }
  }
}

export function hasSave() {
  return listSlots().length > 0;
}

export function clearSave() {
  const idx = readIndex();
  if (idx.activeId) deleteSlot(idx.activeId);
}

export function clearAllSaves() {
  const idx = readIndex();
  for (const s of idx.slots) {
    try {
      localStorage.removeItem(slotKey(s.id));
    } catch {
      /* ignore */
    }
  }
  writeIndex(emptyIndex());
  try {
    localStorage.removeItem(LEGACY);
    localStorage.removeItem(LEGACY_BAK);
  } catch {
    /* ignore */
  }
}

export function attachSlot(world: GameWorld): GameWorld {
  const id = world.slotId || newSlotId();
  return { ...world, slotId: id, slotName: world.slotName || slotLabel(world) };
}

export function exportSave(world: GameWorld) {
  const blob = new Blob([JSON.stringify(world, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const tag = (world.slotName || world.playerTeamId || "career").replace(/\s+/g, "-").toLowerCase();
  a.download = `pitwall-${world.year}-${tag}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImported(text: string): GameWorld | null {
  try {
    const parsed = JSON.parse(text) as GameWorld;
    if (!Array.isArray(parsed.teams) || !Array.isArray(parsed.drivers)) {
      return null;
    }
    const healed = migrate(parsed);
    return attachSlot({ ...healed, slotId: newSlotId() });
  } catch {
    return null;
  }
}
