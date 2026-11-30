import {
  CALENDAR,
  DRIVERS_2026,
  FUTURE_TEAMS,
  POINTS,
  SAVE_VERSION,
  START_YEAR,
  STRICT_MAX_RACES,
  STRICT_MAX_TEAMS,
  STRICT_MIN_RACES,
  STRICT_MIN_TEAMS,
  TEAMS_2026,
  TRACK_POOL,
  hydrateTrack,
} from "./data";
import { clamp, liftPotential } from "./format";
import { cloneScheduled, defaultScheduledChanges } from "./schedule";
import { applyDefaultDeals, cloneSponsors, STOCK_SPONSORS } from "./sponsors";
import type { CarStats, Driver, GameDatabase, StockDbId, Team, WorldRules } from "./types";

export type StockPackMeta = {
  id: StockDbId;
  name: string;
  version: string;
  startYear: number;
  retro: boolean;
  blurb: string;
};

export const STOCK_PACKS: StockPackMeta[] = [
  {
    id: "2026-original",
    name: "2026 Original",
    version: "2026.0",
    startYear: 2026,
    retro: false,
    blurb: "La parrilla prevista de 2026, tal como estaba al diseñar el juego.",
  },
  {
    id: "2026-updated",
    name: "2026 Actualizada",
    version: "2026.2",
    startYear: 2026,
    retro: false,
    blurb: "Atributos y contratos según el mundial 2026 en curso: Antonelli al frente, Mercedes de referencia, McLaren y Red Bull atrás.",
  },
  {
    id: "2025",
    name: "2025",
    version: "2025.0",
    startYear: 2025,
    retro: true,
    blurb: "Temporada 2025: Kick Sauber, sin Cadillac, calendario con Imola y Yeda. Arranca un año antes.",
  },
];

function stockRules(): WorldRules {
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

export function stockPack(id: StockDbId | string | undefined | null): StockPackMeta {
  return STOCK_PACKS.find((p) => p.id === id) ?? STOCK_PACKS[0]!;
}

export function isStockDbId(id: string | undefined | null): id is StockDbId {
  return id === "2026-original" || id === "2026-updated" || id === "2025";
}

function placeholderCar(prestige: number): CarStats {
  const base = clamp(58 + prestige * 0.12, 58, 78);
  return {
    chassis: Math.round(base + (prestige > 75 ? 2 : 0)),
    aero: Math.round(base),
    pu: Math.round(base + 6),
    reliability: Math.round(base - 2),
  };
}

function asGrid(t: (typeof TEAMS_2026)[number]): Team {
  return { ...t, origin: "grid", recentWcc: [], active: true };
}

function asFuture(t: (typeof FUTURE_TEAMS)[number]): Team {
  return {
    ...t,
    car: placeholderCar(t.prestige),
    active: false,
    consecutiveLast: 0,
    origin: t.origin ?? "historic",
    recentWcc: [],
  };
}
const SAUBER_2025: Team = {
  id: "sauber",
  name: "Sauber",
  shortName: "SAU",
  color: "#00E701",
  engine: "Ferrari",
  country: "SUI",
  prestige: 58,
  budget: 92,
  factory: 5,
  car: { chassis: 67, aero: 66, pu: 82, reliability: 70 },
  morale: 72,
  active: true,
  joinYear: 1993,
  academy: ["bortoleto"],
  brief: "Último año con el nombre Sauber. Audi espera detrás, Hinwil todavía es verde.",
  challenge: 5,
  consecutiveLast: 0,
  origin: "grid",
  recentWcc: [],
};

const CALENDAR_2025_IDS = [
  "aus",
  "chn",
  "jpn",
  "bhr",
  "sau",
  "mia",
  "imo",
  "mon",
  "bcn",
  "can",
  "aut",
  "gbr",
  "bel",
  "hun",
  "ned",
  "ita",
  "aze",
  "sin",
  "usa",
  "mex",
  "sap",
  "lvg",
  "qat",
  "abu",
];

type DriverPatch = Partial<
  Pick<
    Driver,
    | "pace"
    | "racecraft"
    | "wet"
    | "development"
    | "consistency"
    | "potential"
    | "reputation"
    | "salaryDemand"
    | "status"
    | "teamId"
    | "contractYears"
    | "salary"
    | "morale"
    | "careerWins"
    | "championships"
    | "number"
  >
>;

function patchDrivers(base: Driver[], patches: Record<string, DriverPatch>): Driver[] {
  return base.map((d) => {
    const p = patches[d.id];
    return p ? { ...d, ...p } : { ...d };
  });
}

function patchTeams(base: Team[], patches: Record<string, Partial<Team>>): Team[] {
  return base.map((t) => {
    const p = patches[t.id];
    if (!p) return { ...t, car: { ...t.car }, academy: [...t.academy], recentWcc: [...(t.recentWcc ?? [])], sponsors: t.sponsors?.map((d) => ({ ...d })) };
    return {
      ...t,
      ...p,
      car: p.car ? { ...p.car } : { ...t.car },
      academy: p.academy ? [...p.academy] : [...t.academy],
      recentWcc: [...(t.recentWcc ?? [])],
      sponsors: (p.sponsors ?? t.sponsors)?.map((d) => ({ ...d })),
    };
  });
}

function packDb(opts: {
  stockId: StockDbId;
  teams: Team[];
  drivers: Driver[];
  initialTeamIds: string[];
  initialTrackIds: string[];
  rules?: WorldRules;
}): GameDatabase {
  const meta = stockPack(opts.stockId);
  const catalog = cloneSponsors(STOCK_SPONSORS);
  const teams = applyDefaultDeals(mergeMissingTeams(opts.teams), catalog, opts.stockId);
  const tracks = TRACK_POOL.map((r) => hydrateTrack(r));
  return {
    version: SAVE_VERSION,
    teams,
    drivers: opts.drivers.map((d) => liftPotential({ ...d })),
    tracks,
    initialTeamIds: opts.initialTeamIds.filter((id) => teams.some((t) => t.id === id)),
    initialTrackIds: opts.initialTrackIds.filter((id) => tracks.some((t) => t.id === id)),
    rules: opts.rules ?? stockRules(),
    stockId: meta.id,
    packVersion: meta.version,
    packName: meta.name,
    startYear: meta.startYear,
    historicalTransitions: false,
    supportsHistorical: meta.retro,
    sponsors: catalog,
    scheduledChanges: defaultScheduledChanges(opts.stockId),
    scheduledChangesEnabled: true,
    allowExtraOnScheduled: false,
  };
}

function originalTeams(): Team[] {
  return [...TEAMS_2026.map(asGrid), ...FUTURE_TEAMS.map(asFuture)];
}

export function mergeMissingTeams(teams: Team[]): Team[] {
  const have = new Set(teams.map((t) => t.id));
  const extra: Team[] = [];
  for (const t of originalTeams()) {
    if (!have.has(t.id)) extra.push({ ...t, active: false, car: { ...t.car }, academy: [...t.academy], recentWcc: [] });
  }
  return [...teams, ...extra];
}

function original2026(): GameDatabase {
  return packDb({
    stockId: "2026-original",
    teams: originalTeams(),
    drivers: DRIVERS_2026.map((d) => ({ ...d })),
    initialTeamIds: TEAMS_2026.map((t) => t.id),
    initialTrackIds: CALENDAR.map((r) => r.id),
  });
}

function updated2026(): GameDatabase {
  const teams = patchTeams(originalTeams(), {
    mercedes: {
      prestige: 96,
      budget: 192,
      factory: 10,
      car: { chassis: 90, aero: 89, pu: 90, reliability: 88 },
      morale: 90,
      brief: "Coche de referencia 2026. Antonelli lidera el mundial; Russell sostiene el doble frente.",
      challenge: 1,
    },
    ferrari: {
      prestige: 92,
      budget: 180,
      factory: 8,
      car: { chassis: 86, aero: 85, pu: 84, reliability: 82 },
      morale: 80,
      brief: "Hamilton ganó en Barcelona. Segunda fuerza, a un salto de Mercedes.",
      challenge: 2,
    },
    mclaren: {
      prestige: 88,
      budget: 176,
      factory: 9,
      car: { chassis: 82, aero: 83, pu: 84, reliability: 84 },
      morale: 72,
      brief: "Campeones vigentes, pero el reglamento nuevo les sentó peor. Siguen en el grupo de cabeza.",
      challenge: 2,
    },
    redbull: {
      prestige: 86,
      budget: 170,
      factory: 8,
      car: { chassis: 80, aero: 80, pu: 78, reliability: 74 },
      morale: 68,
      brief: "Verstappen sin victorias. El Ford nuevo no acompaña el chasis.",
      challenge: 3,
    },
    rb: {
      prestige: 72,
      budget: 118,
      factory: 6,
      car: { chassis: 76, aero: 75, pu: 77, reliability: 74 },
      morale: 78,
      brief: "Lawson y Lindblad suman. Mejor satélite de lo previsto.",
      challenge: 3,
    },
    alpine: {
      prestige: 70,
      budget: 114,
      factory: 6,
      car: { chassis: 74, aero: 73, pu: 84, reliability: 76 },
      morale: 74,
      brief: "Gasly y Colapinto en puntos con regularidad. El Mercedes les dio aire.",
      challenge: 3,
    },
    haas: {
      prestige: 62,
      budget: 98,
      factory: 5,
      car: { chassis: 70, aero: 69, pu: 82, reliability: 73 },
      morale: 70,
      brief: "Bearman suma más que Ocon. Techo de cliente, ritmo de media tabla baja.",
      challenge: 4,
    },
    audi: {
      prestige: 70,
      budget: 152,
      factory: 6,
      car: { chassis: 67, aero: 66, pu: 78, reliability: 70 },
      morale: 64,
      brief: "Primer año oficial más duro de lo prometido. Bortoleto saca más que Hülkenberg.",
      challenge: 4,
    },
    williams: {
      prestige: 64,
      budget: 108,
      factory: 5,
      car: { chassis: 68, aero: 67, pu: 82, reliability: 74 },
      morale: 62,
      brief: "Albon y Sainz, lejos del salto que se esperaba. El coche no acompaña.",
      challenge: 4,
    },
    aston: {
      prestige: 66,
      budget: 138,
      factory: 7,
      car: { chassis: 64, aero: 64, pu: 80, reliability: 70 },
      morale: 54,
      brief: "El Honda no alcanzó. Alonso sobrevive; Stroll no suma.",
      challenge: 5,
    },
    cadillac: {
      prestige: 52,
      budget: 128,
      factory: 4,
      car: { chassis: 62, aero: 61, pu: 80, reliability: 64 },
      morale: 60,
      brief: "Debut sin puntos. Pérez y Bottas ponen el coche en pista, nada más.",
      challenge: 5,
    },
  });

  const drivers = patchDrivers(DRIVERS_2026, {
    antonelli: {
      pace: 94,
      racecraft: 88,
      wet: 84,
      consistency: 86,
      potential: 99,
      reputation: 92,
      salaryDemand: 12,
      morale: 92,
      careerWins: 8,
      contractYears: 2,
    },
    russell: {
      pace: 92,
      racecraft: 88,
      wet: 84,
      consistency: 90,
      reputation: 90,
      salaryDemand: 18,
      morale: 84,
      careerWins: 5,
      contractYears: 2,
    },
    hamilton: {
      pace: 90,
      racecraft: 94,
      wet: 96,
      consistency: 88,
      potential: 99,
      reputation: 99,
      morale: 80,
      careerWins: 106,
      contractYears: 2,
    },
    norris: {
      pace: 92,
      racecraft: 88,
      wet: 86,
      consistency: 88,
      reputation: 93,
      morale: 74,
      careerWins: 14,
      contractYears: 5,
    },
    leclerc: {
      pace: 91,
      racecraft: 88,
      wet: 82,
      consistency: 84,
      reputation: 90,
      morale: 72,
      contractYears: 5,
    },
    verstappen: {
      pace: 90,
      racecraft: 94,
      wet: 92,
      consistency: 88,
      reputation: 96,
      morale: 64,
      careerWins: 60,
      contractYears: 5,
    },
    piastri: {
      pace: 88,
      racecraft: 86,
      wet: 82,
      consistency: 88,
      reputation: 86,
      morale: 70,
      careerWins: 6,
      contractYears: 3,
    },
    hadjar: {
      pace: 85,
      racecraft: 82,
      wet: 80,
      consistency: 80,
      reputation: 78,
      morale: 82,
      contractYears: 1,
    },
    lawson: {
      pace: 83,
      racecraft: 84,
      wet: 81,
      consistency: 82,
      reputation: 74,
      morale: 80,
      contractYears: 1,
    },
    gasly: {
      pace: 83,
      racecraft: 85,
      wet: 81,
      consistency: 84,
      reputation: 80,
      morale: 76,
      contractYears: 3,
    },
    lindblad: {
      pace: 81,
      racecraft: 78,
      wet: 76,
      consistency: 76,
      reputation: 70,
      morale: 84,
      contractYears: 1,
    },
    colapinto: {
      pace: 81,
      racecraft: 80,
      wet: 78,
      consistency: 78,
      reputation: 72,
      morale: 82,
      contractYears: 2,
    },
    bearman: {
      pace: 82,
      racecraft: 80,
      wet: 77,
      consistency: 78,
      reputation: 72,
      contractYears: 1,
    },
    bortoleto: {
      pace: 80,
      racecraft: 78,
      wet: 76,
      consistency: 78,
      reputation: 68,
      morale: 80,
      contractYears: 2,
    },
    hulkenberg: {
      pace: 79,
      racecraft: 82,
      wet: 80,
      consistency: 84,
      reputation: 72,
      morale: 62,
      contractYears: 2,
    },
    sainz: {
      pace: 82,
      racecraft: 86,
      wet: 82,
      consistency: 84,
      reputation: 80,
      morale: 64,
      contractYears: 3,
    },
    albon: {
      pace: 80,
      racecraft: 82,
      wet: 78,
      consistency: 84,
      reputation: 76,
      morale: 66,
      contractYears: 2,
    },
    ocon: {
      pace: 79,
      racecraft: 82,
      wet: 78,
      consistency: 84,
      reputation: 72,
      morale: 64,
      contractYears: 1,
    },
    alonso: {
      pace: 80,
      racecraft: 94,
      wet: 90,
      consistency: 88,
      potential: 97,
      reputation: 94,
      morale: 58,
      contractYears: 1,
    },
    stroll: {
      pace: 72,
      racecraft: 70,
      wet: 68,
      consistency: 70,
      reputation: 54,
      morale: 50,
      contractYears: 1,
    },
    perez: {
      pace: 76,
      racecraft: 84,
      wet: 80,
      consistency: 82,
      reputation: 74,
      morale: 58,
      contractYears: 2,
    },
    bottas: {
      pace: 78,
      racecraft: 78,
      wet: 76,
      consistency: 86,
      reputation: 72,
      morale: 60,
      contractYears: 2,
    },
  });

  return packDb({
    stockId: "2026-updated",
    teams,
    drivers,
    initialTeamIds: TEAMS_2026.map((t) => t.id),
    initialTrackIds: CALENDAR.map((r) => r.id),
  });
}

function season2025(): GameDatabase {
  const teams = originalTeams().map((t) => {
    if (t.id === "sauber") {
      return { ...SAUBER_2025, car: { ...SAUBER_2025.car }, academy: [...SAUBER_2025.academy], recentWcc: [] };
    }
    if (t.id === "audi" || t.id === "cadillac") {
      return { ...t, active: false, origin: t.origin ?? "newcomer" };
    }
    return { ...t, active: TEAMS_2026.some((g) => g.id === t.id && g.id !== "audi" && g.id !== "cadillac") };
  });
  const gridIds = [
    "mclaren",
    "mercedes",
    "ferrari",
    "redbull",
    "williams",
    "aston",
    "rb",
    "haas",
    "alpine",
    "sauber",
  ];
  const teamsOnGrid = teams.map((t) => ({ ...t, active: gridIds.includes(t.id) }));

  const drivers = patchDrivers(DRIVERS_2026, {
    norris: { number: 4, championships: 0, careerWins: 8, teamId: "mclaren", status: "f1", contractYears: 3, salary: 24 },
    piastri: { teamId: "mclaren", status: "f1", contractYears: 2 },
    leclerc: { teamId: "ferrari", status: "f1" },
    hamilton: { teamId: "ferrari", status: "f1", contractYears: 2 },
    verstappen: { number: 1, teamId: "redbull", status: "f1", championships: 4, careerWins: 63 },
    lawson: { teamId: "redbull", status: "f1", contractYears: 1, salary: 2.2, morale: 76 },
    hadjar: { teamId: "rb", status: "f1", contractYears: 1 },
    tsunoda: { teamId: "rb", status: "f1", contractYears: 1, salary: 3.5, morale: 74 },
    russell: { teamId: "mercedes", status: "f1" },
    antonelli: { teamId: "mercedes", status: "f1", pace: 84, racecraft: 78, reputation: 72, morale: 82 },
    alonso: { teamId: "aston", status: "f1" },
    stroll: { teamId: "aston", status: "f1" },
    gasly: { teamId: "alpine", status: "f1" },
    doohan: { teamId: "alpine", status: "f1", contractYears: 1, salary: 1.4, morale: 76 },
    colapinto: { teamId: "alpine", status: "reserve", contractYears: 1, salary: 0.8, morale: 78 },
    albon: { teamId: "williams", status: "f1" },
    sainz: { teamId: "williams", status: "f1" },
    ocon: { teamId: "haas", status: "f1" },
    bearman: { teamId: "haas", status: "f1" },
    hulkenberg: { teamId: "sauber", status: "f1", contractYears: 1, salary: 5 },
    bortoleto: { teamId: "sauber", status: "f1", contractYears: 2, salary: 1.6 },
    lindblad: { teamId: "rb", status: "f2", contractYears: 0, salary: 0 },
    perez: { teamId: null, status: "free", contractYears: 0, salary: 0, morale: 62 },
    bottas: { teamId: null, status: "free", contractYears: 0, salary: 0, morale: 64 },
    zhou: { teamId: "sauber", status: "reserve", contractYears: 1, salary: 1.0 },
    herta: { teamId: null, status: "free", contractYears: 0, salary: 0 },
  });

  return packDb({
    stockId: "2025",
    teams: teamsOnGrid,
    drivers,
    initialTeamIds: gridIds,
    initialTrackIds: CALENDAR_2025_IDS,
  });
}

const CACHE: Partial<Record<StockDbId, GameDatabase>> = {};

export function stockDatabase(id: StockDbId = "2026-original"): GameDatabase {
  const hit = CACHE[id];
  if (hit) return clonePack(hit);
  const built = id === "2026-updated" ? updated2026() : id === "2025" ? season2025() : original2026();
  CACHE[id] = built;
  return clonePack(built);
}

export function clonePack(db: GameDatabase): GameDatabase {
  return {
    version: db.version,
    teams: db.teams.map((t) => ({
      ...t,
      car: { ...t.car },
      academy: [...t.academy],
      recentWcc: [...(t.recentWcc ?? [])],
      sponsors: t.sponsors?.map((d) => ({ ...d })),
    })),
    drivers: db.drivers.map((d) => ({ ...d })),
    tracks: db.tracks.map((r) => ({ ...r })),
    initialTeamIds: [...db.initialTeamIds],
    initialTrackIds: [...db.initialTrackIds],
    rules: { ...db.rules, pointsTable: [...db.rules.pointsTable] },
    stockId: db.stockId,
    packVersion: db.packVersion,
    packName: db.packName,
    startYear: db.startYear,
    historicalTransitions: Boolean(db.historicalTransitions),
    supportsHistorical: Boolean(db.supportsHistorical),
    sponsors: cloneSponsors(db.sponsors),
    scheduledChanges: Array.isArray(db.scheduledChanges)
      ? cloneScheduled(db.scheduledChanges)
      : defaultScheduledChanges(db.stockId),
    scheduledChangesEnabled: db.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(db.allowExtraOnScheduled),
  };
}

export type HistoricalEvent = {
  year: number;
  rebrands?: { fromId: string; toId: string; note: string }[];
  join?: { id: string; note: string }[];
  leave?: { id: string; note: string }[];
  calendarAdd?: string[];
  calendarRemove?: string[];
};

export const HISTORICAL_EVENTS: HistoricalEvent[] = [
  {
    year: 2026,
    rebrands: [{ fromId: "sauber", toId: "audi", note: "Kick Sauber se convierte en Audi. Hinwil estrena obra oficial." }],
    join: [{ id: "cadillac", note: "Cadillac entra en la parrilla como undécimo equipo." }],
    calendarRemove: ["imo", "sau"],
    calendarAdd: ["esp"],
  },
];

export function eventsForYear(year: number): HistoricalEvent | undefined {
  return HISTORICAL_EVENTS.find((e) => e.year === year);
}

export { START_YEAR };
