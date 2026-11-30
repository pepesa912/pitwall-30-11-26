import { hydrateTrack, TRACK_POOL, mdToDoy, dateFromSlot, applyCalendarCountryNames } from "./data";
import { closeTeamStint, handoverTeam, openTeamStint } from "./format";
import type {
  Driver,
  GameDatabase,
  GameWorld,
  RaceWeekend,
  ScheduledChange,
  StockDbId,
  Team,
} from "./types";

function clamp(n: number, min = 0, max = 99) {
  return Math.max(min, Math.min(max, n));
}

function codeFromName(name: string) {
  const parts = name.toUpperCase().split(" ").filter(Boolean);
  const last = parts[parts.length - 1] ?? "XXX";
  return last.replace(/[^A-Z]/g, "").slice(0, 3).padEnd(3, "X");
}

function sortCalendar(races: RaceWeekend[]): RaceWeekend[] {
  return applyCalendarCountryNames(
    [...races].sort((a, b) => {
      const da = mdToDoy(a.month ?? dateFromSlot(a.slot).month, a.day ?? dateFromSlot(a.slot).day);
      const db = mdToDoy(b.month ?? dateFromSlot(b.slot).month, b.day ?? dateFromSlot(b.slot).day);
      return da - db || (a.slot ?? 0) - (b.slot ?? 0) || a.name.localeCompare(b.name, "es");
    }),
  );
}

/** Official 2027 F1 calendar: 24 GPs. Portugal + Turkey in; Zandvoort out; Barcelona rotates with Spa. */
export const CAL_2027_IDS = [
  "bhr",
  "sau",
  "aus",
  "jpn",
  "chn",
  "mia",
  "can",
  "mon",
  "por",
  "gbr",
  "aut",
  "bel",
  "hun",
  "ita",
  "esp",
  "aze",
  "tur",
  "sin",
  "usa",
  "mex",
  "sap",
  "lvg",
  "qat",
  "abu",
];

const DATES_2027: Record<string, { month: number; day: number }> = {
  bhr: { month: 3, day: 14 },
  sau: { month: 3, day: 21 },
  aus: { month: 4, day: 4 },
  jpn: { month: 4, day: 11 },
  chn: { month: 4, day: 18 },
  mia: { month: 5, day: 2 },
  can: { month: 5, day: 23 },
  mon: { month: 6, day: 6 },
  por: { month: 6, day: 20 },
  gbr: { month: 7, day: 4 },
  aut: { month: 7, day: 11 },
  bel: { month: 7, day: 25 },
  hun: { month: 8, day: 1 },
  ita: { month: 9, day: 5 },
  esp: { month: 9, day: 12 },
  aze: { month: 9, day: 26 },
  tur: { month: 10, day: 3 },
  sin: { month: 10, day: 10 },
  usa: { month: 10, day: 24 },
  mex: { month: 10, day: 31 },
  sap: { month: 11, day: 7 },
  lvg: { month: 11, day: 20 },
  qat: { month: 12, day: 5 },
  abu: { month: 12, day: 12 },
};

function cal2027(): ScheduledChange {
  return {
    id: "cal-2027",
    year: 2027,
    enabled: true,
    calendarSet: [...CAL_2027_IDS],
    calendarAdd: ["por", "tur", "sau"],
    calendarRemove: ["bcn", "ned"],
  };
}

function rotationBelBcn(): ScheduledChange {
  return {
    id: "rot-bel-bcn",
    year: 2027,
    enabled: true,
    rotations: [{ trackA: "bel", trackB: "bcn", aOnOdd: true, fromYear: 2027, untilYear: 2032 }],
  };
}

export function defaultScheduledChanges(stockId: StockDbId | string | undefined): ScheduledChange[] {
  if (stockId === "2025") {
    return [
      {
        id: "grid-2026",
        year: 2026,
        enabled: true,
        rebrands: [
          {
            fromId: "sauber",
            toId: "audi",
            note: "Sauber se convierte en Audi. Hinwil estrena obra oficial con la misma fábrica, el mismo coche y los mismos pilotos.",
          },
        ],
        join: [{ id: "cadillac", note: "Cadillac entra en la parrilla como undécimo equipo." }],
        calendarRemove: ["imo", "sau"],
        calendarAdd: ["esp"],
      },
      cal2027(),
      rotationBelBcn(),
    ];
  }
  return [cal2027(), rotationBelBcn()];
}

export function cloneScheduled(list: ScheduledChange[] | undefined | null): ScheduledChange[] {
  return (list ?? []).map((e) => ({
    ...e,
    enabled: e.enabled !== false,
    rebrands: e.rebrands?.map((r) => ({ ...r })),
    join: e.join?.map((j) => ({ ...j })),
    leave: e.leave?.map((l) => ({ ...l })),
    calendarAdd: e.calendarAdd ? [...e.calendarAdd] : undefined,
    calendarRemove: e.calendarRemove ? [...e.calendarRemove] : undefined,
    calendarSet: e.calendarSet ? [...e.calendarSet] : undefined,
    addDrivers: e.addDrivers?.map((d) => ({ ...d })),
    rotations: e.rotations?.map((r) => ({ ...r })),
  }));
}

export function rebrandNote(fromName: string, toName: string) {
  return `${fromName} se convierte en ${toName}.`;
}

export function joinNote(name: string) {
  return `${name} entra en la parrilla.`;
}

export function leaveNote(name: string) {
  return `${name} no inscribe.`;
}

function filledNote(raw: string | undefined, fallback: string) {
  const text = (raw ?? "").trim();
  return text || fallback;
}

export function blankScheduled(year: number): ScheduledChange {
  return {
    id: `sc-${Math.random().toString(36).slice(2, 8)}`,
    year,
    enabled: true,
  };
}

export function resolvedScheduled(w: {
  scheduledChanges?: ScheduledChange[] | null;
  scheduledChangesEnabled?: boolean;
  stockId?: StockDbId | string;
}): ScheduledChange[] {
  if (w.scheduledChangesEnabled === false) return [];
  const list = w.scheduledChanges;
  if (Array.isArray(list)) return list;
  return defaultScheduledChanges(w.stockId);
}

export function eventsForYear(list: ScheduledChange[] | undefined, year: number): ScheduledChange[] {
  return (list ?? []).filter((e) => e.enabled !== false && e.year === year);
}

function rotationActive(r: { fromYear: number; untilYear?: number }, year: number) {
  if (year < r.fromYear) return false;
  if (r.untilYear != null && year > r.untilYear) return false;
  return true;
}

export function rotationsForYear(list: ScheduledChange[] | undefined, year: number) {
  const out: { trackA: string; trackB: string; aOnOdd: boolean; fromYear: number; untilYear?: number }[] = [];
  for (const e of list ?? []) {
    if (e.enabled === false) continue;
    for (const r of e.rotations ?? []) {
      if (rotationActive(r, year)) out.push(r);
    }
  }
  return out;
}

export function isScheduledYear(list: ScheduledChange[] | undefined, year: number): boolean {
  if (eventsForYear(list, year).length > 0) return true;
  return rotationsForYear(list, year).length > 0;
}

export function upcomingScheduled(list: ScheduledChange[] | undefined, fromYear: number, limit = 4) {
  return [...(list ?? [])]
    .filter((e) => e.enabled !== false && e.year >= fromYear)
    .sort((a, b) => a.year - b.year || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export function changeHeadline(e: ScheduledChange, teams: Team[], tracks: { id: string; name: string }[]): string {
  const bits: string[] = [];
  for (const rb of e.rebrands ?? []) {
    const from = teams.find((t) => t.id === rb.fromId)?.name ?? rb.fromId;
    const to = teams.find((t) => t.id === rb.toId)?.name ?? rb.toId;
    bits.push(`${from} → ${to}`);
  }
  for (const j of e.join ?? []) {
    bits.push(`entra ${teams.find((t) => t.id === j.id)?.name ?? j.id}`);
  }
  for (const l of e.leave ?? []) {
    bits.push(`sale ${teams.find((t) => t.id === l.id)?.name ?? l.id}`);
  }
  if (e.calendarSet?.length) {
    bits.push(`calendario ${e.calendarSet.length} GP`);
  }
  for (const id of e.calendarAdd ?? []) {
    bits.push(`+ ${tracks.find((t) => t.id === id)?.name ?? id}`);
  }
  for (const id of e.calendarRemove ?? []) {
    bits.push(`− ${tracks.find((t) => t.id === id)?.name ?? id}`);
  }
  for (const d of e.addDrivers ?? []) {
    bits.push(`piloto ${d.name}`);
  }
  for (const r of e.rotations ?? []) {
    const a = tracks.find((t) => t.id === r.trackA)?.name ?? r.trackA;
    const b = tracks.find((t) => t.id === r.trackB)?.name ?? r.trackB;
    const until = r.untilYear ? ` hasta ${r.untilYear}` : "";
    bits.push(`rota ${a}/${b}${until}`);
  }
  return bits.length ? bits.join(" · ") : "Sin acciones";
}

export type ScheduleNotes = { text: string; tone: "good" | "bad" | "neutral"; kind: "team" | "calendar" | "career" }[];

export function applyScheduledChanges(
  w: GameWorld,
  year: number,
): {
  teams: Team[];
  drivers: Driver[];
  calendar: RaceWeekend[];
  playerTeamId: string;
  managerFree: boolean;
  notes: ScheduleNotes;
  applied: boolean;
  hadYearEvents: boolean;
} {
  const list = resolvedScheduled(w);
  const yearEvents = eventsForYear(list, year);
  const rotations = rotationsForYear(list, year);
  const hadYearEvents = yearEvents.length > 0;
  const applied = hadYearEvents || rotations.length > 0;
  let teams: Team[] = w.teams.map((t) => ({
    ...t,
    car: { ...t.car },
    academy: [...t.academy],
    recentWcc: [...(t.recentWcc ?? [])],
    sponsors: t.sponsors?.map((d) => ({ ...d })),
  }));
  let drivers = w.drivers.map((d) => ({ ...d }));
  let calendar = (w.calendar?.length ? w.calendar : []).map((r) => ({ ...r }));
  let playerTeamId = w.playerTeamId;
  let managerFree = Boolean(w.managerFree);
  const notes: ScheduleNotes = [];
  const pool = (w.trackPool?.length ? w.trackPool : TRACK_POOL).map((r) => hydrateTrack(r));

  const replaceTeam = (fromId: string, toId: string, note: string) => {
    const from = teams.find((t) => t.id === fromId);
    const to = teams.find((t) => t.id === toId);
    if (!from || !to) return;
    if (!from.active || to.active) return;
    const handed = handoverTeam(teams, drivers, fromId, toId, year, 12);
    if (!handed) return;
    teams = handed.teams;
    drivers = handed.drivers;
    if (playerTeamId === fromId) {
      playerTeamId = toId;
      managerFree = false;
    }
    notes.push({ text: filledNote(note, rebrandNote(from.name, to.name)), tone: "neutral", kind: "team" });
  };

  for (const ev of yearEvents) {
    for (const rb of ev.rebrands ?? []) replaceTeam(rb.fromId, rb.toId, rb.note);
    for (const j of ev.join ?? []) {
      const team = teams.find((t) => t.id === j.id);
      if (!team || team.active) continue;
      const text = filledNote(j.note, joinNote(team.name));
      teams = teams.map((t) =>
        t.id === j.id ? openTeamStint({ ...t, consecutiveLast: 0, morale: clamp(t.morale + 6, 20, 99) }, year) : t,
      );
      notes.push({ text, tone: "good", kind: "team" });
    }
    for (const l of ev.leave ?? []) {
      const team = teams.find((t) => t.id === l.id);
      if (!team || !team.active) continue;
      const text = filledNote(l.note, leaveNote(team.name));
      teams = teams.map((t) => (t.id === l.id ? closeTeamStint(t, year, year + 8) : t));
      drivers = drivers.map((d) =>
        d.teamId === l.id && (d.status === "f1" || d.status === "reserve")
          ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 }
          : d,
      );
      if (playerTeamId === l.id) {
        playerTeamId = "";
        managerFree = true;
      }
      notes.push({ text, tone: "bad", kind: "team" });
    }
    if (ev.calendarSet?.length) {
      const nextCal: RaceWeekend[] = [];
      for (let i = 0; i < ev.calendarSet.length; i++) {
        const id = ev.calendarSet[i]!;
        const found = pool.find((r) => r.id === id) ?? calendar.find((r) => r.id === id);
        if (!found) continue;
        const dated = year === 2027 ? DATES_2027[id] : undefined;
        nextCal.push(
          hydrateTrack({
            ...found,
            slot: i + 1,
            month: dated?.month ?? found.month,
            day: dated?.day ?? found.day,
          }),
        );
      }
      if (nextCal.length) {
        const before = new Set(calendar.map((r) => r.id));
        const after = new Set(nextCal.map((r) => r.id));
        const added = nextCal.filter((r) => !before.has(r.id)).map((r) => r.name);
        const removed = calendar.filter((r) => !after.has(r.id)).map((r) => r.name);
        calendar = nextCal;
        const bits: string[] = [];
        if (added.length) bits.push(`entran ${added.join(", ")}`);
        if (removed.length) bits.push(`salen ${removed.join(", ")}`);
        notes.push({
          text: bits.length
            ? `Calendario ${year}: ${bits.join("; ")}.`
            : `La FIA confirma el calendario ${year}: ${calendar.length} grandes premios.`,
          tone: "neutral",
          kind: "calendar",
        });
      }
    } else if ((ev.calendarRemove ?? []).length || (ev.calendarAdd ?? []).length) {
      const removed = (ev.calendarRemove ?? [])
        .map((id) => calendar.find((r) => r.id === id)?.name ?? pool.find((r) => r.id === id)?.name ?? id)
        .filter(Boolean);
      const addedNames: string[] = [];
      let nextCal = calendar.filter((r) => !(ev.calendarRemove ?? []).includes(r.id));
      for (const id of ev.calendarAdd ?? []) {
        if (nextCal.some((r) => r.id === id)) continue;
        const found = pool.find((r) => r.id === id);
        if (found) {
          nextCal.push({ ...found });
          addedNames.push(found.name);
        }
      }
      calendar = nextCal;
      const bits: string[] = [];
      if (addedNames.length) bits.push(`entran ${addedNames.join(", ")}`);
      if (removed.length) bits.push(`salen ${removed.join(", ")}`);
      if (bits.length) {
        notes.push({
          text: `Calendario ${year}: ${bits.join("; ")}.`,
          tone: "neutral",
          kind: "calendar",
        });
      }
    }
    for (const pd of ev.addDrivers ?? []) {
      const name = pd.name.trim().replace(/\s+/g, " ");
      if (name.length < 2) continue;
      if (drivers.some((d) => d.name.toLowerCase() === name.toLowerCase())) continue;
      const drv: Driver = {
        id: `drv-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 18)}-${year}`,
        name: name.slice(0, 40),
        code: codeFromName(name),
        number: 40 + (drivers.length % 50),
        nationality: (pd.nationality || "INT").slice(0, 3).toUpperCase(),
        birthYear: year - Math.max(16, Math.min(28, Math.round(pd.age))),
        pace: clamp(pd.potential - 14, 62, 88),
        racecraft: clamp(pd.potential - 16, 60, 86),
        wet: clamp(pd.potential - 18, 58, 84),
        development: clamp(86 + (pd.potential - 86) * 0.3, 70, 96),
        consistency: clamp(pd.potential - 18, 60, 84),
        potential: clamp(pd.potential, 70, 99),
        reputation: 52,
        salaryDemand: 1.1,
        status: "f2",
        teamId: null,
        contractYears: 0,
        salary: 0,
        morale: 80,
        careerWins: 0,
        championships: 0,
        generated: true,
      };
      drivers = [...drivers, drv];
      notes.push({
        text: `${drv.name} entra en el radar de la cantera (${drv.nationality}, potencial ${drv.potential}).`,
        tone: "good",
        kind: "career",
      });
    }
  }

  for (const rot of rotations) {
    const odd = year % 2 === 1;
    const keep = odd === rot.aOnOdd ? rot.trackA : rot.trackB;
    const drop = keep === rot.trackA ? rot.trackB : rot.trackA;
    const keepMeta = pool.find((r) => r.id === keep);
    const dropRow = calendar.find((r) => r.id === drop);
    const dropMeta = dropRow ?? pool.find((r) => r.id === drop);
    const hadKeep = calendar.some((r) => r.id === keep);
    const hadDrop = Boolean(dropRow);
    calendar = calendar.filter((r) => r.id !== drop);
    if (!calendar.some((r) => r.id === keep) && keepMeta) {
      calendar.push(
        hydrateTrack({
          ...keepMeta,
          slot: dropRow?.slot ?? keepMeta.slot,
          month: dropRow?.month ?? keepMeta.month,
          day: dropRow?.day ?? keepMeta.day,
        }),
      );
    }
    if (hadDrop || !hadKeep) {
      notes.push({
        text: `Rotación de circuitos: entra ${keepMeta?.name ?? keep}, sale ${dropMeta?.name ?? drop}.`,
        tone: "neutral",
        kind: "calendar",
      });
    }
  }

  calendar = sortCalendar(calendar);

  return { teams, drivers, calendar, playerTeamId, managerFree, notes, applied, hadYearEvents };
}

export function applyScheduledRange(
  w: GameWorld,
  fromYear: number,
  toYear: number,
): ReturnType<typeof applyScheduledChanges> {
  const start = Math.min(fromYear, toYear);
  const end = Math.max(fromYear, toYear);
  let cur: GameWorld = w;
  let notes: ScheduleNotes = [];
  let applied = false;
  let hadYearEvents = false;
  let teams = w.teams;
  let drivers = w.drivers;
  let calendar = w.calendar;
  let playerTeamId = w.playerTeamId;
  let managerFree = Boolean(w.managerFree);
  for (let y = start; y <= end; y++) {
    const step = applyScheduledChanges(cur, y);
    teams = step.teams;
    drivers = step.drivers;
    calendar = step.calendar;
    playerTeamId = step.playerTeamId;
    managerFree = step.managerFree;
    if (step.applied) applied = true;
    if (step.hadYearEvents) hadYearEvents = true;
    if (y === toYear) notes = [...notes, ...step.notes];
    cur = {
      ...cur,
      teams,
      drivers,
      calendar,
      playerTeamId,
      managerFree,
    };
  }
  return { teams, drivers, calendar, playerTeamId, managerFree, notes, applied, hadYearEvents };
}

export function scheduledFromDb(db: GameDatabase): ScheduledChange[] {
  if (Array.isArray(db.scheduledChanges)) return cloneScheduled(db.scheduledChanges);
  return defaultScheduledChanges(db.stockId);
}
