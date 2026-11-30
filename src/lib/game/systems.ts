import { difficultyOf, progressMul, trainMul } from "./career";
import { dateFromSlot, doyToMd, hydrateTrack, mdToDoy, applyCalendarCountryNames } from "./data";
import { age, carOverall, clamp, liftPotential, overall, teamDrivers, teamReserve, MAX_RESERVES } from "./format";
import { Rng } from "./rng";
import type {
  Driver,
  DriverSkillKey,
  DriverTrainAlloc,
  GameWorld,
  IncomingBid,
  NewsKind,
  RaceWeekend,
  SeatRole,
  SellOffer,
  Team,
} from "./types";

export function classifyNews(text: string): NewsKind {
  const t = text.toLowerCase();
  if (/renov|contrato|cláusula|clausula|salario|rescinde|rescisión|rescision/.test(t)) return "contract";
  if (/ficha|deja |procede|cubre el asiento|oferta|vende|comprado|transfer/.test(t)) return "signing";
  if (
    /túnel|tunel|fábrica|fabrica|alerón|aleron|patrocin|simulador|techo de gastos|consejo|ingeniero|neumát|academia|mapa de motor|rueda de prensa|pitlane|suelo nuevo|protest|batería|bateria|brembo|combustible|filtración|cinemática|cinematica|campus|radiador|crash test|decisión queda|el box|el vestuario|entrenamiento|volante|caudalímetro|caudalimetro|tercer chasis|hospitality|telemetría|telemetria/.test(
      t,
    )
  )
    return "decision";
  if (/plaza|parrilla|no inscribe|vuelve a la parrilla|recibe plaza|cierre de proyecto/.test(t)) return "team";
  if (/calendario|gp de |grandes premios|entra el gp|sale del calendario/.test(t)) return "calendar";
  if (/campeón|campeones|retirada|retira|última temporada|ultima temporada|cuelga el casco|cantera señala|potencial |número |numero /.test(t)) return "career";
  if (/sustituye|temporada |victoria|podio/.test(t)) return "race";
  return "other";
}

export const NEWS_FILTERS: { id: NewsKind | "all"; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "signing", label: "Fichajes" },
  { id: "contract", label: "Contratos" },
  { id: "decision", label: "Decisiones" },
  { id: "team", label: "Escuderías" },
  { id: "calendar", label: "Calendario" },
  { id: "career", label: "Carreras" },
  { id: "race", label: "Pista" },
  { id: "sponsor", label: "Sponsors" },
  { id: "other", label: "Otras" },
];

export function scheduleCalendar(races: RaceWeekend[], rng: Rng, shuffleOrder = false): RaceWeekend[] {
  let list = races.map((r) => hydrateTrack(r));
  if (shuffleOrder && list.length > 4) {
    const movable = list.map((r, i) => ({ r, i })).filter((x) => !x.r.core);
    const swaps = rng.int(1, Math.min(6, Math.max(1, Math.floor(movable.length / 2))));
    for (let s = 0; s < swaps; s++) {
      if (movable.length < 2) break;
      const a = rng.pick(movable);
      const b = rng.pick(movable);
      if (a.i === b.i) continue;
      const slotA = list[a.i]!.slot;
      list[a.i] = { ...list[a.i]!, slot: list[b.i]!.slot };
      list[b.i] = { ...list[b.i]!, slot: slotA };
    }
  }
  list = [...list].sort((a, b) => a.slot - b.slot);

  const n = list.length;
  const minGap = 7;
  const start = 8 + rng.int(0, 16);
  const end = 338 + rng.int(0, 16);
  if (n <= 1) {
    const md = doyToMd(start);
    return applyCalendarCountryNames(
      list.map((r) => ({
        ...r,
        month: md.month,
        day: md.day,
        slot: Math.round((start / 365) * 99),
      })),
    );
  }

  let s = start;
  let e = Math.max(end, s + minGap * (n - 1));
  if (e > 360) {
    e = 360;
    s = Math.max(5, e - minGap * (n - 1));
  }
  const slack = Math.max(0, e - s - minGap * (n - 1));
  const dates: number[] = [];
  let cursor = s;
  for (let i = 0; i < n; i++) {
    dates.push(Math.round(cursor));
    if (i < n - 1) {
      const extra =
        Math.floor(((i + 1) * slack) / (n - 1)) - Math.floor((i * slack) / (n - 1));
      cursor += minGap + extra;
    }
  }
  dates[n - 1] = e;
  for (let i = 1; i < n; i++) dates[i] = Math.max(dates[i]!, dates[i - 1]! + minGap);
  for (let i = n - 2; i >= 0; i--) dates[i] = Math.min(dates[i]!, dates[i + 1]! - minGap);

  return applyCalendarCountryNames(
    list.map((r, i) => {
      const doy = dates[i] ?? s;
      const md = doyToMd(doy);
      return { ...r, month: md.month, day: md.day, slot: Math.round((doy / 365) * 99) };
    }),
  );
}

export function calendarNeedsDates(races: RaceWeekend[]): boolean {
  if (!races.length) return false;
  const dated = sortByDate(races.map((r) => hydrateTrack(r)));
  const first = dated[0]!;
  const last = dated[dated.length - 1]!;
  if (!first.month || !first.day || first.month > 1) return true;
  if (!last.month || !last.day || last.month < 12) return true;
  for (let i = 1; i < dated.length; i++) {
    const a = dated[i - 1]!;
    const b = dated[i]!;
    const da = mdToDoy(a.month ?? 1, a.day ?? 1);
    const db = mdToDoy(b.month ?? 1, b.day ?? 1);
    if (db - da < 7) return true;
  }
  return false;
}

export function ensureCalendarDates(races: RaceWeekend[]): RaceWeekend[] {
  return races.map((r) => {
    const h = hydrateTrack(r);
    if (h.month && h.day) return h;
    const md = dateFromSlot(h.slot);
    return { ...h, month: md.month, day: md.day };
  });
}

function teamPower(t: Team) {
  return t.prestige * 0.55 + carOverall(t.car) * 0.45;
}

export function signingBlockReason(w: GameWorld, driver: Driver): string | null {
  if (driver.status === "retired") return "Está retirado.";
  if (driver.teamId === w.playerTeamId) return null;
  if (driver.releasedByPlayerYear === w.year) {
    return "No está interesado en lo absoluto. Lo dejaste libre este mismo año.";
  }
  if (typeof driver.lastDealYear === "number" && driver.lastDealYear === w.year) {
    return "No está interesado en lo absoluto. Acaba de firmar o renovar esta temporada.";
  }
  return null;
}

export function isSpectator(w: {
  spectator?: boolean;
  playerTeamId?: string;
  driverMode?: boolean;
  playerDriverId?: string;
  managerFree?: boolean;
}) {
  if (w.driverMode || w.playerDriverId) return false;
  if (w.managerFree) return false;
  return Boolean(w.spectator) || !w.playerTeamId;
}

export function isDriverMode(w: { driverMode?: boolean; playerDriverId?: string }) {
  return Boolean(w.driverMode && w.playerDriverId);
}

export function isManagerFree(w: {
  managerFree?: boolean;
  playerTeamId?: string;
  driverMode?: boolean;
  playerDriverId?: string;
  spectator?: boolean;
}) {
  if (isDriverMode(w) || w.spectator) return false;
  return Boolean(w.managerFree) && !w.playerTeamId;
}

export function isManaging(w: {
  spectator?: boolean;
  playerTeamId?: string;
  driverMode?: boolean;
  playerDriverId?: string;
  managerFree?: boolean;
}) {
  return Boolean(managedTeamId(w));
}

export function isBrowseOnly(w: {
  spectator?: boolean;
  playerTeamId?: string;
  driverMode?: boolean;
  playerDriverId?: string;
  managerFree?: boolean;
}) {
  return !isManaging(w);
}

export function managedTeamId(w: {
  spectator?: boolean;
  playerTeamId?: string;
  driverMode?: boolean;
  playerDriverId?: string;
  managerFree?: boolean;
}) {
  if (isSpectator(w) || isDriverMode(w) || isManagerFree(w)) return "";
  return w.playerTeamId ?? "";
}

export function playerDriverOf(w: { drivers: Driver[]; playerDriverId?: string }) {
  if (!w.playerDriverId) return undefined;
  return w.drivers.find((d) => d.id === w.playerDriverId);
}

export function isLastSeason(driver: Driver, year: number): boolean {
  return driver.retiringYear === year && driver.status !== "retired";
}

export function teamTriedRetirement(driver: Driver, teamId: string | null | undefined): boolean {
  if (!teamId) return Boolean(driver.retireTalked);
  if (driver.retireTalkedBy) return driver.retireTalkedBy === teamId;
  return Boolean(driver.retireTalked);
}

export function canTalkRetirement(w: GameWorld, driver: Driver): boolean {
  if (isSpectator(w) || isDriverMode(w)) return false;
  if (!isLastSeason(driver, w.year)) return false;
  if (driver.status === "retired") return false;
  if (teamTriedRetirement(driver, w.playerTeamId)) return false;
  if (driver.teamId === w.playerTeamId && (driver.status === "f1" || driver.status === "reserve")) return true;
  if (driver.status === "free") return true;
  return false;
}

export function retirementStayChance(ageYears: number, morale: number, wentOutOnTop: boolean): number {
  let p = 0.8 - Math.max(0, ageYears - 34) * 0.078;
  p += (morale - 70) * 0.0035;
  if (wentOutOnTop) p -= 0.12;
  if (ageYears >= 44) p = Math.min(p, 0.07);
  else if (ageYears >= 42) p = Math.min(p, 0.12);
  else if (ageYears >= 40) p = Math.min(p, 0.22);
  return clamp(p, 0.03, 0.8);
}

export function retirementExtraYears(ageYears: number, rng: Rng): number {
  const roll = rng.next();
  if (ageYears >= 43) return 1;
  if (ageYears >= 41) return roll < 0.18 ? 2 : 1;
  if (ageYears >= 39) return roll < 0.1 ? 3 : roll < 0.42 ? 2 : 1;
  if (ageYears >= 37) return roll < 0.2 ? 3 : roll < 0.58 ? 2 : 1;
  if (ageYears >= 35) return roll < 0.22 ? 4 : roll < 0.5 ? 3 : roll < 0.82 ? 2 : 1;
  return roll < 0.18 ? 4 : roll < 0.48 ? 3 : 2;
}

export function retireProbability(driver: Driver, year: number): number {
  if (driver.status === "retired" || driver.status === "f2") return 0;
  const a = age(driver, year);
  let p = 0;
  if (a >= 37) p += 0.08;
  if (a >= 40) p += 0.18;
  if (a >= 43) p += 0.28;
  if (driver.status === "free" && a >= 35) p += 0.15;
  if (driver.id === "hamilton" && year >= 2026) p += 0.22;
  if (driver.id === "alonso" && year >= 2026) p += 0.28;
  if (driver.id === "bottas" && year >= 2027) p += 0.2;
  if (driver.id === "perez" && year >= 2027) p += 0.18;
  if (driver.id === "hulkenberg" && year >= 2027) p += 0.16;
  return p;
}

/** Years since they parked the car. Unknown history counts as a few seasons, never as zero. */
export function yearsRetired(driver: Driver, year: number): number {
  if (driver.status !== "retired") return 0;
  if (typeof driver.retiredYear === "number" && driver.retiredYear > 1950) {
    return Math.max(0, year - driver.retiredYear);
  }
  return 3;
}

/**
 * Chance a direct call convinces a retired driver to come back.
 * Younger, fewer years out and a higher last OVR all help. Never certain.
 */
export function convinceComebackChance(driver: Driver, year: number): number {
  if (driver.status !== "retired") return 0;
  if (driver.returnTalkedYear === year) return 0;
  const a = age(driver, year);
  const out = yearsRetired(driver, year);
  const ovr = overall(driver);
  let p = 0.22;
  p -= Math.max(0, a - 34) * 0.025;
  p += Math.max(0, 32 - a) * 0.012;
  p -= out * 0.045;
  p += (ovr - 80) * 0.012;
  if (a >= 46) p = Math.min(p, 0.04);
  if (out >= 8) p = Math.min(p, 0.04);
  return clamp(p, 0.03, 0.55);
}

/** Uncommon, not rare-to-the-point-of-never. A hot name is a few percent; the pool yields a return every few winters. */
export function spontaneousComebackChance(driver: Driver, year: number): number {
  if (driver.status !== "retired") return 0;
  if (yearsRetired(driver, year) < 1) return 0;
  const shaped = convinceComebackChance(driver, year);
  return clamp(0.018 + shaped * 0.09, 0.015, 0.07);
}

export function comebackLabel(p: number): string {
  if (p <= 0) return "Nula";
  if (p < 0.08) return "Muy baja";
  if (p < 0.16) return "Baja";
  if (p < 0.28) return "Posible";
  if (p < 0.4) return "Seria";
  return "Alta";
}

function clearRetirementFlags(d: Driver): Driver {
  return {
    ...d,
    retiringYear: undefined,
    retireTalked: undefined,
    retireTalkedBy: undefined,
    returnTalkedYear: undefined,
    retiredYear: undefined,
  };
}

function seatAComeback(
  w: GameWorld,
  drivers: Driver[],
  driver: Driver,
  rng: Rng,
): { driver: Driver; replacedId?: string; teamName?: string; role?: SeatRole } | null {
  const active = w.teams.filter((t) => t.active && t.car);
  if (!active.length) return null;
  const ranked = [...active].sort((a, b) => carOverall(a.car) - carOverall(b.car));
  const pool = ranked.slice(0, Math.max(3, Math.ceil(ranked.length * 0.65)));
  const team = rng.pick(pool);
  if (!team) return null;
  const f1 = drivers.filter((x) => x.id !== driver.id && x.teamId === team.id && x.status === "f1");
  const reserves = drivers.filter((x) => x.id !== driver.id && x.teamId === team.id && x.status === "reserve");
  const ovr = overall(driver);
  let role: SeatRole = "reserve";
  let replaced: Driver | undefined;
  if (f1.length < 2) role = "f1";
  else if (reserves.length < 1) role = "reserve";
  else {
    const weakestF1 = [...f1].sort((a, b) => overall(a) - overall(b))[0];
    if (weakestF1 && ovr >= overall(weakestF1) - 1) {
      role = "f1";
      replaced = weakestF1;
    } else if (reserves.length >= MAX_RESERVES) {
      role = "reserve";
      replaced = [...reserves].sort((a, b) => overall(a) - overall(b))[0];
    } else role = "reserve";
  }
  const salary = (() => {
    try {
      return driverMarketSalary(w, { ...driver, status: role }, role, team);
    } catch {
      return Math.max(0.8, Math.round((ovr - 72) * 0.25 * 10) / 10);
    }
  })();
  return {
    teamName: team.shortName,
    role,
    replacedId: replaced?.id,
    driver: clearRetirementFlags({
      ...driver,
      status: role,
      teamId: team.id,
      contractYears: rng.chance(0.35) ? 2 : 1,
      salary,
      salaryDemand: Math.max(driver.salaryDemand || 0.8, salary),
      morale: clamp((driver.morale || 70) + 8, 45, 92),
    }),
  };
}

/**
 * Low chance a retired driver comes back in the winter.
 * A team pulling them is a bit more likely than walking in as a free agent.
 */
export function rollSpontaneousComebacks(
  w: GameWorld,
  rng: Rng,
): { drivers: Driver[]; notes: { text: string; tone: "good" | "bad" | "neutral" }[] } {
  const notes: { text: string; tone: "good" | "bad" | "neutral" }[] = [];
  let drivers = w.drivers.map((d) => ({ ...d }));
  for (const d of drivers) {
    if (d.status !== "retired") continue;
    if (d.id === w.playerDriverId || d.id === "player") continue;
    const p = spontaneousComebackChance(d, w.year);
    if (p <= 0 || !rng.chance(p)) continue;
    const teamPull = rng.chance(0.62);
    if (teamPull) {
      const seated = seatAComeback(w, drivers, d, rng);
      if (seated) {
        drivers = drivers.map((x) => {
          if (x.id === d.id) return seated.driver;
          if (seated.replacedId && x.id === seated.replacedId) {
            return { ...x, status: "free" as const, teamId: null, contractYears: 0, salary: 0 };
          }
          return x;
        });
        const seat = seated.role === "reserve" ? "como reserva" : "de titular";
        const bumped = seated.replacedId
          ? drivers.find((x) => x.id === seated.replacedId)
          : undefined;
        notes.push({
          text: bumped
            ? `${seated.teamName} convence a ${d.name} de volver ${seat}. ${bumped.name} queda libre.`
            : `${seated.teamName} convence a ${d.name} de volver a la Fórmula 1 ${seat}.`,
          tone: "good",
        });
        continue;
      }
    }
    drivers = drivers.map((x) =>
      x.id === d.id
        ? clearRetirementFlags({
            ...x,
            status: "free",
            teamId: null,
            contractYears: 0,
            salary: 0,
            morale: clamp((x.morale || 70) + 6, 40, 90),
          })
        : x,
    );
    notes.push({
      text: `${d.name} decide volver por su cuenta y se declara agente libre.`,
      tone: "neutral",
    });
  }
  return { drivers, notes };
}

export function announceSeasonRetirements(
  w: GameWorld,
  rng: Rng,
): { drivers: Driver[]; notes: { text: string; tone: "good" | "bad" | "neutral" }[] } {
  const notes: { text: string; tone: "good" | "bad" | "neutral" }[] = [];
  const drivers = w.drivers.map((d) => ({ ...d }));
  for (const d of drivers) {
    if (d.id === w.playerDriverId) continue;
    if (d.status === "retired" || d.status === "f2") continue;
    if (d.retiringYear) continue;
    const p = retireProbability(d, w.year);
    if (p <= 0) continue;
    if (!rng.chance(p)) continue;
    d.retiringYear = w.year;
    d.retireTalked = false;
    notes.push({
      text: `${d.name} anuncia que ${w.year} será su última temporada en la Fórmula 1.`,
      tone: "bad",
    });
  }
  return { drivers, notes };
}

export function aiConvinceRetirements(
  w: GameWorld,
  rng: Rng,
): { drivers: Driver[]; notes: { text: string; tone: "good" | "bad" | "neutral" }[] } {
  const notes: { text: string; tone: "good" | "bad" | "neutral" }[] = [];
  const drivers = w.drivers.map((d) => ({ ...d }));
  const champId = w.lastChampionId;
  for (const d of drivers) {
    if (!isLastSeason(d, w.year)) continue;
    if (d.status !== "f1" && d.status !== "reserve") continue;
    if (!d.teamId) continue;
    if (teamTriedRetirement(d, d.teamId)) continue;
    if (!isSpectator(w) && !isDriverMode(w) && d.teamId === w.playerTeamId) continue;
    const team = w.teams.find((t) => t.id === d.teamId);
    if (!team || !team.active) continue;
    const a = age(d, w.year);
    const chance = retirementStayChance(a, d.morale, champId === d.id);
    if (rng.chance(chance)) {
      const extra = retirementExtraYears(a, rng);
      d.retiringYear = undefined;
      d.retireTalked = true;
      d.retireTalkedBy = d.teamId;
      d.contractYears = Math.max(d.contractYears, extra);
      d.morale = clamp(d.morale + 8, 20, 99);
      notes.push({
        text:
          extra === 1
            ? `${team.shortName} convence a ${d.name} de seguir un año más.`
            : `${team.shortName} convence a ${d.name}: seguirá ${extra} años más.`,
        tone: "good",
      });
    } else {
      d.retireTalked = true;
      d.retireTalkedBy = d.teamId;
      if (rng.chance(0.55)) {
        notes.push({
          text: `${team.shortName} no logra que ${d.name} recule: ${w.year} sigue siendo su última temporada.`,
          tone: "neutral",
        });
      }
    }
  }
  return { drivers, notes };
}

export function capContractYears(driver: Driver, years: number, year: number): number {
  if (isLastSeason(driver, year)) return 1;
  return years;
}

export function signingInterest(w: GameWorld, driver: Driver, role: SeatRole = "f1"): number {
  if (driver.status === "retired") return 0;
  if (signingBlockReason(w, driver)) return 0;
  const team = w.teams.find((t) => t.id === w.playerTeamId);
  if (!team) return 0;
  let interest = 58;
  interest += (team.prestige - driver.reputation) * 0.45;
  interest += (carOverall(team.car) - overall(driver)) * 0.28;
  interest += (driver.morale - 70) * 0.22;
  if (role === "reserve" && overall(driver) >= 88) interest -= 22;
  if (driver.teamId && driver.teamId !== team.id) {
    const seller = w.teams.find((t) => t.id === driver.teamId);
    if (seller) interest -= Math.max(0, teamPower(seller) - teamPower(team)) * 0.35;
    if (driver.contractYears >= 3) interest -= 10;
  }
  const a = age(driver, w.year);
  if (a >= 38) interest -= 8;
  if (team.academy.includes(driver.id)) interest += 12;
  return clamp(Math.round(interest), 12, 99);
}

export function interestLabel(n: number): string {
  if (n <= 5) return "Nulo";
  if (n < 30) return "Bajo";
  if (n < 55) return "Tibio";
  if (n < 75) return "Alto";
  return "Muy alto";
}

export function factoryDevPoints(w: GameWorld): number {
  const t = w.teams.find((x) => x.id === w.playerTeamId);
  if (!t) return 8;
  const base = Math.round(6 + t.factory + (t.budget > 160 ? 2 : t.budget > 110 ? 1 : 0) + (t.morale > 80 ? 1 : 0));
  return Math.max(3, Math.round(base * progressMul(difficultyOf(w))));
}

export function driverDevCap(w: GameWorld): number {
  const base = factoryDevPoints(w) * 3;
  if (isDriverMode(w)) return Math.max(1, Math.round(base / 3));
  return base;
}

export function trainGainFactor(w: GameWorld): number {
  return 0.62 * trainMul(difficultyOf(w));
}

export type DriverForm = {
  seasons: number;
  lastWdcPos: number | null;
  lastPoints: number;
  lastWins: number;
  lastStarts: number;
  avgWdcPos: number | null;
  windowTitles: number;
};

export function recentDriverForm(w: GameWorld, driverId: string, window = 3): DriverForm {
  const logs = [...(w.archive ?? [])];
  if (w.seasonLog && !logs.some((l) => l.year === w.seasonLog!.year)) logs.push(w.seasonLog);
  const recent = logs.sort((a, b) => b.year - a.year).slice(0, window);
  let seasons = 0;
  let posSum = 0;
  let windowTitles = 0;
  let lastWdcPos: number | null = null;
  let lastPoints = 0;
  let lastWins = 0;
  let lastStarts = 0;
  for (let i = 0; i < recent.length; i++) {
    const log = recent[i]!;
    if (!log || !Array.isArray(log.wdc)) continue;
    const idx = log.wdc.findIndex((r) => r.driverId === driverId);
    if (idx < 0) continue;
    const row = log.wdc[idx]!;
    if (row.starts <= 0 && row.points <= 0 && row.wins <= 0) continue;
    seasons += 1;
    posSum += idx + 1;
    if (idx === 0) windowTitles += 1;
    if (lastWdcPos === null) {
      lastWdcPos = idx + 1;
      lastPoints = row.points;
      lastWins = row.wins;
      lastStarts = row.starts;
    }
  }
  return {
    seasons,
    lastWdcPos,
    lastPoints,
    lastWins,
    lastStarts,
    avgWdcPos: seasons ? posSum / seasons : null,
    windowTitles,
  };
}

function ovrPay(ov: number): number {
  const t = Math.max(0, (ov - 74) / 24);
  return 0.8 + Math.pow(t, 1.7) * 28;
}

function formPayMul(form: DriverForm): number {
  if (form.seasons <= 0 || form.lastWdcPos == null) return 0.78;
  const pos = form.lastWdcPos;
  let mul =
    pos === 1 ? 1.28 : pos === 2 ? 1.18 : pos === 3 ? 1.12 : pos <= 6 ? 1.06 : pos <= 10 ? 1 : pos <= 15 ? 0.92 : 0.82;
  if (form.avgWdcPos != null && form.avgWdcPos <= 4 && form.seasons >= 2) mul += 0.06;
  if (form.lastStarts > 0 && form.lastStarts <= 4) mul *= 0.9;
  return mul;
}

export function driverMarketSalary(
  w: GameWorld,
  driver: Driver,
  role: SeatRole = "f1",
  team?: Team | null,
): number {
  const ov = overall(driver);
  const form = recentDriverForm(w, driver.id);
  const a = age(driver, w.year);
  let pay = ovrPay(ov) * formPayMul(form);
  pay += Math.min(18, driver.championships * 2.2);
  pay += Math.min(8, driver.careerWins * 0.08);
  pay += Math.min(8, form.lastWins * 0.4);
  pay += form.windowTitles * 1.4;
  if (a >= 42) pay *= 0.75;
  else if (a >= 39) pay *= 0.86;
  else if (a >= 36) pay *= 0.94;
  if (team) {
    if (team.prestige >= 90) pay *= 1.08;
    else if (team.prestige < 68) pay *= 0.9;
    else if (team.prestige < 78) pay *= 0.96;
  }
  if (role === "reserve") {
    pay = Math.max(0.4, Math.min(8, pay * 0.32));
  } else {
    pay = Math.max(0.7, Math.min(65, pay));
  }
  return Math.round(pay * 10) / 10;
}

export function applySeasonalSkillDrift(driver: Driver, year: number, rng: Rng): Driver {
  if (driver.status === "retired") return driver;
  const d = { ...driver };
  const a = age(d, year);
  const racing = d.status === "f1";
  const reserve = d.status === "reserve";
  const free = d.status === "free";
  const junior = d.status === "f2";

  if (a < 26 && d.potential > overall(d) && (racing || reserve || junior)) {
    const g = racing ? 1 : reserve ? 0.72 : 0.55;
    d.pace = clamp(d.pace + rng.float(0.2, 1.8) * g);
    d.racecraft = clamp(d.racecraft + rng.float(0, 1.3) * g);
    d.consistency = clamp(d.consistency + rng.float(0, 1.1) * g);
  }

  let rust = 0;
  if (a >= 32) {
    rust =
      a >= 44 ? 2.5 : a >= 42 ? 2.0 : a >= 40 ? 1.5 : a >= 38 ? 1.0 : a >= 36 ? 0.62 : 0.24;
  }
  if (free) rust = rust === 0 ? (a >= 24 ? 0.55 : 0.32) : rust * 1.42;
  else if (reserve) rust *= 1.14;
  if (a >= 36) rust *= 1 + (a - 36) * 0.07;

  if (rust > 0) {
    const drop = rust * rng.float(0.78, 1.18);
    d.pace = clamp(d.pace - drop);
    d.racecraft = clamp(d.racecraft - drop * 0.74);
    d.consistency = clamp(d.consistency - drop * 0.7);
    d.wet = clamp(d.wet - drop * 0.48);
  }
  return liftPotential(d);
}

/** No race mileage: after the first year out, pace falls quickly. Potential stays. */
export function applyRetiredRust(driver: Driver, year: number, rng: Rng): Driver {
  if (driver.status !== "retired") return driver;
  const out = yearsRetired(driver, year);
  if (out < 1) return driver;
  const d = { ...driver };
  const extra = Math.min(4.5, Math.max(0, out - 1) * 0.7);
  const drop = (4.4 + extra) * rng.float(0.88, 1.12);
  d.pace = clamp(d.pace - drop, 40, 99);
  d.racecraft = clamp(d.racecraft - drop * 0.88, 40, 99);
  d.consistency = clamp(d.consistency - drop * 0.82, 40, 99);
  d.wet = clamp(d.wet - drop * 0.7, 38, 99);
  d.development = clamp(d.development - drop * 0.22, 40, 99);
  return d;
}

export function refreshSalaryDemand(w: GameWorld, driver: Driver): number {
  const role: SeatRole = driver.status === "reserve" ? "reserve" : "f1";
  const team = driver.teamId ? w.teams.find((t) => t.id === driver.teamId) : undefined;
  return driverMarketSalary(w, driver, role, team);
}

export function applyDriverTraining(w: GameWorld, alloc: DriverTrainAlloc): GameWorld {
  const cap = driverDevCap(w);
  const gain = trainGainFactor(w);
  const allowed = new Set(
    isDriverMode(w)
      ? w.playerDriverId
        ? [w.playerDriverId]
        : []
      : w.drivers
          .filter((d) => d.teamId === w.playerTeamId && (d.status === "f1" || d.status === "reserve"))
          .map((d) => d.id),
  );
  const keys: DriverSkillKey[] = ["pace", "racecraft", "wet", "consistency"];
  const cleaned: DriverTrainAlloc = {};
  let spent = 0;
  for (const [id, block] of Object.entries(alloc)) {
    if (!allowed.has(id) || !block) continue;
    const next: Partial<Record<DriverSkillKey, number>> = {};
    for (const key of keys) {
      const pts = Math.max(0, Math.round(block[key] ?? 0));
      if (pts) next[key] = pts;
      spent += pts;
    }
    cleaned[id] = next;
  }
  const scale = spent > cap && spent > 0 ? cap / spent : 1;
  const drivers = w.drivers.map((d) => {
    if (!allowed.has(d.id)) return d;
    const block = cleaned[d.id];
    if (!block) return d;
    const next = { ...d };
    for (const key of keys) {
      const pts = Math.round((block[key] ?? 0) * scale);
      if (pts <= 0) continue;
      const over = next[key] - next.potential;
      const factor = over >= 0 ? 0.38 : next[key] > next.potential - 4 ? 0.7 : 1;
      next[key] = clamp(next[key] + pts * gain * factor, 1, 99);
    }
    return liftPotential(next);
  });
  return { ...w, drivers, driverDevSpent: true };
}

export function applyTrainPreview(
  driver: Driver,
  alloc: Partial<Record<DriverSkillKey, number>>,
  gain = 0.62,
): Driver {
  const keys: DriverSkillKey[] = ["pace", "racecraft", "wet", "consistency"];
  const next = { ...driver };
  for (const key of keys) {
    const pts = Math.max(0, Math.round(alloc[key] ?? 0));
    if (pts <= 0) continue;
    const over = next[key] - next.potential;
    const factor = over >= 0 ? 0.38 : next[key] > next.potential - 4 ? 0.7 : 1;
    next[key] = clamp(next[key] + pts * gain * factor, 1, 99);
  }
  return liftPotential(next);
}

export function aiRenewContracts(w: GameWorld, rng: Rng): {
  drivers: Driver[];
  notes: { text: string; tone: "good" | "bad" | "neutral" }[];
} {
  const notes: { text: string; tone: "good" | "bad" | "neutral" }[] = [];
  const drivers = w.drivers.map((d) => ({ ...d }));
  const managed = managedTeamId(w);
  const skipId = w.playerDriverId;
  const ai = w.teams.filter((t) => t.active && t.id !== managed);

  for (const team of ai) {
    const roster = drivers.filter(
      (d) => d.teamId === team.id && (d.status === "f1" || d.status === "reserve") && d.id !== skipId,
    );
    for (const d of roster) {
      const expiring = d.contractYears <= 0;
      const lastYear = d.contractYears === 1;
      let p = 0.22;
      if (lastYear) p = 0.64;
      if (expiring) p = 0.8;
      if (overall(d) >= team.prestige - 4) p += 0.12;
      if (d.morale < 50) p -= 0.18;
      if (age(d, w.year) >= 38) p -= 0.12;
      if (d.status === "reserve") p += 0.08;
      if (!rng.chance(Math.min(0.94, Math.max(0.08, p)))) {
        if (expiring) {
          d.status = "free";
          d.teamId = null;
          d.salary = 0;
          d.contractYears = 0;
          notes.push({
            text: `${team.name} no renueva a ${d.name}. Queda libre.`,
            tone: "neutral",
          });
        }
        continue;
      }
      const minYears = Math.max(1, d.contractYears);
      const extra = rng.int(1, expiring ? 4 : 3);
      let years = Math.min(5, Math.max(minYears, extra + (expiring ? 0 : d.contractYears)));
      years = capContractYears(d, years, w.year);
      const fair = driverMarketSalary(w, d, d.status === "reserve" ? "reserve" : "f1", team);
      let salary = Math.round(Math.max(d.salary * 0.92, fair) * rng.float(0.96, 1.12) * 10) / 10;
      if (years === d.contractYears && Math.abs(salary - d.salary) < 0.05) {
        salary = Math.round((d.salary + (rng.chance(0.5) ? 0.4 : -0.3)) * 10) / 10;
        if (salary === d.salary) salary = Math.round((d.salary + 0.5) * 10) / 10;
      }
      d.contractYears = years;
      d.salary = Math.max(0.4, salary);
      if (expiring || lastYear) d.lastDealYear = w.year;
      d.morale = clamp(d.morale + 4, 20, 99);
      if (expiring || lastYear || rng.chance(0.35)) {
        notes.push({
          text: `${d.name} renueva con ${team.name}: ${years} ${years === 1 ? "año" : "años"} a ${d.salary} M€.`,
          tone: "neutral",
        });
      }
    }
  }

  return { drivers, notes };
}

export function collectPlayerRenewals(w: GameWorld): string[] {
  if (isSpectator(w) || isDriverMode(w)) return [];
  return w.drivers
    .filter(
      (d) =>
        d.teamId === w.playerTeamId &&
        (d.status === "f1" || d.status === "reserve") &&
        d.contractYears <= 0,
    )
    .map((d) => d.id);
}

export function collectPlayerRetireTalks(w: GameWorld): string[] {
  if (isSpectator(w) || isDriverMode(w)) return [];
  return w.drivers
    .filter(
      (d) =>
        d.teamId === w.playerTeamId &&
        (d.status === "f1" || d.status === "reserve") &&
        isLastSeason(d, w.year) &&
        !teamTriedRetirement(d, w.playerTeamId),
    )
    .map((d) => d.id);
}

export function generateIncomingBids(w: GameWorld, rng: Rng): IncomingBid[] {
  if (isSpectator(w) || isDriverMode(w)) return [];
  const ours = w.drivers.filter(
    (d) => d.teamId === w.playerTeamId && (d.status === "f1" || d.status === "reserve") && d.contractYears >= 0,
  );
  if (!ours.length) return [];
  const others = w.teams.filter((t) => t.active && t.id !== w.playerTeamId);
  if (!others.length) return [];
  const count = rng.chance(0.58) ? rng.int(1, Math.min(3, ours.length)) : 0;
  const bids: IncomingBid[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const pool = ours.filter((d) => !used.has(d.id));
    if (!pool.length) break;
    const driver = rng.pick(pool);
    const player = w.teams.find((t) => t.id === w.playerTeamId)!;
    const ranked = [...others].sort((a, b) => {
      const sa = teamPower(a) + (a.academy.includes(driver.id) ? 8 : 0) - Math.abs(a.prestige - driver.reputation);
      const sb = teamPower(b) + (b.academy.includes(driver.id) ? 8 : 0) - Math.abs(b.prestige - driver.reputation);
      return sb - sa;
    });
    const buyer = ranked[rng.int(0, Math.min(3, ranked.length - 1))];
    if (!buyer) continue;
    used.add(driver.id);
    const years = rng.int(1, driver.reputation > 88 ? 3 : 4);
    const fair = driverMarketSalary(w, driver, driver.status === "reserve" ? "reserve" : "f1", buyer);
    const salary = Math.round(Math.max(driver.salary * 1.08, fair * 1.05) * 10) / 10;
    const buyout = Math.round(driver.salary * Math.max(1, driver.contractYears) * 0.48 * 10) / 10;
    let interest = 48 + (teamPower(buyer) - teamPower(player)) * 0.4;
    interest += (salary - driver.salary) * 2;
    if (buyer.academy.includes(driver.id)) interest += 10;
    if (driver.morale < 60) interest += 12;
    bids.push({
      id: `bid-${w.year}-${driver.id}-${buyer.id}`,
      driverId: driver.id,
      teamId: buyer.id,
      years,
      salary,
      buyout,
      interest: clamp(Math.round(interest), 8, 99),
    });
  }
  return bids;
}

export function makeSellOffer(w: GameWorld, driver: Driver, rng: Rng): SellOffer | null {
  const others = w.teams.filter((t) => t.active && t.id !== w.playerTeamId);
  if (!others.length) return null;
  const player = w.teams.find((t) => t.id === w.playerTeamId);
  const ranked = [...others].sort((a, b) => {
    const sa = 40 + a.prestige * 0.3 - Math.abs(overall(driver) - a.prestige);
    const sb = 40 + b.prestige * 0.3 - Math.abs(overall(driver) - b.prestige);
    return sb - sa;
  });
  const pool = ranked.slice(0, Math.min(4, ranked.length));
  const buyer = rng.pick(pool);
  if (!buyer) return null;
  const years = rng.int(1, 3);
  const fair = driverMarketSalary(w, driver, driver.status === "reserve" ? "reserve" : "f1", buyer);
  const salary = Math.round(Math.max(fair * 0.92, driver.salary * 0.9) * rng.float(0.96, 1.1) * 10) / 10;
  const fee = Math.round(driver.salary * Math.max(1, driver.contractYears) * rng.float(0.35, 0.7) * 10) / 10;
  let interest = 48 + (teamPower(buyer) - (player ? teamPower(player) : 70)) * 0.32;
  interest += (buyer.prestige - driver.reputation) * 0.42;
  interest += (salary - driver.salary) * 1.8;
  if (driver.morale < 55) interest += 12;
  if (age(driver, w.year) >= 36) interest -= 8;
  if (driver.status === "reserve") interest += 10;
  if (driver.contractYears >= 3) interest -= 8;
  if (overall(driver) >= 90 && buyer.prestige < driver.reputation - 6) interest -= 14;
  const score = Math.round(interest);
  if (score < 30) return null;
  if (score < 50 && !rng.chance(0.58)) return null;
  return {
    driverId: driver.id,
    teamId: buyer.id,
    years,
    salary,
    fee,
    interest: clamp(score, 10, 96),
  };
}

export function sortByDate(races: RaceWeekend[]): RaceWeekend[] {
  return [...races].sort((a, b) => {
    const da = mdToDoy(a.month ?? dateFromSlot(a.slot).month, a.day ?? dateFromSlot(a.slot).day);
    const db = mdToDoy(b.month ?? dateFromSlot(b.slot).month, b.day ?? dateFromSlot(b.slot).day);
    return da - db;
  });
}

export function lastChampionId(w: GameWorld): string | undefined {
  if (w.lastChampionId) {
    const d = w.drivers.find((x) => x.id === w.lastChampionId);
    if (d && (d.status === "f1" || d.status === "reserve")) return d.id;
  }
  const logs = [...(w.archive ?? [])].sort((a, b) => b.year - a.year);
  const latest = logs[0] ?? w.seasonLog;
  return latest?.wdc[0]?.driverId;
}

export function usedRaceNumbers(drivers: Driver[], exceptId?: string): Set<number> {
  return new Set(
    drivers
      .filter((d) => d.id !== exceptId && (d.status === "f1" || d.status === "reserve"))
      .map((d) => d.number),
  );
}

export function firstFreeNumber(used: Set<number>, prefer?: number): number {
  if (prefer && prefer >= 2 && prefer <= 99 && !used.has(prefer)) return prefer;
  for (let n = 2; n <= 99; n++) if (!used.has(n)) return n;
  return 99;
}
