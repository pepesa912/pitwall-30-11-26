import type {
  Difficulty,
  Driver,
  GameWorld,
  ObjectiveStatus,
  RaceStrategy,
  SeasonLog,
  SeasonObjective,
  SeasonPace,
  Team,
} from "./types";

function isDriver(w: GameWorld) {
  return Boolean(w.driverMode && w.playerDriverId);
}
function isSpec(w: GameWorld) {
  if (isDriver(w) || w.managerFree) return false;
  return Boolean(w.spectator) || !w.playerTeamId;
}
function isFree(w: GameWorld) {
  if (isDriver(w) || w.spectator) return false;
  return Boolean(w.managerFree) && !w.playerTeamId;
}
function isMgr(w: GameWorld) {
  return Boolean(w.playerTeamId) && !isDriver(w) && !isSpec(w) && !isFree(w);
}

export function difficultyOf(w: { difficulty?: Difficulty | null }): Difficulty {
  return w.difficulty === "normal" || w.difficulty === "hard" ? w.difficulty : "easy";
}

export function seasonPaceOf(w: { seasonPace?: SeasonPace | null }): SeasonPace {
  return w.seasonPace === "race" ? "race" : "season";
}

export function progressMul(diff: Difficulty): number {
  if (diff === "hard") return 0.68;
  if (diff === "normal") return 0.84;
  return 1;
}

export function trainMul(diff: Difficulty): number {
  if (diff === "hard") return 0.64;
  if (diff === "normal") return 0.8;
  return 1;
}

export function factoryDecay(diff: Difficulty, developed: boolean): { min: number; max: number } {
  if (developed) {
    if (diff === "hard") return { min: 0.55, max: 1.05 };
    if (diff === "normal") return { min: 0.28, max: 0.62 };
    return { min: 0.08, max: 0.28 };
  }
  if (diff === "hard") return { min: 2.8, max: 4.6 };
  if (diff === "normal") return { min: 1.8, max: 3.1 };
  return { min: 0.95, max: 1.8 };
}

export function strategyOf(raw?: RaceStrategy | null): RaceStrategy {
  return raw === "aggressive" || raw === "conservative" ? raw : "balanced";
}

export function isExtremeStrategySwitch(from: RaceStrategy, to: RaceStrategy): boolean {
  return (
    (from === "aggressive" && to === "conservative") || (from === "conservative" && to === "aggressive")
  );
}

export function strategyMods(
  driver: Driver,
  team: Team,
): { score: number; noise: number; dnf: number } {
  const d = strategyOf(driver.strategy);
  const t = strategyOf(team.strategy);
  let score = 0;
  let noise = 1;
  let dnf = 0;
  if (d === "aggressive") {
    score += 2.7;
    noise += 0.38;
    dnf += 0.052;
  } else if (d === "conservative") {
    score -= 1.9;
    noise -= 0.34;
    dnf -= 0.04;
  }
  if (t === "aggressive") {
    score += 1.7;
    noise += 0.18;
    dnf += 0.03;
  } else if (t === "conservative") {
    score -= 1.2;
    noise -= 0.16;
    dnf -= 0.024;
  }
  return { score, noise: Math.max(0.42, noise), dnf };
}

export function playerRaceBias(diff: Difficulty): number {
  if (diff === "hard") return -2.1;
  if (diff === "normal") return -0.6;
  return 0;
}

export function playerDnfBonus(diff: Difficulty): number {
  if (diff === "hard") return 0.045;
  if (diff === "normal") return 0.012;
  return 0;
}

export function isPlayerAffected(w: GameWorld, driverId: string, teamId: string): boolean {
  if (isDriver(w) && w.playerDriverId === driverId) return true;
  if (isMgr(w) && teamId === w.playerTeamId) return true;
  return false;
}

export function seasonFinished(w: GameWorld): boolean {
  const log = w.seasonLog;
  if (!log || log.year !== w.year) return false;
  const races = Array.isArray(log.races) ? log.races : [];
  const cal = Array.isArray(log.calendar) ? log.calendar : [];
  const worldCal = Array.isArray(w.calendar) ? w.calendar : [];
  const total = cal.length || worldCal.length;
  return total > 0 && races.length >= total;
}

export function seasonInProgress(w: GameWorld): boolean {
  const log = w.seasonLog;
  if (!log || log.year !== w.year) return false;
  return !seasonFinished(w);
}

export function racesLeft(w: GameWorld): number {
  const log = w.seasonLog;
  const cal = log && Array.isArray(log.calendar) ? log.calendar : [];
  const worldCal = Array.isArray(w.calendar) ? w.calendar : [];
  const total = (cal.length || worldCal.length) || 0;
  if (!log || log.year !== w.year) return total;
  const races = Array.isArray(log.races) ? log.races : [];
  return Math.max(0, total - races.length);
}

export function focusedWindow<T>(items: T[], focusIndex: number, extra = 6): { start: number; end: number } {
  const n = items.length;
  if (n <= extra + 1) return { start: 0, end: n };
  const idx = Math.max(0, Math.min(n - 1, focusIndex));
  let above = Math.min(3, idx);
  let below = extra - above;
  if (idx + below >= n) {
    below = n - 1 - idx;
    above = Math.min(idx, extra - below);
  }
  const start = idx - above;
  const end = idx + below + 1;
  return { start, end };
}

function clampPos(n: number, max: number) {
  return Math.max(1, Math.min(max, Math.round(n)));
}

function boardCopy(w: GameWorld, es: string, en: string) {
  return w.locale === "en" ? en : es;
}

export function baselineWccTarget(t: Team, diff: Difficulty, nTeams: number): number {
  const challenge = t.challenge ?? 3;
  let wccTarget = diff === "hard" ? challenge : diff === "normal" ? challenge + 1 : challenge + 2;
  if (t.prestige >= 90) wccTarget = Math.min(wccTarget, diff === "hard" ? 1 : 2);
  else if (t.prestige >= 82) wccTarget = Math.min(wccTarget, diff === "hard" ? 2 : 3);
  else if (t.prestige >= 74) wccTarget = Math.min(wccTarget, diff === "hard" ? 4 : 5);
  return clampPos(wccTarget, nTeams);
}

export function baselineDriverTarget(t: Team, diff: Difficulty, nDrivers: number): number {
  const challenge = t.challenge ?? 3;
  let driverTarget = diff === "hard" ? challenge + 1 : diff === "normal" ? challenge + 3 : challenge + 5;
  if (t.prestige >= 90) driverTarget = Math.min(driverTarget, diff === "hard" ? 2 : 4);
  else if (t.prestige >= 82) driverTarget = Math.min(driverTarget, diff === "hard" ? 4 : 6);
  return clampPos(driverTarget, nDrivers);
}

function driftBoardTarget(opts: {
  prev: number;
  actual: number;
  baseline: number;
  max: number;
  raiseAt: number;
  easeAt: number;
}): { target: number; moved: "raised" | "eased" | "held" } {
  const { prev, actual, baseline, max, raiseAt, easeAt } = opts;
  const gap = actual - prev;
  let target = prev;
  let moved: "raised" | "eased" | "held" = "held";

  if (gap <= raiseAt) {
    const toward = Math.round((actual + prev) / 2);
    target = Math.min(prev - 1, toward);
    target = Math.max(actual, target);
    target = Math.max(prev - 2, target);
    const floor = Math.max(1, baseline - 2);
    target = Math.max(target, floor);
    if (actual === 1 && prev <= 3) target = 1;
    moved = target < prev ? "raised" : "held";
  } else if (gap >= easeAt) {
    const steps = gap >= easeAt + 2 ? 2 : 1;
    const toward = Math.round((actual + prev) / 2);
    target = Math.max(prev + 1, Math.min(prev + steps, toward));
    target = Math.min(target, Math.min(max, baseline + 2));
    moved = target > prev ? "eased" : "held";
  } else {
    const blended = Math.round(prev * 0.78 + baseline * 0.22);
    if (Math.abs(blended - prev) >= 1 && Math.abs(baseline - prev) >= 2) {
      target = blended;
    }
    moved = "held";
  }

  target = clampPos(target, max);
  if (moved === "raised" && target >= prev) moved = "held";
  if (moved === "eased" && target <= prev) moved = "held";
  return { target, moved };
}

export function makeSeasonObjective(w: GameWorld, team?: Team | null): SeasonObjective | null {
  if (!isMgr(w)) return null;
  const t = team ?? w.teams.find((x) => x.id === w.playerTeamId);
  if (!t || !t.active) return null;
  const n = Math.max(2, w.teams.filter((x) => x.active).length);
  const nDrivers = n * 2;
  const diff = difficultyOf(w);
  const baseWcc = baselineWccTarget(t, diff, n);
  const baseDrv = baselineDriverTarget(t, diff, nDrivers);

  const sameTeamObj =
    w.objective && (w.objective.teamId ?? w.playerTeamId) === t.id ? w.objective : null;
  const last = [...(w.history ?? [])].filter((h) => h.teamId === t.id && (h.wccPos ?? 0) > 0).at(-1);

  let wccTarget = baseWcc;
  let driverTarget = baseDrv;
  let note: string | undefined;
  let shift: SeasonObjective["shift"] = "held";

  if (last) {
    const prevWcc = sameTeamObj?.wccTarget ?? last.wccTarget ?? baseWcc;
    const prevDrv = sameTeamObj?.driverTarget ?? last.driverTarget ?? baseDrv;
    const margin = forgiveMargin(diff);
    const wcc = driftBoardTarget({
      prev: prevWcc,
      actual: last.wccPos,
      baseline: baseWcc,
      max: n,
      raiseAt: -2,
      easeAt: Math.max(2, margin + 1),
    });
    wccTarget = wcc.target;
    shift = wcc.moved;

    if ((last.wdcPos ?? 0) > 0) {
      const drv = driftBoardTarget({
        prev: prevDrv,
        actual: last.wdcPos,
        baseline: baseDrv,
        max: nDrivers,
        raiseAt: -3,
        easeAt: Math.max(3, margin + 2),
      });
      driverTarget = drv.target;
    } else {
      driverTarget = clampPos(prevDrv, nDrivers);
    }

    if (wcc.moved === "raised") {
      note = boardCopy(
        w,
        `El consejo sube el listón: el año pasado fuiste P${last.wccPos} y pedían P${prevWcc}. Ahora exigen P${wccTarget}.`,
        `The board raises the bar: last year you finished P${last.wccPos} against a P${prevWcc} target. They now want P${wccTarget}.`,
      );
    } else if (wcc.moved === "eased") {
      note = boardCopy(
        w,
        `El consejo afloja el objetivo tras un P${last.wccPos} (pedían P${prevWcc}). Este año basta con P${wccTarget}.`,
        `The board eases the target after a P${last.wccPos} (they wanted P${prevWcc}). This year P${wccTarget} is enough.`,
      );
    } else if (prevWcc !== wccTarget) {
      note = boardCopy(
        w,
        `El consejo ajusta el listón a P${wccTarget}: el proyecto ya no es el de hace un año.`,
        `The board trims the target to P${wccTarget}: the project is not last year's.`,
      );
    } else {
      note = boardCopy(
        w,
        `El consejo mantiene P${wccTarget} en constructores. El listón no se mueve sin un resultado claro.`,
        `The board keeps P${wccTarget} in constructors. The bar does not move without a clear result.`,
      );
    }
  }

  return {
    year: w.year,
    teamId: t.id,
    wccTarget,
    driverTarget,
    status: "pending",
    note,
    shift,
  };
}

export function forgiveMargin(diff: Difficulty): number {
  if (diff === "hard") return 0;
  if (diff === "normal") return 1;
  return 2;
}

export function fireSameYearGap(diff: Difficulty): number {
  if (diff === "hard") return 3;
  if (diff === "normal") return 4;
  return 5;
}

export function fireAfterMisses(diff: Difficulty): number {
  if (diff === "hard") return 1;
  if (diff === "normal") return 2;
  return 3;
}

export function evaluateObjective(
  w: GameWorld,
  log: SeasonLog,
): { objective: SeasonObjective; missed: number; fire: boolean; note: string } {
  const n = Math.max(2, log.wcc.length);
  const diff = difficultyOf(w);
  const prev = w.objective ?? makeSeasonObjective(w);
  const fallback: SeasonObjective = prev ?? {
    year: w.year,
    wccTarget: Math.ceil(n / 2),
    driverTarget: n,
    status: "pending",
  };
  const wccPos = log.wcc.findIndex((r) => r.teamId === w.playerTeamId) + 1 || n;
  const mine = log.wdc.filter((r) => r.teamId === w.playerTeamId);
  const driverPos = mine.length
    ? log.wdc.findIndex((r) => r.driverId === mine[0]!.driverId) + 1
    : n * 2;
  const wccGap = wccPos - fallback.wccTarget;
  const drvGap = driverPos - fallback.driverTarget;
  const margin = forgiveMargin(diff);
  const primaryMet = wccGap <= 0;
  const secondaryMet = drvGap <= 0;
  const primaryForgiven = !primaryMet && wccGap <= margin;
  const lastPlace = wccPos >= n;
  let status: ObjectiveStatus = "pending";
  let note = "";
  let missed = w.missedObjectives ?? 0;
  let fire = false;

  if (primaryMet && secondaryMet) {
    status = "met";
    missed = 0;
    note = "El consejo está conforme: constructores y el mejor piloto, en el blanco.";
  } else if (primaryMet) {
    status = "met";
    missed = 0;
    note =
      drvGap <= margin
        ? "Constructores cumplidos. El piloto se quedó justo, el consejo lo deja pasar."
        : "Constructores cumplidos. El rendimiento individual quedó corto, pero el mundial de equipos salva el año.";
  } else if (primaryForgiven) {
    status = "forgiven";
    missed = 0;
    note = `Te faltaron ${wccGap} puesto${wccGap === 1 ? "" : "s"} en constructores. El consejo perdona… esta vez.`;
  } else {
    status = "missed";
    missed += 1;
    const sameYear = lastPlace || wccGap >= fireSameYearGap(diff);
    if (sameYear) {
      fire = true;
      status = "fired";
      note = lastPlace
        ? "Últimos del mundial. El consejo no espera al invierno: quedás fuera."
        : `Muy lejos del objetivo (P${wccPos} vs P${fallback.wccTarget}). El consejo te echa este mismo año.`;
    } else if (missed >= fireAfterMisses(diff)) {
      fire = true;
      status = "fired";
      note = `Fallaste ${missed} objetivo${missed === 1 ? "" : "s"} seguido${missed === 1 ? "" : "s"}. El consejo corta.`;
    } else {
      note = `Objetivo fallido: P${wccPos} (pedían P${fallback.wccTarget} o mejor). El margen de perdón se achica.`;
    }
  }

  if (fire && w.rules?.allowFiring === false) {
    fire = false;
    status = "missed";
    note = `${note} El consejo no puede echarte: el reglamento te cubre.`;
  }

  return {
    objective: {
      ...fallback,
      year: w.year,
      teamId: fallback.teamId ?? w.playerTeamId,
      status,
      wccPos,
      driverPos,
      note,
    },
    missed,
    fire,
    note,
  };
}

export type LaunchBlock =
  | "decision"
  | "job"
  | "renewal"
  | "bid"
  | "offer"
  | "sponsor"
  | "seats"
  | "none";

export function launchBlock(w: GameWorld): LaunchBlock {
  if (seasonFinished(w)) return "none";
  if ((w.pendingJobOffers?.length ?? 0) > 0) return "job";
  if ((w.pendingRenewals?.length ?? 0) > 0) return "renewal";
  if ((w.pendingBids?.length ?? 0) > 0) return "bid";
  if (!isDriver(w) && !isSpec(w) && !isFree(w) && (w.pendingSponsorOffers?.length ?? 0) > 0) return "sponsor";
  if (isDriver(w) && ((w.pendingDriverOffers?.length ?? 0) > 0 || w.driverDeal)) return "offer";
  if (!isSpec(w) && !isFree(w) && !w.decisionTaken && !w.quietYear) return "decision";
  if (isMgr(w)) {
    const seats = w.drivers.filter((d) => d.teamId === w.playerTeamId && d.status === "f1");
    if (seats.length < 2) return "seats";
  }
  return "none";
}

export function slotLabel(w: GameWorld): string {
  if (isDriver(w)) {
    const me = w.drivers.find((d) => d.id === w.playerDriverId);
    return me?.name ?? "Piloto";
  }
  if (isSpec(w)) return "Espectador";
  if (isFree(w)) return "Team Principal libre";
  const team = w.teams.find((t) => t.id === w.playerTeamId);
  return team?.name ?? "Team Principal";
}

export function slotMode(w: GameWorld): "manager" | "driver" | "spectator" | "free" {
  if (isDriver(w)) return "driver";
  if (isSpec(w)) return "spectator";
  if (isFree(w)) return "free";
  return "manager";
}
