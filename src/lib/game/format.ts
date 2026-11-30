import { teamDisplayName as sponsoredName } from "./sponsors";
import { readPrefs } from "./prefs";
import type { CarStats, ClassificationRow, Driver, RaceResult, RaceWeekend, SeasonLog, Sponsor, Team, TeamSeasonLook, TrackKind, WccRow, WdcRow } from "./types";

export const MAX_RESERVES = 2;

export function clamp(n: number, min = 0, max = 99) {
  return Math.max(min, Math.min(max, n));
}

export function overall(d: Driver) {
  return Math.round(
    d.pace * 0.4 +
      d.racecraft * 0.25 +
      d.consistency * 0.2 +
      d.wet * 0.1 +
      d.development * 0.05,
  );
}

export function carOverall(c: CarStats) {
  return Math.round(c.chassis * 0.3 + c.aero * 0.3 + c.pu * 0.25 + c.reliability * 0.15);
}

export function age(d: Driver, year: number) {
  return year - d.birthYear;
}

export function money(n: number) {
  const v = Math.round(n * 10) / 10;
  if (Math.abs(v) >= 10) return `${Math.round(v)} M€`;
  return `${v.toFixed(1)} M€`;
}

export function posLabel(n: number) {
  return `P${n}`;
}

export function initials(name: string) {
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function teamById(teams: Team[], id: string) {
  return teams.find((t) => t.id === id);
}

export function driverById(drivers: Driver[], id: string) {
  return drivers.find((d) => d.id === id);
}

export function teamDrivers(drivers: Driver[], teamId: string) {
  return drivers
    .filter((d) => d.teamId === teamId && d.status === "f1")
    .sort((a, b) => b.reputation - a.reputation);
}

export function teamReserves(drivers: Driver[], teamId: string): Driver[] {
  return drivers
    .filter((d) => d.teamId === teamId && d.status === "reserve")
    .sort((a, b) => b.reputation - a.reputation)
    .slice(0, MAX_RESERVES);
}

export function reserveFreedOnTitularSign(reserves: Driver[], incomingId?: string): Driver | undefined {
  const pool = reserves.filter((d) => d.id !== incomingId);
  if (pool.length < MAX_RESERVES) return undefined;
  return [...pool].sort((a, b) => overall(a) - overall(b) || a.name.localeCompare(b.name, "es"))[0];
}

export function teamReserve(drivers: Driver[], teamId: string) {
  return teamReserves(drivers, teamId)[0] ?? null;
}

export function teamRoster(drivers: Driver[], teamId: string): Driver[] {
  return [...teamDrivers(drivers, teamId), ...teamReserves(drivers, teamId)];
}

export function openSeats(drivers: Driver[], teamId: string) {
  return Math.max(0, 2 - teamDrivers(drivers, teamId).length);
}

export function openReserveSeat(drivers: Driver[], teamId: string) {
  return Math.max(0, MAX_RESERVES - teamReserves(drivers, teamId).length);
}

export function showsRaceNumber(d: Driver) {
  return d.status === "f1" || d.status === "reserve";
}

export function numberLabel(d: Driver) {
  return showsRaceNumber(d) ? `#${d.number}` : "";
}

export function liftPotential(d: Driver): Driver {
  const ovr = overall(d);
  if (ovr <= d.potential) return d;
  return { ...d, potential: Math.min(99, ovr) };
}

export function teamName(team: Team, catalog?: Sponsor[], show?: boolean) {
  const visible = show ?? (typeof window !== "undefined" ? readPrefs().showSponsors !== false : true);
  return sponsoredName(team, catalog, visible);
}

const ENGINE_BEFORE = /(?:motor|unidad|pu|cliente|propulsor|motores)\s+$/i;

function escapeReg(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Swap plain team names and sponsored names in free text (news, pitches). */
export function dressNames(text: string, teams: Team[], catalog?: Sponsor[], show?: boolean) {
  const visible = show ?? (typeof window !== "undefined" ? readPrefs().showSponsors !== false : true);
  if (!text) return text;
  const pairs = teams
    .map((t) => {
      const plain = t.name?.trim();
      if (!plain) return null;
      const branded = sponsoredName(t, catalog, true);
      if (!branded || branded === plain) return null;
      return { plain, branded };
    })
    .filter((p): p is { plain: string; branded: string } => Boolean(p));
  if (!pairs.length) return text;

  if (!visible) {
    let out = text;
    const brandedFirst = [...pairs].sort((a, b) => b.branded.length - a.branded.length);
    for (const p of brandedFirst) out = out.split(p.branded).join(p.plain);
    return out;
  }

  let out = text;
  const held: string[] = [];
  const brandedFirst = [...pairs].sort((a, b) => b.branded.length - a.branded.length);
  brandedFirst.forEach((p, i) => {
    if (!out.includes(p.branded)) return;
    const token = `\u0001${i}\u0001`;
    out = out.split(p.branded).join(token);
    held[i] = p.branded;
  });
  const plainFirst = [...pairs].sort((a, b) => b.plain.length - a.plain.length);
  for (const p of plainFirst) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeReg(p.plain)}(?![\\p{L}\\p{N}])`, "gu");
    out = out.replace(re, (match, offset: number, whole: string) => {
      const before = whole.slice(Math.max(0, offset - 28), offset);
      if (ENGINE_BEFORE.test(before)) return match;
      const prefix = p.branded.endsWith(p.plain) ? p.branded.slice(0, -p.plain.length) : "";
      if (prefix && whole.slice(offset - prefix.length, offset) === prefix) return match;
      const suffix = p.branded.startsWith(p.plain + " ") ? p.branded.slice(p.plain.length) : "";
      if (suffix && whole.slice(offset + match.length, offset + match.length + suffix.length) === suffix) return match;
      return p.branded;
    });
  }
  brandedFirst.forEach((_, i) => {
    if (!held[i]) return;
    out = out.split(`\u0001${i}\u0001`).join(held[i]!);
  });
  return out;
}

export function snapshotTeamLooks(teams: Team[], catalog?: Sponsor[]): Record<string, TeamSeasonLook> {
  const out: Record<string, TeamSeasonLook> = {};
  for (const t of teams) {
    out[t.id] = {
      name: t.name,
      brandedName: sponsoredName(t, catalog, true),
      shortName: t.shortName,
      color: t.color,
    };
  }
  return out;
}

export function teamLookAt(
  log: SeasonLog | null | undefined,
  teamId: string,
  teams: Team[],
  catalog?: Sponsor[],
  show?: boolean,
): { name: string; shortName: string; color: string } | undefined {
  const visible = show ?? (typeof window !== "undefined" ? readPrefs().showSponsors !== false : true);
  const snap = log?.teamLooks?.[teamId];
  if (snap) {
    return {
      name: visible ? snap.brandedName || snap.name : snap.name,
      shortName: snap.shortName,
      color: snap.color,
    };
  }
  const t = teams.find((x) => x.id === teamId);
  if (!t) return undefined;
  return {
    name: teamName(t, catalog, visible),
    shortName: t.shortName,
    color: t.color,
  };
}

export function seedTeamStints(teams: Team[], year: number): Team[] {
  return teams.map((t) => {
    if (t.stints && t.stints.length) return t;
    if (t.active) return { ...t, stints: [{ from: t.joinYear || year }] };
    if (t.leaveYear) return { ...t, stints: [{ from: t.joinYear || year, to: t.leaveYear }] };
    return t;
  });
}

export function openTeamStint(team: Team, year: number): Team {
  const stints = (team.stints ?? []).map((s) => ({ ...s }));
  const last = stints[stints.length - 1];
  if (last && last.to == null) return { ...team, stints, joinYear: last.from, leaveYear: undefined, active: true };
  stints.push({ from: year });
  return { ...team, stints, joinYear: year, leaveYear: undefined, active: true };
}

export function closeTeamStint(team: Team, year: number, returnIn?: number): Team {
  const stints = (team.stints ?? []).map((s) => ({ ...s }));
  const last = stints[stints.length - 1];
  if (last && last.to == null) last.to = year;
  else stints.push({ from: team.joinYear || year, to: year });
  return {
    ...team,
    stints,
    active: false,
    leaveYear: year,
    returnYear: returnIn ?? team.returnYear,
  };
}

/** The incoming team takes the outgoing entry: same car, money, factory and drivers. */
export function handoverTeam(
  teams: Team[],
  drivers: Driver[],
  fromId: string,
  toId: string,
  year: number,
  returnIn = 8,
): { teams: Team[]; drivers: Driver[] } | null {
  const from = teams.find((t) => t.id === fromId);
  const to = teams.find((t) => t.id === toId);
  if (!from || !to || from.id === to.id || !from.active || to.active) return null;
  const nextTeams = teams.map((t) => {
    if (t.id === fromId) {
      return closeTeamStint(
        {
          ...t,
          sponsors: [],
          car: {
            chassis: clamp(t.car.chassis - 6),
            aero: clamp(t.car.aero - 6),
            pu: clamp(t.car.pu - 4),
            reliability: clamp(t.car.reliability - 3),
          },
        },
        year,
        year + returnIn,
      );
    }
    if (t.id === toId) {
      return openTeamStint(
        {
          ...t,
          consecutiveLast: from.consecutiveLast,
          recentWcc: [...(from.recentWcc ?? [])],
          car: { ...from.car },
          budget: from.budget,
          factory: from.factory,
          prestige: from.prestige,
          morale: from.morale,
          academy: [...(from.academy ?? [])],
          sponsors: (from.sponsors ?? []).map((d) => ({ ...d })),
          strategy: from.strategy,
          challenge: from.challenge,
          color: t.color,
          baseColor: t.baseColor ?? t.color,
        },
        year,
      );
    }
    return t;
  });
  const nextDrivers = drivers.map((d) => (d.teamId === fromId ? { ...d, teamId: toId } : d));
  return { teams: nextTeams, drivers: nextDrivers };
}

export function formatTeamStints(team: Team): string {
  return formatGridPeriods(gridPeriods(team));
}

/** Años en los que la escudería llegó a correr, agrupados en períodos. */
export function gridPeriods(
  team: Team,
  archive?: SeasonLog[] | null,
  seasonLog?: SeasonLog | null,
): { from: number; to: number }[] {
  const years = new Set<number>();
  const logs = [...(archive ?? [])];
  if (seasonLog && !logs.some((l) => l.year === seasonLog.year)) logs.push(seasonLog);
  for (const log of logs) {
    if ((log.wcc ?? []).some((r) => r.teamId === team.id)) years.add(log.year);
  }
  if (!years.size) {
    for (const s of team.stints ?? []) {
      if (s.to == null || s.to <= s.from) continue;
      for (let y = s.from; y < s.to; y++) years.add(y);
    }
    if (!years.size && team.leaveYear && team.joinYear && team.leaveYear > team.joinYear) {
      for (let y = team.joinYear; y < team.leaveYear; y++) years.add(y);
    }
  }
  const list = [...years].sort((a, b) => a - b);
  if (!list.length) return [];
  const periods: { from: number; to: number }[] = [];
  let from = list[0]!;
  let prev = list[0]!;
  for (let i = 1; i < list.length; i++) {
    const y = list[i]!;
    if (y === prev + 1) prev = y;
    else {
      periods.push({ from, to: prev });
      from = prev = y;
    }
  }
  periods.push({ from, to: prev });
  return periods;
}

export function formatGridPeriods(periods: { from: number; to: number }[]): string {
  return periods.map((p) => (p.from === p.to ? `${p.from}` : `${p.from}-${p.to}`)).join(", ");
}

function lastPeriod(team: Team, archive?: SeasonLog[] | null, seasonLog?: SeasonLog | null) {
  const periods = gridPeriods(team, archive, seasonLog);
  return periods[periods.length - 1];
}

export function offGridTeams(
  teams: Team[],
  archive?: SeasonLog[] | null,
  seasonLog?: SeasonLog | null,
): Team[] {
  return teams
    .filter((t) => !t.active && gridPeriods(t, archive, seasonLog).length > 0)
    .sort((a, b) => {
      const al = lastPeriod(a, archive, seasonLog);
      const bl = lastPeriod(b, archive, seasonLog);
      const aExit = al?.to ?? 0;
      const bExit = bl?.to ?? 0;
      if (bExit !== aExit) return bExit - aExit;
      const aEntry = al?.from ?? 0;
      const bEntry = bl?.from ?? 0;
      if (aEntry !== bEntry) return aEntry - bEntry;
      return teamName(a).localeCompare(teamName(b), "es");
    });
}

export function weatherLabel(w: "dry" | "wet" | "mixed") {
  if (w === "wet") return "Lluvia";
  if (w === "mixed") return "Mixto";
  return "Seco";
}

export function statusLabel(s: Driver["status"]) {
  switch (s) {
    case "f1":
      return "F1";
    case "free":
      return "Libre";
    case "reserve":
      return "Reserva";
    case "f2":
      return "F2 / cantera";
    case "retired":
      return "Retirado";
  }
}

export function challengeLabel(n: number) {
  return ["", "Favorito", "Alto", "Medio", "Difícil", "Muy difícil"][n] ?? "";
}

export function kindLabel(k: TrackKind) {
  switch (k) {
    case "street":
      return "Callejero";
    case "power":
      return "Potencia";
    case "aero":
      return "Aero";
    default:
      return "Mixto";
  }
}

export function trackTitle(t: RaceWeekend) {
  return `${t.name} · ${t.city}`;
}

export function originLabel(o: Team["origin"]) {
  if (o === "historic") return "Histórica";
  if (o === "newcomer") return "Nueva";
  return "Parrilla";
}

export function racePosLabel(pos: number, dnf: boolean) {
  return dnf ? "DNF" : posLabel(pos);
}

export function driversWhoRacedFor(log: SeasonLog, teamId: string) {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const race of log.races) {
    for (const row of race.rows) {
      if (row.teamId === teamId && !seen.has(row.driverId)) {
        seen.add(row.driverId);
        ids.push(row.driverId);
      }
    }
  }
  return ids;
}

export type TeamSeasonLineup = {
  seats: Driver[];
  reserve: Driver | null;
  reserves: Driver[];
};

export function teamSeasonLineup(log: SeasonLog, teamId: string, drivers: Driver[]): TeamSeasonLineup {
  const seatCount = new Map<string, number>();
  const subCount = new Map<string, number>();

  for (const race of log.races) {
    for (const row of race.rows) {
      if (row.teamId !== teamId) continue;
      if (row.substitute) subCount.set(row.driverId, (subCount.get(row.driverId) ?? 0) + 1);
      else seatCount.set(row.driverId, (seatCount.get(row.driverId) ?? 0) + 1);
    }
  }

  const byRep = (a: string, b: string) => {
    const da = drivers.find((d) => d.id === a);
    const db = drivers.find((d) => d.id === b);
    return (db?.reputation ?? 0) - (da?.reputation ?? 0);
  };

  const seatIds = [...seatCount.entries()]
    .sort((a, b) => b[1] - a[1] || byRep(a[0], b[0]))
    .map(([id]) => id)
    .slice(0, 2);

  for (const d of teamDrivers(drivers, teamId)) {
    if (seatIds.length >= 2) break;
    if (!seatIds.includes(d.id)) seatIds.push(d.id);
  }

  const current = teamReserves(drivers, teamId);
  const subIds = [...subCount.entries()]
    .sort((a, b) => b[1] - a[1] || byRep(a[0], b[0]))
    .map(([id]) => id)
    .filter((id) => !seatIds.includes(id));

  const reserveIds: string[] = [];
  for (const d of current) {
    if (reserveIds.length >= MAX_RESERVES) break;
    if (!seatIds.includes(d.id)) reserveIds.push(d.id);
  }
  for (const id of subIds) {
    if (reserveIds.length >= MAX_RESERVES) break;
    if (!reserveIds.includes(id)) reserveIds.push(id);
  }

  const toDriver = (id: string) => drivers.find((d) => d.id === id) ?? null;
  const reserves = reserveIds.map(toDriver).filter((d): d is Driver => Boolean(d));

  return {
    seats: seatIds.map(toDriver).filter((d): d is Driver => Boolean(d)),
    reserve: reserves[0] ?? null,
    reserves,
  };
}

export type TeamRaceSlots = {
  seats: (ClassificationRow | null)[];
  reserve: ClassificationRow | null;
  reserves: (ClassificationRow | null)[];
  reserveDriverId: string | null;
};

export function teamRaceSlots(
  race: RaceResult,
  teamId: string,
  lineup: TeamSeasonLineup,
): TeamRaceSlots {
  const rows = race.rows.filter((r) => r.teamId === teamId);
  const seats: (ClassificationRow | null)[] = [lineup.seats[0], lineup.seats[1]].map((d) => {
    if (!d) return null;
    return rows.find((r) => r.driverId === d.id && !r.substitute) ?? null;
  });
  const reserveRows: (ClassificationRow | null)[] = (lineup.reserves.length ? lineup.reserves : lineup.reserve ? [lineup.reserve] : []).map(
    (d) => rows.find((r) => r.driverId === d.id) ?? null,
  );
  if (!reserveRows.length) {
    const extra = rows.find((r) => r.substitute && !seats.some((s) => s?.driverId === r.driverId));
    if (extra) reserveRows.push(extra);
  }
  const reserveRow = reserveRows.find((r) => r) ?? null;
  const used = new Set(
    [...seats, ...reserveRows].filter((r): r is ClassificationRow => Boolean(r)).map((r) => r.driverId),
  );
  for (const extra of rows) {
    if (used.has(extra.driverId)) continue;
    const idx = seats.findIndex((s) => !s);
    if (idx === -1) break;
    seats[idx] = extra;
    used.add(extra.driverId);
  }
  return {
    seats,
    reserve: reserveRow,
    reserves: reserveRows,
    reserveDriverId: reserveRow?.driverId ?? lineup.reserve?.id ?? null,
  };
}

export function archiveYears(archive: SeasonLog[]) {
  return [...archive].sort((a, b) => a.year - b.year);
}

export type ConstructorYearStats = {
  year: number;
  pos: number;
  points: number;
  wins: number;
  podiums: number;
  dnfs: number;
  log: SeasonLog;
};

export function constructorYearStats(log: SeasonLog, teamId: string): ConstructorYearStats | null {
  const idx = log.wcc.findIndex((r) => r.teamId === teamId);
  if (idx < 0) return null;
  const row = log.wcc[idx]!;
  let podiums = 0;
  let dnfs = 0;
  for (const race of log.races) {
    for (const r of race.rows) {
      if (r.teamId !== teamId) continue;
      if (!r.dnf && r.pos <= 3) podiums += 1;
      if (r.dnf) dnfs += 1;
    }
  }
  return {
    year: log.year,
    pos: idx + 1,
    points: row.points,
    wins: row.wins,
    podiums,
    dnfs,
    log,
  };
}

export function constructorCareer(archive: SeasonLog[], teamId: string): ConstructorYearStats[] {
  return archiveYears(archive)
    .map((log) => constructorYearStats(log, teamId))
    .filter((x): x is ConstructorYearStats => Boolean(x));
}

export type DriverYearStats = {
  year: number;
  teamId: string;
  pos: number;
  points: number;
  wins: number;
  podiums: number;
  dnfs: number;
  starts: number;
  best: number | null;
  avg: number | null;
  log: SeasonLog;
};

export function driverYearStats(log: SeasonLog, driverId: string): DriverYearStats | null {
  const idx = log.wdc.findIndex((r) => r.driverId === driverId);
  if (idx < 0) return null;
  const row = log.wdc[idx]!;
  const finishes: number[] = [];
  for (const race of log.races) {
    const r = race.rows.find((x) => x.driverId === driverId);
    if (r && !r.dnf) finishes.push(r.pos);
  }
  const best = finishes.length ? Math.min(...finishes) : null;
  const avg = finishes.length ? finishes.reduce((s, n) => s + n, 0) / finishes.length : null;
  return {
    year: log.year,
    teamId: row.teamId,
    pos: idx + 1,
    points: row.points,
    wins: row.wins,
    podiums: row.podiums,
    dnfs: row.dnfs,
    starts: row.starts,
    best,
    avg,
    log,
  };
}

export function driverCareer(archive: SeasonLog[], driverId: string): DriverYearStats[] {
  return archiveYears(archive)
    .map((log) => driverYearStats(log, driverId))
    .filter((x): x is DriverYearStats => Boolean(x));
}

export function uniqueNewsYears(news: { year: number }[], fallback: number) {
  const years = [...new Set(news.map((n) => n.year))].sort((a, b) => b - a);
  if (!years.includes(fallback)) years.unshift(fallback);
  return years;
}

export function pageSlice<T>(items: T[], page: number, size = 30): { items: T[]; pages: number; page: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(0, page), pages - 1);
  return { items: items.slice(p * size, p * size + 1 * size), pages, page: p };
}

export function combinedSeasonLogs(current: SeasonLog | null, archive: SeasonLog[] | null | undefined): SeasonLog[] {
  const byYear = new Map<number, SeasonLog>();
  for (const a of archive ?? []) byYear.set(a.year, a);
  if (current) byYear.set(current.year, current);
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}

export type AllTimeConstructor = {
  teamId: string;
  points: number;
  wins: number;
  titles: number;
  seasons: number;
  podiums: number;
  dnfs: number;
  best: number;
};

export function constructorAllTime(archive: SeasonLog[]): AllTimeConstructor[] {
  const map = new Map<string, AllTimeConstructor>();
  for (const log of archiveYears(archive)) {
    for (let i = 0; i < log.wcc.length; i++) {
      const row = log.wcc[i]!;
      const cur = map.get(row.teamId) ?? {
        teamId: row.teamId,
        points: 0,
        wins: 0,
        titles: 0,
        seasons: 0,
        podiums: 0,
        dnfs: 0,
        best: 99,
      };
      const stats = constructorYearStats(log, row.teamId);
      cur.points += row.points;
      cur.wins += row.wins;
      cur.seasons += 1;
      if (i === 0) cur.titles += 1;
      cur.best = Math.min(cur.best, i + 1);
      if (stats) {
        cur.podiums += stats.podiums;
        cur.dnfs += stats.dnfs;
      }
      map.set(row.teamId, cur);
    }
  }
  return [...map.values()].sort(
    (a, b) => b.titles - a.titles || b.points - a.points || b.wins - a.wins || a.best - b.best,
  );
}

export type AllTimeDriver = {
  driverId: string;
  teamId: string;
  points: number;
  wins: number;
  titles: number;
  seasons: number;
  podiums: number;
  dnfs: number;
  starts: number;
  best: number;
};

export function driverAllTime(archive: SeasonLog[]): AllTimeDriver[] {
  const map = new Map<string, AllTimeDriver & { teamPts: Map<string, number> }>();
  for (const log of archiveYears(archive)) {
    for (let i = 0; i < log.wdc.length; i++) {
      const row = log.wdc[i]!;
      const cur = map.get(row.driverId) ?? {
        driverId: row.driverId,
        teamId: row.teamId,
        points: 0,
        wins: 0,
        titles: 0,
        seasons: 0,
        podiums: 0,
        dnfs: 0,
        starts: 0,
        best: 99,
        teamPts: new Map<string, number>(),
      };
      cur.points += row.points;
      cur.wins += row.wins;
      cur.seasons += 1;
      cur.podiums += row.podiums;
      cur.dnfs += row.dnfs;
      cur.starts += row.starts;
      if (i === 0) cur.titles += 1;
      cur.best = Math.min(cur.best, i + 1);
      cur.teamPts.set(row.teamId, (cur.teamPts.get(row.teamId) ?? 0) + row.points);
      map.set(row.driverId, cur);
    }
  }
  return [...map.values()]
    .map(({ teamPts, ...rest }) => {
      let teamId = rest.teamId;
      let bestPts = -1;
      for (const [id, pts] of teamPts) {
        if (pts > bestPts) {
          bestPts = pts;
          teamId = id;
        }
      }
      return { ...rest, teamId };
    })
    .sort((a, b) => b.titles - a.titles || b.points - a.points || b.wins - a.wins || a.best - b.best);
}

export function standingsFromRaces(races: RaceResult[]): { wdc: WdcRow[]; wcc: WccRow[] } {
  const wdc = new Map<string, WdcRow>();
  const wcc = new Map<string, WccRow>();
  for (const race of races) {
    for (const row of race.rows) {
      const d = wdc.get(row.driverId) ?? {
        driverId: row.driverId,
        teamId: row.teamId,
        points: 0,
        wins: 0,
        podiums: 0,
        dnfs: 0,
        starts: 0,
      };
      d.teamId = row.teamId;
      d.points += row.points;
      d.starts += 1;
      if (row.dnf) d.dnfs += 1;
      else {
        if (row.pos === 1) d.wins += 1;
        if (row.pos <= 3) d.podiums += 1;
      }
      wdc.set(row.driverId, d);
      const t = wcc.get(row.teamId) ?? { teamId: row.teamId, points: 0, wins: 0 };
      t.points += row.points;
      if (!row.dnf && row.pos === 1) t.wins += 1;
      wcc.set(row.teamId, t);
    }
  }
  return {
    wdc: [...wdc.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums),
    wcc: [...wcc.values()].sort((a, b) => b.points - a.points || b.wins - a.wins),
  };
}

export function sliceLogToRace(log: SeasonLog, upto: number): SeasonLog {
  const n = Math.max(0, Math.min(log.races.length, upto));
  const races = log.races.slice(0, n);
  const { wdc, wcc } = standingsFromRaces(races);
  return { ...log, races, wdc, wcc };
}

export function trackLaps(r: { id?: string; laps?: number; kind?: TrackKind }): number {
  if (r.laps && r.laps > 0) return r.laps;
  if (r.kind === "street") return 62;
  if (r.kind === "power") return 52;
  if (r.kind === "aero") return 61;
  return 56;
}

function hash32(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Partial GP classification for lap-by-lap replay of an already simulated race. */
export function liveRaceView(race: RaceResult, totalLaps: number, lap: number): ClassificationRow[] {
  const maxL = Math.max(1, totalLaps);
  const L = Math.max(0, Math.min(lap, maxL));
  if (L >= maxL) return race.rows;
  const progress = L / maxL;
  const items = race.rows.map((row) => {
    const h = hash32(`${race.raceId}:${row.driverId}`);
    const jitter = ((h % 2000) / 1000 - 1) * (22 * (1 - progress));
    const span = Math.max(1, maxL - 3);
    const dnfLap = row.dnf ? 2 + (h % span) : null;
    const out = dnfLap != null && dnfLap <= L;
    const score = 40 - row.pos + jitter;
    return { row, out, score };
  });
  const running = items.filter((x) => !x.out).sort((a, b) => b.score - a.score);
  const dnfs = items.filter((x) => x.out).sort((a, b) => a.score - b.score);
  return [...running, ...dnfs].map((x, idx) => ({
    ...x.row,
    pos: idx + 1,
    points: 0,
    dnf: x.out,
    reason: x.out ? x.row.reason : undefined,
  }));
}
