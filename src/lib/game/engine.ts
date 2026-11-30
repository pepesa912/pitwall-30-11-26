import {
  CALENDAR,
  DNF_REASONS,
  FIRST_NAMES,
  LAST_NAMES,
  NAME_NATS,
  POINTS,
  PROTECTED_TEAMS,
  PLAYER_DRIVER_ID,
  SAVE_VERSION,
  START_YEAR,
  TRACK_POOL,
  WCC_PRIZE,
  hydrateTrack,
  nationalityName,
  scoringTable,
} from "./data";
import { evaluateAchievements } from "./achievements";
import {
  difficultyOf,
  evaluateObjective,
  factoryDecay,
  isExtremeStrategySwitch,
  isPlayerAffected,
  launchBlock,
  makeSeasonObjective,
  playerDnfBonus,
  playerRaceBias,
  seasonFinished,
  seasonPaceOf,
  strategyMods,
  strategyOf,
} from "./career";
import {
  blankDriver,
  blankTeam,
  codeFromName,
  originalDatabase,
  uid,
  worldRules,
} from "./database";
import { eventsForYear, isStockDbId, mergeMissingTeams, stockPack } from "./packs";
import { applyScheduledChanges, applyScheduledRange, cloneScheduled, defaultScheduledChanges, joinNote, leaveNote, rebrandNote, scheduledFromDb } from "./schedule";
import {
  applyDefaultDeals,
  cloneSponsors,
  playerSponsorOffers,
  resolveSponsorDesk,
  sponsorIncome,
  teamDisplayName,
  tickSponsors,
} from "./sponsors";
import { isDriverDecisionId, makeDriverDecision, resolveDriverDecision } from "./driverDecisions";
import { age, carOverall, clamp, closeTeamStint, handoverTeam, money, MAX_RESERVES, openTeamStint, overall, reserveFreedOnTitularSign, seedTeamStints, snapshotTeamLooks, teamDrivers, teamReserves } from "./format";
import { Rng } from "./rng";
import {
  aiRenewContracts,
  aiConvinceRetirements,
  announceSeasonRetirements,
  applyDriverTraining as applyDriverTrainingSys,
  applyRetiredRust,
  applySeasonalSkillDrift,
  calendarNeedsDates,
  capContractYears,
  classifyNews,
  collectPlayerRenewals,
  collectPlayerRetireTalks,
  canTalkRetirement,
  convinceComebackChance,
  driverDevCap,
  driverMarketSalary,
  factoryDevPoints,
  firstFreeNumber,
  generateIncomingBids,
  isLastSeason,
  isSpectator,
  isDriverMode,
  isManagerFree,
  isManaging,
  managedTeamId,
  lastChampionId,
  makeSellOffer as makeSellOfferSys,
  recentDriverForm,
  refreshSalaryDemand,
  retirementExtraYears,
  retirementStayChance,
  rollSpontaneousComebacks,
  scheduleCalendar,
  signingBlockReason,
  sortByDate,
  teamTriedRetirement,
  usedRaceNumbers,
  yearsRetired,
} from "./systems";
import type {
  AcceptContext,
  CarStats,
  CustomTeamDraft,
  Decision,
  DecisionResult,
  DevAlloc,
  Driver,
  DriverContractOffer,
  DriverDeal,
  DriverTrainAlloc,
  GameDatabase,
  GamePhase,
  GameWorld,
  IncomingBid,
  JobOffer,
  NewsItem,
  NewsKind,
  OfferResult,
  RaceResult,
  RaceStrategy,
  RaceWeekend,
  SeasonLog,
  SeatRole,
  SellOffer,
  StockDbId,
  Team,
  TrackKind,
  WccRow,
  WdcRow,
} from "./types";

const NEWS_CAP = 400;

function keepNews(items: NewsItem[]) {
  return items.slice(0, NEWS_CAP);
}

function news(
  year: number,
  text: string,
  tone: NewsItem["tone"],
  rng: Rng,
  kind?: NewsKind,
): NewsItem {
  return { id: `n-${year}-${rng.int(1000, 999999)}`, year, text, tone, kind: kind ?? classifyNews(text) };
}

function bumpCar(car: CarStats, key: keyof CarStats, delta: number): CarStats {
  return { ...car, [key]: clamp(car[key] + delta) };
}

function addCar(car: CarStats, delta: Partial<CarStats>): CarStats {
  return {
    chassis: clamp(car.chassis + (delta.chassis ?? 0)),
    aero: clamp(car.aero + (delta.aero ?? 0)),
    pu: clamp(car.pu + (delta.pu ?? 0)),
    reliability: clamp(car.reliability + (delta.reliability ?? 0)),
  };
}

function pickDriverStrategy(d: Driver, rng: Rng): RaceStrategy {
  const pace = d.pace ?? 70;
  const racecraft = d.racecraft ?? 70;
  const consistency = d.consistency ?? 70;
  const lean = pace + racecraft - consistency * 1.15;
  if (lean > 86 && rng.chance(0.42)) return "aggressive";
  if (consistency >= 82 && pace + 3 < consistency && rng.chance(0.45)) return "conservative";
  const r = rng.next();
  if (r < 0.2) return "aggressive";
  if (r < 0.4) return "conservative";
  return "balanced";
}

function pickTeamStrategy(t: Team, rng: Rng): RaceStrategy {
  const reliability = t.car?.reliability ?? 70;
  const prestige = t.prestige ?? 70;
  if (prestige >= 88 && rng.chance(0.38)) return "aggressive";
  if (reliability >= 86 && rng.chance(0.4)) return "conservative";
  const r = rng.next();
  if (r < 0.22) return "aggressive";
  if (r < 0.44) return "conservative";
  return "balanced";
}

function seedWorldStrategies(w: GameWorld, rng: Rng): GameWorld {
  const playerTeam = !isSpectator(w) && !isDriverMode(w) && !isManagerFree(w) ? w.playerTeamId : "";
  const teams = w.teams.map((t) => {
    if (t.strategy) return t;
    if (t.id === playerTeam) return { ...t, strategy: "balanced" as const };
    return { ...t, strategy: pickTeamStrategy(t, rng) };
  });
  const drivers = w.drivers.map((d) => {
    if (d.strategy) return d;
    if (d.id === w.playerDriverId) return { ...d, strategy: "balanced" as const };
    return { ...d, strategy: pickDriverStrategy(d, rng) };
  });
  return { ...w, teams, drivers };
}

export function applyStrategyChoice(w: GameWorld, kind: "driver" | "team", next: RaceStrategy): GameWorld {
  const strategy = strategyOf(next);
  const rng = new Rng(w.seed);
  if (kind === "team") {
    const id = managedTeamId(w);
    if (!id) return w;
    const teams = w.teams.map((t) => (t.id === id ? { ...t, strategy } : t));
    return { ...w, teams, seed: rng.state() };
  }
  const me = playerDriver(w);
  if (!me) return w;
  const prev = strategyOf(me.strategy);
  const extreme = isExtremeStrategySwitch(prev, strategy);
  const drivers = w.drivers.map((d) => {
    if (d.id !== me.id) return d;
    if (!extreme) return { ...d, strategy };
    return {
      ...d,
      strategy,
      pace: clamp(Math.round(d.pace) - 1),
      racecraft: clamp(Math.round(d.racecraft) - 1),
      consistency: clamp(Math.round(d.consistency) - 1),
    };
  });
  const label = (s: RaceStrategy) =>
    s === "aggressive" ? "agresivo" : s === "conservative" ? "conservador" : "equilibrado";
  const newsItems = extreme
    ? [
        news(
          w.year,
          `Pasaste de ${label(prev)} a ${label(strategy)} de un salto. El cuerpo se resiente: ritmo y constancia bajan un poco.`,
          "bad",
          rng,
          "career",
        ),
        ...w.news,
      ]
    : w.news;
  return { ...w, drivers, news: keepNews(newsItems), seed: rng.state() };
}

export function seedFrom(n = Date.now()) {
  return (n ^ 0x9e3779b9) >>> 0;
}

function applyAnnounceAndConvince(w: GameWorld, rng: Rng): GameWorld {
  const announced = announceSeasonRetirements(w, rng);
  let next: GameWorld = { ...w, drivers: announced.drivers };
  for (const n of announced.notes) {
    next.news = [news(next.year, n.text, n.tone, rng, "career"), ...next.news];
  }
  const convinced = aiConvinceRetirements(next, rng);
  next = { ...next, drivers: convinced.drivers };
  for (const n of convinced.notes) {
    next.news = [news(next.year, n.text, n.tone, rng, "career"), ...next.news];
  }
  next.news = keepNews(next.news);
  return next;
}

export function createWorld(
  playerTeamId: string,
  seed: number,
  opts?: {
    spectator?: boolean;
    driverMode?: boolean;
    managerFree?: boolean;
    playerName?: string;
    playerNumber?: number;
    playerNationality?: string;
    playerManagerName?: string;
    database?: GameDatabase;
    customTeam?: CustomTeamDraft;
    usedEditedDb?: boolean;
    dbId?: string;
    dbName?: string;
    dbVersion?: string;
    slotName?: string;
    difficulty?: GameWorld["difficulty"];
    seasonPace?: GameWorld["seasonPace"];
    locale?: GameWorld["locale"];
  },
): GameWorld {
  const rng = new Rng(seed);
  const driverMode = Boolean(opts?.driverMode);
  const managerFree = Boolean(opts?.managerFree) && !driverMode;
  const spectator = !driverMode && !managerFree && (Boolean(opts?.spectator) || (!playerTeamId && !opts?.customTeam));
  const db = opts?.database ?? originalDatabase();
  const rules = worldRules({ rules: db.rules });
  const startYear = db.startYear ?? START_YEAR;
  const stockId: StockDbId = isStockDbId(db.stockId) ? db.stockId : "2026-original";
  const meta = stockPack(stockId);
  const historicalTransitions = Boolean(db.supportsHistorical && db.historicalTransitions);
  const managerName = (opts?.playerManagerName ?? opts?.customTeam?.managerName ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const activeIds = new Set(db.initialTeamIds.length ? db.initialTeamIds : db.teams.filter((t) => t.active).map((t) => t.id));

  let teams: Team[] = applyDefaultDeals(
    db.teams.map((t) => {
      const jitter = () => rng.int(-3, 3);
      const onGrid = activeIds.has(t.id);
      return {
        ...t,
        origin: t.origin ?? (onGrid ? "grid" : "newcomer"),
        recentWcc: t.recentWcc ?? [],
        active: onGrid,
        car: {
          chassis: clamp(t.car.chassis + (onGrid ? jitter() : 0)),
          aero: clamp(t.car.aero + (onGrid ? jitter() : 0)),
          pu: clamp(t.car.pu + (onGrid ? jitter() : 0)),
          reliability: clamp(t.car.reliability + (onGrid ? rng.int(-2, 2) : 0)),
        },
        budget: t.budget + (onGrid ? rng.int(-8, 8) : 0),
        sponsors: t.sponsors?.map((d) => ({ ...d })),
      };
    }),
    db.sponsors,
    stockId,
  );
  teams = seedTeamStints(teams, startYear);
  let drivers = db.drivers.map((d) => ({ ...d }));
  const trackPool = (db.tracks.length ? db.tracks : TRACK_POOL).map((r) => hydrateTrack(r));
  const calIds = db.initialTrackIds.filter((id) => trackPool.some((t) => t.id === id));
  const opening = (calIds.length ? calIds : CALENDAR.map((r) => r.id))
    .map((id) => trackPool.find((t) => t.id === id))
    .filter((t): t is RaceWeekend => Boolean(t));
  const calendar = scheduleCalendar(opening.length ? opening : CALENDAR.map((r) => ({ ...r })), rng, false);

  let customTeamFlag = false;
  let customId = "";
  if (opts?.customTeam && !driverMode && !spectator) {
    const draft = opts.customTeam;
    const name = draft.name.trim().replace(/\s+/g, " ").slice(0, 28) || "Escudería libre";
    customId = uid("custom");
    const car = {
      chassis: clamp(draft.car.chassis, 50, 95),
      aero: clamp(draft.car.aero, 50, 95),
      pu: clamp(draft.car.pu, 50, 95),
      reliability: clamp(draft.car.reliability, 50, 95),
    };
    const ov = carOverall(car);
    const team = blankTeam({
      id: customId,
      name,
      shortName: name.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 3).padEnd(3, "X"),
      color: draft.color || "#C41E3A",
      engine: draft.engine?.trim() || "Independiente",
      country: (draft.country ?? "INT").slice(0, 3).toUpperCase(),
      prestige: clamp(ov - 6, 48, 88),
      budget: Math.round(88 + ov * 0.7),
      factory: clamp(4 + Math.round((ov - 70) / 8), 3, 8),
      car,
      morale: 82,
      active: true,
      joinYear: startYear,
      brief: "Proyecto propio. Entras a competir con la parrilla, no a reemplazarla.",
      challenge: 5,
      origin: "newcomer",
      custom: true,
    });
    teams = [...teams, team];
    const usedNums = usedRaceNumbers(drivers);
    const titulars = draft.drivers.filter((pd) => (pd.role ?? "f1") === "f1").slice(0, 2);
    const reserves = draft.drivers.filter((pd) => pd.role === "reserve").slice(0, MAX_RESERVES);

    const place = (pd: CustomTeamDraft["drivers"][number], status: "f1" | "reserve", i: number) => {
      if (pd.existingId) {
        const found = drivers.find((d) => d.id === pd.existingId);
        if (!found) return;
        const wanted = pd.number >= 2 && pd.number <= 99 ? pd.number : found.number;
        const number = wanted !== found.number && usedNums.has(wanted) ? firstFreeNumber(usedNums, wanted) : wanted;
        usedNums.add(number);
        drivers = drivers.map((d) =>
          d.id === found.id
            ? {
                ...d,
                teamId: customId,
                status,
                number,
                contractYears: Math.max(2, d.contractYears || 2),
                salary: Math.max(d.salary, d.salaryDemand, 0.8),
                morale: Math.max(d.morale, 78),
              }
            : d.teamId === customId && d.id !== found.id && d.status === status
              ? d
              : d,
        );
        return;
      }
      const rawName = pd.name.trim().replace(/\s+/g, " ");
      if (rawName.length < 2) return;
      const wanted = pd.number >= 2 && pd.number <= 99 ? pd.number : 10 + i;
      const number = usedNums.has(wanted) ? firstFreeNumber(usedNums, wanted) : wanted;
      usedNums.add(number);
      const drv = blankDriver(startYear, {
        id: uid("cd"),
        name: rawName.slice(0, 40),
        code: codeFromName(rawName),
        number,
        nationality: (pd.nationality || "INT").slice(0, 3).toUpperCase(),
        birthYear: startYear - clamp(pd.age, 17, 42),
        pace: clamp(pd.pace, 50, 99),
        racecraft: clamp(pd.racecraft, 50, 99),
        wet: clamp(pd.wet, 50, 99),
        development: clamp(pd.development, 50, 99),
        consistency: clamp(pd.consistency, 50, 99),
        potential: clamp(pd.potential, 60, 99),
        reputation: 58,
        salaryDemand: 1.4,
        status,
        teamId: customId,
        contractYears: 2,
        salary: status === "reserve" ? 0.6 : 1.2,
        morale: 86,
      });
      drivers = [...drivers, drv];
    };

    titulars.forEach((pd, i) => place(pd, "f1", i));
    reserves.forEach((pd, i) => place(pd, "reserve", i + 2));
    customTeamFlag = true;
    playerTeamId = customId;
  }

  const chosen =
    driverMode || (!spectator && !managerFree) ? teams.find((t) => t.id === playerTeamId) ?? null : null;
  const quietYear = spectator || managerFree ? true : rng.chance(0.18);
  const bossAge = !driverMode && !spectator ? rng.int(30, 50) : undefined;
  const managerBirthYear = bossAge != null ? startYear - bossAge : undefined;
  const rawManagerNat = (opts?.playerNationality ?? "ARG").trim().toUpperCase();
  const managerNationality =
    !driverMode && !spectator && rawManagerNat.length === 3 ? rawManagerNat : undefined;
  const managerNatLabel = nationalityName(managerNationality);

  let playerDriverId: string | undefined;
  if (driverMode && chosen) {
    const usedNums = usedRaceNumbers(drivers);
    const wanted = opts?.playerNumber && opts.playerNumber >= 2 && opts.playerNumber <= 99 ? opts.playerNumber : 18;
    const number = usedNums.has(wanted) ? firstFreeNumber(usedNums, wanted) : wanted;
    const rawName = (opts?.playerName ?? "").trim().replace(/\s+/g, " ");
    const name = rawName.length >= 2 ? rawName.slice(0, 40) : "Alex Rivera";
    const rawNat = (opts?.playerNationality ?? "ARG").trim().toUpperCase();
    const nationality = rawNat.length === 3 ? rawNat : "ARG";
    const player: Driver = {
      id: PLAYER_DRIVER_ID,
      name,
      code: codeFrom(name),
      number,
      nationality,
      birthYear: startYear - 18,
      pace: clamp(78 + rng.int(-2, 2)),
      racecraft: clamp(76 + rng.int(-2, 3)),
      wet: clamp(75 + rng.int(-3, 4)),
      development: clamp(94 + rng.int(-2, 2)),
      consistency: clamp(74 + rng.int(-2, 3)),
      potential: 99,
      reputation: clamp(52 + rng.int(-3, 4)),
      salaryDemand: 0.6,
      status: "reserve",
      teamId: chosen.id,
      contractYears: 2,
      salary: 0.5,
      morale: 88,
      careerWins: 0,
      championships: 0,
      generated: true,
      strategy: "balanced",
    };
    drivers = drivers.map((d) => {
      if (d.teamId !== chosen.id || d.status !== "reserve") return d;
      const existing = teamReserves(drivers, chosen.id);
      if (existing.length < MAX_RESERVES) return d;
      const weakest = [...existing].sort((a, b) => overall(a) - overall(b))[0];
      if (weakest && d.id === weakest.id) {
        return { ...d, status: "f2" as const, contractYears: 0, salary: 0, teamId: chosen.id };
      }
      return d;
    });
    drivers = [...drivers, player];
    playerDriverId = PLAYER_DRIVER_ID;
  }

  const intro = spectator
    ? `Sigues el mundial ${startYear} desde el paddock, sin un muro que dirigir. ${teams.filter((t) => t.active).length} equipos y ${calendar.length} grandes premios.`
    : managerFree
      ? `Empiezas como Team Principal libre${managerName ? `, ${managerName}` : ""}${managerNatLabel ? ` (${managerNatLabel})` : ""}, a los ${bossAge} años. No diriges a nadie todavía: si alguien se interesa, te llamarán al box.`
      : driverMode && chosen
        ? `Tienes 18 años, licencia ${nationalityName(nationality)}, y debutas como reserva de ${chosen.name}. El paddock aún no te conoce. El potencial, sí: hay quien dice que puedes ser el más grande de la historia.`
        : customTeamFlag && chosen
          ? `Fundas ${chosen.name} a los ${bossAge} años${managerNatLabel ? `, ${managerNatLabel}` : ""}, y entras a la parrilla con ${teams.filter((t) => t.active).length} equipos. Nadie te regala el ritmo.`
          : `Eres jefe de equipo de ${chosen!.name}${managerName ? `, ${managerName}` : ""}${managerNatLabel ? ` (${managerNatLabel})` : ""}, a los ${bossAge} años. ${startYear === 2025 ? "Temporada 2025." : "Nueva era reglamentaria,"} ${teams.filter((t) => t.active).length} equipos y ${calendar.length} grandes premios.`;
  let world: GameWorld = {
    version: SAVE_VERSION,
    year: startYear,
    playerTeamId: spectator || managerFree ? "" : playerTeamId,
    seed: rng.state(),
    teams,
    drivers,
    calendar,
    trackPool,
    rules,
    customTeam: customTeamFlag,
    usedEditedDb: Boolean(opts?.usedEditedDb) || Boolean(opts?.dbId?.startsWith("edit:")),
    dbId: opts?.dbId,
    dbName: opts?.dbName ?? db.packName ?? meta.name,
    dbVersion: opts?.dbVersion ?? db.packVersion ?? meta.version,
    stockId,
    startYear,
    historicalTransitions,
    scheduledChanges: scheduledFromDb(db),
    scheduledChangesEnabled: db.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(db.allowExtraOnScheduled),
    sponsors: cloneSponsors(db.sponsors),
    pendingSponsorOffers: [],
    playerName: driverMode ? undefined : managerName || undefined,
    seasonLog: null,
    archive: [],
    history: [],
    news: [news(startYear, intro, "neutral", rng, driverMode ? "career" : "other")],
    pendingDecision: null,
    lastDecisionResult: null,
    decisionTaken: quietYear,
    decisionIdsThisYear: [],
    quietYear,
    pendingJobOffers: [],
    pendingRenewals: [],
    pendingRetireTalks: [],
    pendingBids: [],
    pendingDriverOffers: [],
    driverDeal: null,
    lastChampionId: startYear <= 2025 ? "verstappen" : "norris",
    devSpent: false,
    driverDevSpent: false,
    titlesWcc: 0,
    titlesWdc: 0,
    retired: false,
    spectator,
    driverMode,
    managerFree,
    exDriver: false,
    exDriverId: undefined,
    managerBirthYear,
    managerNationality,
    playerDriverId,
    nextDriverSeq: 100,
    nextGridShake: startYear + rng.int(1, 3),
    nextCalendarShake: startYear + rng.int(1, 3),
    freshAchievements: [],
    exitRequested: false,
    difficulty: opts?.difficulty === "normal" || opts?.difficulty === "hard" ? opts.difficulty : "easy",
    locale: opts?.locale === "en" ? "en" : "es",
    seasonPace: opts?.seasonPace === "race" ? "race" : "season",
    objective: null,
    missedObjectives: 0,
    seasonSim: null,
    autoLaunchAfterDecision: false,
    firedThisYear: false,
    slotName: opts?.slotName,
    phase: "hub",
    playPhase: "hub",
    hubTab: "oficina",
  };
  world = fillAiSeats(world, rng, !customTeamFlag);
  if (world.scheduledChangesEnabled !== false) {
    const opening = applyScheduledChanges(world, startYear);
    if (opening.applied) {
      world = {
        ...world,
        teams: opening.teams,
        drivers: opening.drivers,
        calendar: opening.calendar,
        playerTeamId: opening.playerTeamId,
        managerFree: opening.managerFree,
      };
      for (const n of opening.notes) {
        const text = (n.text ?? "").trim();
        if (!text) continue;
        world.news.unshift(news(startYear, text, n.tone, rng, n.kind));
      }
    }
  }
  world = applyAnnounceAndConvince(world, rng);
  if (!spectator && !managerFree && !quietYear) {
    world.pendingDecision = makeDecision(world, rng);
    world.decisionTaken = false;
    world.phase = "hub";
  } else if (!spectator && !managerFree && quietYear) {
    world.news.unshift(
      news(
        startYear,
        driverMode
          ? "Invierno tranquilo: no hay decisiones personales este año. La temporada puede salir cuando estés listo."
          : "Invierno tranquilo: no hay decisiones de paddock este año. La temporada puede salir cuando el muro esté listo.",
        "neutral",
        rng,
        "decision",
      ),
    );
  }
  const renewed = aiRenewContracts(world, rng);
  world.drivers = renewed.drivers.map((d) => (d.id === PLAYER_DRIVER_ID ? d : { ...d, lastDealYear: undefined }));
  for (const n of renewed.notes) {
    world.news.unshift(news(startYear, n.text, n.tone, rng, "contract"));
  }
  world.pendingRetireTalks = spectator || driverMode || managerFree ? [] : collectPlayerRetireTalks(world);
  world.objective = makeSeasonObjective(world);
  world = seedWorldStrategies(world, rng);
  if (!spectator && !driverMode && !managerFree && world.playerTeamId) {
    world.pendingSponsorOffers = playerSponsorOffers(world, rng);
  }
  world.news = keepNews(world.news);
  world.seed = rng.state();
  return world;
}

export function isSpectatorWorld(w: GameWorld) {
  return isSpectator(w);
}

export function playerDriver(w: GameWorld) {
  if (!w.playerDriverId) return undefined;
  return w.drivers.find((d) => d.id === w.playerDriverId);
}

export function playerTeam(w: GameWorld) {
  return w.teams.find((t) => t.id === w.playerTeamId) ?? w.teams.find((t) => t.active) ?? w.teams[0]!;
}

export function devPoints(w: GameWorld) {
  return factoryDevPoints(w);
}

function teamPower(t: Team) {
  return t.prestige * 0.55 + carOverall(t.car) * 0.45;
}

export type PoachTerms = {
  poach: boolean;
  seller: Team | null;
  demand: number;
  buyout: number;
  minRatio: number;
  fromWeaker: boolean;
};

export function poachTerms(w: GameWorld, driver: Driver, role: SeatRole = "f1"): PoachTerms {
  const team = playerTeam(w);
  const seller =
    driver.teamId && driver.teamId !== team.id
      ? (w.teams.find((t) => t.id === driver.teamId) ?? null)
      : null;
  const poach = Boolean(
    seller &&
      seller.active &&
      (driver.status === "f1" || driver.status === "reserve") &&
      driver.contractYears > 0,
  );
  if (!poach || !seller) {
    const demand = driverMarketSalary(w, driver, role, team);
    return {
      poach: false,
      seller: null,
      demand,
      buyout: 0,
      minRatio: role === "reserve" ? 0.55 : 0.72,
      fromWeaker: false,
    };
  }

  const buyerP = teamPower(team);
  const sellerP = teamPower(seller);
  const fromWeaker = buyerP > sellerP + 6;
  const fromStronger = sellerP > buyerP + 8;
  const years = Math.max(1, driver.contractYears);
  const current = Math.max(driver.salary, 0.5);
  const ov = overall(driver);
  const star = ov >= 90 || driver.reputation >= 90;

  let salaryMul = 1.32;
  let buyoutMul = 0.55;
  let minRatio = 0.94;
  if (fromWeaker) {
    salaryMul = 1.08;
    buyoutMul = 0.3;
    minRatio = 0.86;
  } else if (fromStronger) {
    salaryMul = 1.58;
    buyoutMul = 0.74;
    minRatio = 1.04;
  }
  if (star) {
    salaryMul += 0.12;
    buyoutMul += 0.08;
    minRatio += 0.04;
  }
  if (years >= 3) {
    salaryMul += 0.1;
    minRatio += 0.08;
  }
  if (role === "reserve") {
    salaryMul = Math.max(0.55, salaryMul * 0.55);
    buyoutMul *= 0.65;
    minRatio = Math.min(minRatio, 0.72);
  }

  const demand =
    Math.round(Math.max(driverMarketSalary(w, driver, role, team) * (fromWeaker ? 1.02 : 1.16), current * salaryMul) * 10) / 10;
  const buyout = Math.round(current * years * buyoutMul * 10) / 10;
  return { poach: true, seller, demand, buyout, minRatio, fromWeaker };
}

function branded(w: GameWorld, team: Team | undefined | null) {
  if (!team) return "la escudería";
  return teamDisplayName(team, w.sponsors, true);
}

function displaceTitularToReserve(
  drivers: Driver[],
  teamId: string,
  titularId: string,
  incomingId: string,
  opts?: { year?: number; charge?: boolean },
): { drivers: Driver[]; released?: Driver; buyout: number } {
  let next = drivers.map((d) =>
    d.id === titularId
      ? { ...d, status: "reserve" as const, morale: clamp(d.morale - 4, 20, 99) }
      : d,
  );
  const preexisting = drivers.filter(
    (d) => d.teamId === teamId && d.status === "reserve" && d.id !== incomingId && d.id !== titularId,
  );
  const weakest = reserveFreedOnTitularSign(preexisting);
  if (!weakest) return { drivers: next, buyout: 0 };
  const buyout = opts?.charge
    ? Math.round(weakest.salary * weakest.contractYears * 0.45 * 10) / 10
    : 0;
  next = next.map((d) =>
    d.id === weakest.id
      ? {
          ...d,
          status: "free" as const,
          teamId: null,
          contractYears: 0,
          salary: 0,
          morale: clamp(d.morale - 8, 20, 99),
          ...(opts?.year != null ? { releasedByPlayerYear: opts.year } : {}),
        }
      : d,
  );
  return { drivers: next, released: weakest, buyout };
}

export function evaluateOffer(
  w: GameWorld,
  driverId: string,
  offer: AcceptContext,
): OfferResult {
  const driver = w.drivers.find((d) => d.id === driverId);
  const team = playerTeam(w);
  const role = offer.role ?? "f1";
  if (!driver) return { ok: false, reason: "Piloto no encontrado." };
  if (driver.status === "retired")
    return { ok: false, reason: "Está retirado." };

  const isOurs = driver.teamId === team.id;
  if (!isOurs) {
    const blocked = signingBlockReason(w, driver);
    if (blocked) return { ok: false, reason: blocked };
  }

  const terms = poachTerms(w, driver, role);
  if (driver.teamId && driver.teamId !== team.id && driver.contractYears > 0 && !terms.poach) {
    return {
      ok: false,
      reason: `Sigue a contrato con ${w.teams.find((t) => t.id === driver.teamId)?.name} (${driver.contractYears} ${driver.contractYears === 1 ? "año" : "años"}).`,
    };
  }

  const seats = teamDrivers(w.drivers, team.id);
  const reserves = teamReserves(w.drivers, team.id);
  const reserve = reserves[0] ?? null;
  const isOurF1 = isOurs && driver.status === "f1";
  const isOurReserve = isOurs && driver.status === "reserve";
  const roster = [...seats, ...reserves];
  const replacing = offer.replacing ? roster.find((d) => d.id === offer.replacing) : undefined;

  if (role === "reserve") {
    if (isOurReserve && !offer.replacing) {
      // renewal as reserve
    } else if (reserves.length >= MAX_RESERVES && !reserves.some((d) => d.id === driver.id) && !replacing) {
      return { ok: false, reason: "Ya tienes dos reservas. Elige a quién sustituir." };
    }
  } else {
    const freeSeat = seats.length < 2 || Boolean(replacing) || isOurF1;
    if (!freeSeat) {
      return { ok: false, reason: "No hay asiento libre. Elige a quién sustituir." };
    }
  }

  if (offer.years < 1 || offer.years > 5)
    return { ok: false, reason: "El contrato debe durar entre 1 y 5 años." };

  if (isLastSeason(driver, w.year) && offer.years > 1) {
    return {
      ok: false,
      reason: "Ha anunciado que esta es su última temporada. Solo firmaría un año, a menos que lo convenzas de seguir.",
    };
  }

  if (isOurs && driver.contractYears > 0) {
    if (offer.years < driver.contractYears) {
      return {
        ok: false,
        reason: `La renovación no puede ser más corta que el contrato actual (${driver.contractYears} ${driver.contractYears === 1 ? "año" : "años"}).`,
      };
    }
    if (offer.years === driver.contractYears && Math.abs(offer.salary - driver.salary) < 0.05) {
      return {
        ok: false,
        reason: "Si la duración es la misma, el salario tiene que ser distinto al actual.",
      };
    }
  }

  const driverAge = age(driver, w.year);
  if (driverAge >= 42 && offer.years >= 3)
    return { ok: false, reason: "A su edad no quiere un contrato tan largo." };
  if (driverAge >= 38 && offer.years >= 4)
    return { ok: false, reason: "Prefiere un acuerdo más corto." };

  const car = carOverall(team.car);
  const ov = overall(driver);
  const ambition = driver.reputation;
  const prestigeGap = ambition - team.prestige;
  const demand = terms.demand;
  const salaryRatio = offer.salary / Math.max(0.5, demand);

  if (role === "f1" && prestigeGap > 22 && car < ov - 6 && salaryRatio < 1.35 && !terms.fromWeaker) {
    return {
      ok: false,
      reason: "No ve el proyecto a su altura. Sube el salario o espera a tener mejor coche.",
    };
  }
  if (salaryRatio < terms.minRatio) {
    if (terms.poach && terms.seller) {
      const floor = Math.round(demand * terms.minRatio * 10) / 10;
      return {
        ok: false,
        reason: terms.fromWeaker
          ? `Viene de un muro más débil, pero aún pide ${money(floor)} para irse de ${terms.seller.shortName}.`
          : `Fichar de ${terms.seller.name} es caro. Pide cerca de ${money(demand)} (ahora cobra ${money(driver.salary)}).`,
      };
    }
    return { ok: false, reason: "El salario está muy por debajo de lo que pide." };
  }
  if (role === "f1" && salaryRatio < 0.88 && prestigeGap > 8 && !terms.poach) {
    return { ok: false, reason: "Quiere más dinero para compensar el paso atrás." };
  }
  if (terms.poach && driver.contractYears >= 4 && salaryRatio < 1.12) {
    return { ok: false, reason: "Le quedan demasiados años de contrato. Sube el sueldo o espera a que expire." };
  }
  if (
    terms.poach &&
    terms.seller &&
    !terms.fromWeaker &&
    terms.seller.prestige > team.prestige + 16 &&
    salaryRatio < 1.18
  ) {
    return { ok: false, reason: "No deja un equipo más fuerte sin una prima clara." };
  }
  if (role === "f1" && ov >= 90 && offer.years === 1 && driverAge < 34) {
    return { ok: false, reason: "Un piloto de este calibre pide al menos dos años." };
  }
  if (role === "reserve" && ov >= 92) {
    return { ok: false, reason: "Un piloto de este calibre no se sienta de reserva." };
  }

  const overflow =
    role === "f1" && replacing && replacing.status === "f1"
      ? reserveFreedOnTitularSign(reserves, driver.id)
      : undefined;
  const replaceCost =
    role === "f1" && replacing && replacing.status === "f1"
      ? overflow
        ? overflow.salary * overflow.contractYears * 0.45
        : 0
      : replacing
        ? replacing.salary * replacing.contractYears * 0.45
        : 0;
  const firstYearCost = offer.salary + replaceCost + terms.buyout;
  if (team.budget < firstYearCost) {
    return {
      ok: false,
      reason: terms.buyout
        ? `No hay caja. Hace falta ${Math.ceil(firstYearCost)} M€ este año (cláusula ${money(terms.buyout)}).`
        : `No hay caja. Hace falta ${Math.ceil(firstYearCost)} M€ este año.`,
    };
  }

  if (terms.poach && terms.seller) {
    return {
      ok: true,
      reason: terms.fromWeaker
        ? `De acuerdo. Sale de un proyecto más débil. Cláusula ${money(terms.buyout)}; ${terms.seller.shortName} buscará recambio.`
        : `De acuerdo. Pide más que su sueldo actual. Cláusula ${money(terms.buyout)}; ${terms.seller.shortName} cubrirá el asiento.`,
    };
  }

  if (role === "f1" && replacing && replacing.status === "f1") {
    return {
      ok: true,
      reason: overflow
        ? `De acuerdo. ${replacing.name} pasa a reserva y ${overflow.name} (menor OVR) queda libre.`
        : `De acuerdo. ${replacing.name} pasa a reserva.${reserves.length ? " La reserva que ya estaba se mantiene." : ""}`,
    };
  }

  return {
    ok: true,
    reason: role === "reserve" ? "De acuerdo. Firmará como reserva." : "De acuerdo. Firmará el contrato.",
  };
}

function pickReplacement(
  drivers: Driver[],
  team: Team,
  year: number,
  playerTeamId: string,
  rng: Rng,
  skipDriverId?: string,
): Driver | null {
  const pool = drivers
    .filter(
      (d) =>
        d.id !== skipDriverId &&
        (d.status === "free" ||
          d.status === "f2" ||
          (d.status === "reserve" && d.teamId !== playerTeamId && d.teamId !== team.id)),
    )
    .filter((d) => willAiSign(d, team, year));
  if (!pool.length) return null;
  const ranked = [...pool].sort((a, b) => {
    const sa =
      overall(a) +
      (team.academy.includes(a.id) ? 7 : 0) +
      (a.teamId === team.id ? 3 : 0) +
      (a.status === "reserve" ? 1 : 0) -
      age(a, year) * 0.12;
    const sb =
      overall(b) +
      (team.academy.includes(b.id) ? 7 : 0) +
      (b.teamId === team.id ? 3 : 0) +
      (b.status === "reserve" ? 1 : 0) -
      age(b, year) * 0.12;
    return sb - sa;
  });
  return ranked[0] ?? null;
}

function fillTeamVacancy(
  drivers: Driver[],
  team: Team,
  year: number,
  playerTeamId: string,
  rng: Rng,
  nextSeq: number,
  skipDriverId?: string,
): { drivers: Driver[]; nextSeq: number; signed: Driver | null } {
  const seats = drivers.filter((d) => d.teamId === team.id && d.status === "f1");
  if (seats.length >= 2) return { drivers, nextSeq, signed: null };
  const pick = pickReplacement(drivers, team, year, playerTeamId, rng, skipDriverId);
  if (pick) {
    const years = capContractYears(pick, rng.int(1, pick.reputation > 85 ? 3 : 4), year);
    const salary = Math.round(pick.salaryDemand * rng.float(0.9, 1.12) * 10) / 10;
    const next = drivers.map((d) =>
      d.id === pick.id
        ? {
            ...d,
            status: "f1" as const,
            teamId: team.id,
            contractYears: years,
            salary,
            lastDealYear: year,
          }
        : d,
    );
    return { drivers: next, nextSeq, signed: pick };
  }
  const junior = generateJunior(
    { year, drivers, nextDriverSeq: nextSeq, teams: [team] } as GameWorld,
    rng,
    team.id,
  );
  junior.status = "f1";
  junior.teamId = team.id;
  junior.contractYears = rng.int(1, 3);
  junior.salary = junior.salaryDemand;
  junior.lastDealYear = year;
  return { drivers: [...drivers, junior], nextSeq: nextSeq + 1, signed: junior };
}

export function signDriver(
  w: GameWorld,
  driverId: string,
  offer: AcceptContext,
): { world: GameWorld; result: OfferResult } {
  const result = evaluateOffer(w, driverId, offer);
  if (!result.ok) return { world: w, result };
  const rng = new Rng(w.seed);
  const team = playerTeam(w);
  let drivers = w.drivers.map((d) => ({ ...d }));
  let teams = w.teams.map((t) => ({ ...t }));
  const newsItems = [...w.news];
  let nextSeq = w.nextDriverSeq;
  const role = offer.role ?? "f1";
  const liveDriver = drivers.find((d) => d.id === driverId)!;
  const terms = poachTerms(w, liveDriver, role);
  const seller = terms.seller;
  const isOurs = liveDriver.teamId === team.id;
  const asReserve = role === "reserve";

  if (offer.replacing) {
    const out = drivers.find((d) => d.id === offer.replacing);
    if (out && out.teamId === team.id) {
      if (!asReserve) {
        const moved = displaceTitularToReserve(drivers, team.id, out.id, driverId, {
          year: w.year,
          charge: true,
        });
        drivers = moved.drivers;
        if (moved.buyout) {
          teams = teams.map((t) =>
            t.id === team.id ? { ...t, budget: Math.round((t.budget - moved.buyout) * 10) / 10 } : t,
          );
        }
        newsItems.unshift(
          news(w.year, `${out.name} pasa a reserva.`, "neutral", rng, "contract"),
        );
        if (moved.released) {
          newsItems.unshift(
            news(
              w.year,
              `${moved.released.name} queda libre (menor OVR de las reservas).${moved.buyout ? ` Cláusula: ${moved.buyout.toFixed(1)} M€.` : ""}`,
              "bad",
              rng,
              "contract",
            ),
          );
        }
      } else {
        const swap = Boolean(offer.swap) || isOurs;
        if (swap) {
          drivers = drivers.map((d) =>
            d.id === out.id
              ? {
                  ...d,
                  status: "f1" as const,
                  morale: clamp(d.morale - 3, 20, 99),
                }
              : d,
          );
          newsItems.unshift(
            news(w.year, `${out.name} pasa a titular para no quedar libre.`, "neutral", rng, "contract"),
          );
        } else {
          const buyout = Math.round(out.salary * out.contractYears * 0.45 * 10) / 10;
          teams = teams.map((t) =>
            t.id === team.id ? { ...t, budget: Math.round((t.budget - buyout) * 10) / 10 } : t,
          );
          drivers = drivers.map((d) =>
            d.id === out.id
              ? {
                  ...d,
                  status: "free" as const,
                  teamId: null,
                  contractYears: 0,
                  salary: 0,
                  morale: clamp(d.morale - 12, 20, 99),
                  releasedByPlayerYear: w.year,
                }
              : d,
          );
          newsItems.unshift(
            news(w.year, `${out.name} queda libre. Cláusula: ${buyout.toFixed(1)} M€.`, "bad", rng, "contract"),
          );
        }
      }
    }
  }

  if (terms.poach && seller) {
    teams = teams.map((t) => {
      if (t.id === team.id) return { ...t, budget: Math.round((t.budget - terms.buyout) * 10) / 10 };
      if (t.id === seller.id) return { ...t, budget: Math.round((t.budget + terms.buyout * 0.55) * 10) / 10 };
      return t;
    });
  }

  const driver = drivers.find((d) => d.id === driverId)!;
  const wasOurs = driver.teamId === team.id;
  drivers = drivers.map((d) =>
    d.id === driverId
      ? {
          ...d,
          status: asReserve ? ("reserve" as const) : ("f1" as const),
          teamId: team.id,
          contractYears: offer.years,
          salary: offer.salary,
          salaryDemand: Math.round((asReserve ? Math.max(d.salaryDemand, offer.salary / 0.45) : offer.salary) * 10) / 10,
          morale: clamp(d.morale + (wasOurs ? 4 : asReserve ? 6 : 10), 20, 99),
          lastDealYear: w.year,
        }
      : d,
  );
  teams = teams.map((t) =>
    t.id === team.id
      ? { ...t, budget: Math.round((t.budget - offer.salary * (asReserve ? 0.08 : 0.15)) * 10) / 10 }
      : t,
  );

  let replacementNote = "";
  if (terms.poach && seller) {
    const filled = fillTeamVacancy(drivers, seller, w.year, managedTeamId(w), rng, nextSeq, w.playerDriverId);
    drivers = filled.drivers;
    nextSeq = filled.nextSeq;
    if (filled.signed) {
      replacementNote = ` ${seller.shortName} cubre el asiento con ${filled.signed.name}.`;
    }
  }

  const seatWord = asReserve ? "como reserva" : "";
  const origin =
    terms.poach && seller ? ` procedente de ${seller.name}` : "";
  newsItems.unshift(
    news(
      w.year,
      wasOurs
        ? `${driver.name} renueva ${offer.years} ${offer.years === 1 ? "año" : "años"} ${seatWord} por ${offer.salary} M€.`
        : `${driver.name} ficha por ${branded(w, team)}${origin} ${seatWord}: ${offer.years} ${offer.years === 1 ? "año" : "años"} a ${offer.salary} M€.${replacementNote}`,
      "good",
      rng,
      wasOurs ? "contract" : "signing",
    ),
  );

  const pendingRenewals = (w.pendingRenewals ?? []).filter((id) => id !== driverId && id !== offer.replacing);
  let pendingRetireTalks = w.pendingRetireTalks ?? [];
  const signed = drivers.find((d) => d.id === driverId);
  const joinedNewTeam = Boolean(signed && signed.teamId === team.id && liveDriver.teamId !== team.id);
  if (joinedNewTeam) {
    drivers = drivers.map((d) =>
      d.id === driverId ? { ...d, retireTalked: false, retireTalkedBy: undefined } : d,
    );
  }
  const liveSigned = drivers.find((d) => d.id === driverId);
  if (liveSigned && isLastSeason(liveSigned, w.year) && liveSigned.teamId === team.id && !teamTriedRetirement(liveSigned, team.id)) {
    if (!pendingRetireTalks.includes(driverId)) pendingRetireTalks = [...pendingRetireTalks, driverId];
  } else {
    pendingRetireTalks = pendingRetireTalks.filter((id) => id !== driverId);
  }

  return {
    world: {
      ...w,
      drivers,
      teams,
      news: keepNews(newsItems),
      nextDriverSeq: nextSeq,
      seed: rng.state(),
      pendingRenewals,
      pendingRetireTalks,
    },
    result,
  };
}

export function applyDevelopment(w: GameWorld, alloc: DevAlloc): GameWorld {
  const spent = alloc.chassis + alloc.aero + alloc.pu + alloc.reliability;
  const cap = devPoints(w);
  if (spent <= 0) return { ...w, devSpent: false };
  const scale = spent > cap ? cap / spent : 1;
  const rng = new Rng(w.seed);
  const team = playerTeam(w);
  const drivers = teamDrivers(w.drivers, team.id);
  const devBonus = drivers.reduce((s, d) => s + d.development, 0) / 200;
  const factor = (1.15 + devBonus) * (difficultyOf(w) === "hard" ? 0.72 : difficultyOf(w) === "normal" ? 0.86 : 1);
  const teams = w.teams.map((t) => {
    if (t.id !== team.id) return t;
    return {
      ...t,
      car: addCar(t.car, {
        chassis: alloc.chassis * scale * factor,
        aero: alloc.aero * scale * factor,
        pu: alloc.pu * scale * factor,
        reliability: alloc.reliability * scale * factor,
      }),
    };
  });
  const newsItems = [
    news(
      w.year,
      `Programa de invierno cerrado. El ${team.shortName} apunta ${Math.round(carOverall(teams.find((t) => t.id === team.id)!.car)) } de ritmo de coche.`,
      "neutral",
      rng,
    ),
    ...w.news,
  ];
  return { ...w, teams, news: keepNews(newsItems), devSpent: true, seed: rng.state() };
}

export function applyDriverTraining(w: GameWorld, alloc: DriverTrainAlloc): GameWorld {
  const rng = new Rng(w.seed);
  const next = applyDriverTrainingSys(w, alloc);
  const cap = driverDevCap(w);
  const newsItems = [
    news(
      w.year,
      isDriverMode(w)
        ? `Cerraste el programa de invierno. ${cap} ${cap === 1 ? "punto" : "puntos"} para tu casco.`
        : `Programa de entrenamiento cerrado. ${cap} puntos de invierno para los asientos y las reservas.`,
      "neutral",
      rng,
      "career",
    ),
    ...next.news,
  ];
  return { ...next, news: keepNews(newsItems), seed: rng.state() };
}

type Effect = {
  car?: Partial<CarStats>;
  budget?: number;
  prestige?: number;
  morale?: number;
  factory?: number;
  driverMorale?: number;
  text: string;
  tone: NewsItem["tone"];
};

function applyEffects(w: GameWorld, e: Effect, rng: Rng): GameWorld {
  const teams = w.teams.map((t) => {
    if (t.id !== w.playerTeamId) return t;
    return {
      ...t,
      car: e.car ? addCar(t.car, e.car) : t.car,
      budget: Math.round((t.budget + (e.budget ?? 0)) * 10) / 10,
      prestige: clamp(t.prestige + (e.prestige ?? 0), 20, 99),
      morale: clamp(t.morale + (e.morale ?? 0), 20, 99),
      factory: clamp(t.factory + (e.factory ?? 0), 1, 10),
    };
  });
  const drivers = e.driverMorale
    ? w.drivers.map((d) =>
        d.teamId === w.playerTeamId && d.status === "f1"
          ? { ...d, morale: clamp(d.morale + e.driverMorale!, 20, 99) }
          : d,
      )
    : w.drivers;
  const newsItems = [news(w.year, e.text, e.tone, rng, "decision"), ...w.news];
  return { ...w, teams, drivers, news: keepNews(newsItems) };
}

export function makeDecision(w: GameWorld, rng: Rng, exclude: string[] = []): Decision {
  if (isDriverMode(w)) return makeDriverDecision(w, rng, exclude);
  const t = playerTeam(w);
  const ds = teamDrivers(w.drivers, t.id);
  const star = [...ds].sort((a, b) => overall(b) - overall(a))[0];
  const pool: Decision[] = [
    {
      id: "tunnel",
      title: "Horas extra en el túnel",
      body: "El departamento de aerodinámica pide noche y fin de semana en el túnel de viento. El personal ya viene justo de pretemporada.",
      options: [
        { id: "a", label: "Autorizar el extra", detail: "Aero arriba, ánimo del personal abajo.", hint: "Aero+ / moral−" },
        { id: "b", label: "Turnos normales", detail: "Se trabaja con cabeza. Sin milagros.", hint: "Estable" },
        { id: "c", label: "Invertir en simulador", detail: "Gasto ahora, fábrica mejor el año que viene.", hint: "Caja− / fábrica+" },
      ],
    },
    {
      id: "star",
      title: star ? `${star.name} pide estatus de número 1` : "Jerarquía en el box",
      body: star
        ? `${star.name} quiere órdenes claras a su favor y el mejor paquete de actualizaciones. El otro asiento se va a enterar.`
        : "Hay que definir si el equipo gira alrededor de un líder.",
      options: [
        { id: "a", label: "Concedérselo", detail: "El líder rinde más. El compañero se enfría.", hint: "Estrella+ / compañero−" },
        { id: "b", label: "Igualdad total", detail: "Paz en el box, menos filo en clasificación.", hint: "Moral+" },
        { id: "c", label: "Que rinda en la pista", detail: "Se lo toma como un recado. Riesgo de ruido.", hint: "Azar" },
      ],
    },
    {
      id: "wing",
      title: "Alerón en zona gris",
      body: "Ingeniería tiene un alerón trasero que gana recta. Legal hoy, discutible mañana si la FIA aprieta la directiva.",
      options: [
        { id: "a", label: "Montarlo", detail: "Ritmo ahora. Riesgo de sanción y recorte.", hint: "PU/chasis+ / riesgo" },
        { id: "b", label: "Versión conservadora", detail: "Duermes. El coche no da el salto.", hint: "Fiabilidad+" },
        { id: "c", label: "Filtrar la idea a la FIA", detail: "Si cuela, todos pierden el truco. Si no, quedas bien.", hint: "Prestigio / ritmo rival−" },
      ],
    },
    {
      id: "sponsor",
      title: "Patrocinador incómodo",
      body: "Un fondo ofrece un cheque gordo a cambio de visibilidad agresiva y una cláusula de resultados. El vestuario lo ve como ruido.",
      options: [
        { id: "a", label: "Firmar", detail: "Caja inmediata. Prestigio de marca algo más barato.", hint: "Caja++ / prestigio−" },
        { id: "b", label: "Negociar a la baja", detail: "Menos dinero, menos ruido.", hint: "Caja+" },
        { id: "c", label: "Rechazar", detail: "El box aplaude. La tesorería no.", hint: "Moral+" },
      ],
    },
    {
      id: "poach",
      title: "Ingeniero de un rival",
      body: "El jefe de rendimiento de un equipo de arriba quiere cambiarse. Trae mapas, vicios y una demanda salarial seria.",
      options: [
        { id: "a", label: "Ficharlo", detail: "Salto técnico. Agujero en presupuesto.", hint: "Coche+ / caja−" },
        { id: "b", label: "Consultoría opaca", detail: "Barato y sucio. Si sale, multa.", hint: "Riesgo" },
        { id: "c", label: "Promover desde dentro", detail: "Más lento, más sano.", hint: "Fábrica+ / moral+" },
      ],
    },
    {
      id: "tires",
      title: "Programa de neumáticos",
      body: "Pirelli ofrece un test extra a cambio de ceder un piloto al simulador durante tres fines de semana.",
      options: [
        { id: "a", label: "Aceptar", detail: "Mejor lectura de goma, un piloto menos fresco.", hint: "Ritmo+ / moral piloto−" },
        { id: "b", label: "Pasar", detail: "Nada cambia.", hint: "Neutro" },
        { id: "c", label: "Pagar el test entero", detail: "Sales de tu bolsillo, nadie se sacrifica.", hint: "Caja− / ritmo+" },
      ],
    },
    {
      id: "junior",
      title: "La academia llama",
      body: "El junior estrella de la cantera está listo para un asiento de reserva pagado. O lo dejas un año más en F2.",
      options: [
        { id: "a", label: "Subirlo a reserva", detail: "Gasto y proyección. El vestuario joven se enciende.", hint: "Caja− / futuro" },
        { id: "b", label: "Otro año de F2", detail: "Llega más hecho. Puede fichar por otro.", hint: "Riesgo de fuga" },
        { id: "c", label: "Cederlo a un satélite", detail: "Prestigio de cantera, menos control.", hint: "Prestigio+" },
      ],
    },
    {
      id: "engine",
      title: "Mapa de motor",
      body: `El fabricante (${t.engine}) ofrece un mapa de clasificación que come fiabilidad de carrera.`,
      options: [
        { id: "a", label: "Modo fiesta el sábado", detail: "Vueltas de fuego, domingos largos.", hint: "PU+ / fiabilidad−" },
        { id: "b", label: "Equilibrio", detail: "Nadie se queja, nadie vuela.", hint: "Leve+" },
        { id: "c", label: "Carrera primero", detail: "El domingo es sagrado.", hint: "Fiabilidad+" },
      ],
    },
    {
      id: "media",
      title: "Una frase de más",
      body: "En la rueda de prensa te preguntan por el reglamento y por un rival. Puedes jugar limpio, morder o esconderte.",
      options: [
        { id: "a", label: "Cargar contra la FIA", detail: "La afición aplaude. En París se apuntan el nombre.", hint: "Moral+ / prestigio−" },
        { id: "b", label: "Elogiar al equipo", detail: "Mensaje interno. Poco titular.", hint: "Moral+" },
        { id: "c", label: "Silencio técnico", detail: "Nadie se enfada. Nadie se acuerda.", hint: "Neutro" },
      ],
    },
    {
      id: "costcap",
      title: "Techo de gastos",
      body: "Finanzas avisa: estás al borde del cost cap. Puedes recortar desarrollo, maquillar partidas o afrontar la investigación.",
      options: [
        { id: "a", label: "Recortar ya", detail: "Cumples. El coche se queda corto.", hint: "Coche− / seguro" },
        { id: "b", label: "Zona gris contable", detail: "Si cuela, sigues al máximo. Si no, sanción dura.", hint: "Riesgo alto" },
        { id: "c", label: "Abrir los libros", detail: "Multa leve, imagen limpia.", hint: "Caja− / prestigio+" },
      ],
    },
    {
      id: "pitcrew",
      title: "Paradas en el límite",
      body: "El jefe de pitlane quiere un programa de paradas sub-2.0. Pide bonus, gimnasio extra y un test de noche en el box.",
      options: [
        { id: "a", label: "Programa de élite", detail: "Paradas de cine. Cansancio y caja.", hint: "Moral+ / caja−" },
        { id: "b", label: "Mantener el estándar", detail: "Sin milagros ni sustos.", hint: "Neutro" },
        { id: "c", label: "Fichar un gunner rival", detail: "Atajo caro. El otro muro se entera.", hint: "Prestigio− / ritmo+" },
      ],
    },
    {
      id: "floor",
      title: "Suelo nuevo a mitad de invierno",
      body: "Aerodinámica quiere tirar el suelo y empezar de cero. El calendario de homologación no perdona.",
      options: [
        { id: "a", label: "Tirar y rediseñar", detail: "Te la juegas a un concepto.", hint: "Aero++ / riesgo" },
        { id: "b", label: "Evolucionar el actual", detail: "Seguro, techo más bajo.", hint: "Aero+" },
        { id: "c", label: "Dos conceptos en paralelo", detail: "Carísimo. Si llega, ganas meses.", hint: "Caja−− / fábrica+" },
      ],
    },
    {
      id: "protest",
      title: "Protestar el alerón de un rival",
      body: "Fotos de un equipo de arriba muestran un flexado dudoso. Protestar ensucia el paddock. Callar te deja atrás.",
      options: [
        { id: "a", label: "Protesta formal", detail: "Si cuela, les recortan. Si no, quedas como quejica.", hint: "Azar" },
        { id: "b", label: "Queja privada a la FIA", detail: "Menos ruido, menos efecto.", hint: "Leve" },
        { id: "c", label: "Copiar la idea", detail: "Dejas de llorar y fabricas.", hint: "Aero+ / riesgo" },
      ],
    },
    {
      id: "wellness",
      title: "Cuerpo técnico al límite",
      body: "Tres ingenieros de pista piden una pausa. El calendario no tiene huecos. El sindicato ya ha llamado.",
      options: [
        { id: "a", label: "Rotar y contratar", detail: "Caja y fábrica a cambio de cabezas frescas.", hint: "Caja− / moral+" },
        { id: "b", label: "Bonus y seguir", detail: "Compras tiempo. El cansancio sigue ahí.", hint: "Caja− / leve" },
        { id: "c", label: "Aguantar el año", detail: "El coche no para. La gente sí puede parar.", hint: "Moral− / riesgo" },
      ],
    },
    {
      id: "battery",
      title: "Proveedor de batería",
      body: "El actual pack pesa. Un proveedor nuevo promete kilos de menos y un ciclo de vida más corto.",
      options: [
        { id: "a", label: "Cambiar de proveedor", detail: "Coche más ligero, fiabilidad por ver.", hint: "Chasis+ / fiabilidad−" },
        { id: "b", label: "Híbrido de ambos", detail: "Costoso y burocrático.", hint: "Caja− / leve+" },
        { id: "c", label: "Seguir con el de siempre", detail: "Conocido. Pesado.", hint: "Fiabilidad+" },
      ],
    },
    {
      id: "brakes",
      title: "Brembo o el otro",
      body: "El fabricante de frenos rival ofrece un paquete de callejeras. El actual se entera y pone cara.",
      options: [
        { id: "a", label: "Firmar el paquete nuevo", detail: "Mejor en Montecarlo. Relación tensa con el de siempre.", hint: "Chasis+ / moral−" },
        { id: "b", label: "Renovar al de siempre", detail: "Descuento y continuidad.", hint: "Caja+ / estable" },
        { id: "c", label: "Los dos, según circuito", detail: "Logística pesada, ritmo a medida.", hint: "Caja− / ritmo+" },
      ],
    },
    {
      id: "fuel",
      title: "Combustible de laboratorio",
      body: "El petroquímico quiere probar una mezcla más agresiva en los tres primeros grandes premios.",
      options: [
        { id: "a", label: "Probarla", detail: "Rectas vivas. Riesgo de detonación.", hint: "PU+ / fiabilidad−" },
        { id: "b", label: "Solo en clasificación", detail: "Compromiso de ingeniero.", hint: "Leve+" },
        { id: "c", label: "Mezcla homologada", detail: "Aburrido y seguro.", hint: "Fiabilidad+" },
      ],
    },
    {
      id: "board",
      title: "El consejo aprieta",
      body: "La casa madre quiere titulares. Podio o recorte de invierno. El mensaje llega sin filtro.",
      options: [
        { id: "a", label: "Prometer resultados", detail: "Presión máxima. Si fallas, prestigio por el suelo.", hint: "Moral+ / riesgo" },
        { id: "b", label: "Pedir paciencia", detail: "El consejo se enfría. El box respira.", hint: "Prestigio− / moral+" },
        { id: "c", label: "Pedir más presupuesto", detail: "Si cuela, oxígeno. Si no, quedas débil.", hint: "Azar caja" },
      ],
    },
    {
      id: "leak",
      title: "Filtración de planos",
      body: "Un USB con cortes del suelo aparece en un foro. Interno o rival: hay que decidir el relato.",
      options: [
        { id: "a", label: "Cazar al topo", detail: "El vestuario se pone tenso. A veces funciona.", hint: "Moral− / azar" },
        { id: "b", label: "Cambiar el concepto", detail: "Tiras semanas de trabajo para no regalar nada.", hint: "Aero− luego +" },
        { id: "c", label: "Ignorar y acelerar", detail: "Si era bluff, ganas. Si no, corren con tu suelo.", hint: "Riesgo" },
      ],
    },
    {
      id: "sim",
      title: "Viernes en el simulador",
      body: "El ingeniero jefe quiere dejar a un titular en el sim los viernes de las tres primeras citas.",
      options: [
        { id: "a", label: "El titular al sim", detail: "Datos de oro, piloto frío el sábado.", hint: "Coche+ / moral piloto−" },
        { id: "b", label: "La reserva al sim", detail: "El titular rueda. La reserva se hace al coche.", hint: "Futuro+" },
        { id: "c", label: "Los dos en pista", detail: "Kilómetros reales, menos correlación.", hint: "Moral+" },
      ],
    },
    {
      id: "weight",
      title: "Dieta del chasis",
      body: "Hay 4 kilos que salir. Se puede recortar crash structure, tornillería exótica o dejarlo.",
      options: [
        { id: "a", label: "Recortar estructura", detail: "Ritmo ahora. Un golpe te puede dejar fuera.", hint: "Chasis+ / fiabilidad−" },
        { id: "b", label: "Titanio y factura", detail: "Kilos fuera, tesorería dentro.", hint: "Caja− / chasis+" },
        { id: "c", label: "Respetar el margen", detail: "Más pesado, más entero.", hint: "Fiabilidad+" },
      ],
    },
    {
      id: "fia_vote",
      title: "Voto en la Comisión",
      body: "Hay que votar un recorte de DRS y un tope de pruebas aerodinámicas. Tu voto pesa más de lo que parece.",
      options: [
        { id: "a", label: "Recortar DRS", detail: "Menos adelantamientos, más valor de clasificación.", hint: "Prestigio / ritmo medio" },
        { id: "b", label: "Limitar el túnel a todos", detail: "Los de arriba pierden más que tú.", hint: "Aero rival−" },
        { id: "c", label: "Votar con el rebaño", detail: "Sin enemigos. Sin milagros.", hint: "Neutro" },
      ],
    },
    {
      id: "content",
      title: "Cámara en el muro",
      body: "La plataforma de streaming quiere una serie en el box. Dinero y titulares. Privacidad, cero.",
      options: [
        { id: "a", label: "Abrir el muro", detail: "Cheque y ruido. El vestuario se pone en pose.", hint: "Caja+ / moral−" },
        { id: "b", label: "Solo fábrica", detail: "Marketing contento, carrera intacta.", hint: "Caja leve / prestigio+" },
        { id: "c", label: "Puerta cerrada", detail: "El box agradece. La plataforma no.", hint: "Moral+" },
      ],
    },
    {
      id: "suspension",
      title: "Cinemática nueva",
      body: "Dinámica quiere un eje delantero más agresivo. El simulador dice que gana; el piloto de pruebas, que muerde.",
      options: [
        { id: "a", label: "Montar el eje nuevo", detail: "Coche vivo. Ventana estrecha.", hint: "Chasis+ / consistencia−" },
        { id: "b", label: "Versión intermedia", detail: "El compromiso de siempre.", hint: "Leve+" },
        { id: "c", label: "Quedarse", detail: "Conoces el coche. También su techo.", hint: "Fiabilidad+" },
      ],
    },
    {
      id: "wet_setup",
      title: "Programa de lluvia",
      body: "Hay un test en un circuito mojado de reserva. Cuesta una semana de túnel.",
      options: [
        { id: "a", label: "Ir al test", detail: "Pilotos más sueltos en mojado. Aero de menos.", hint: "Ritmo lluvia / aero−" },
        { id: "b", label: "Simulador de lluvia", detail: "Barato, menos real.", hint: "Leve" },
        { id: "c", label: "Túnel primero", detail: "El seco manda en este mundial.", hint: "Aero+" },
      ],
    },
    {
      id: "youth_camp",
      title: "Campus de cantera",
      body: "La academia pide un campus de invierno con tu reserva y dos juniors. El titular más veterano no quiere ruido.",
      options: [
        { id: "a", label: "Montar el campus", detail: "Futuro y gasto. El veterano se queja.", hint: "Futuro+ / moral mixta" },
        { id: "b", label: "Solo la reserva", detail: "Mensaje claro, factura menor.", hint: "Leve+" },
        { id: "c", label: "Año de pista", detail: "Sin campus. El veterano sonríe.", hint: "Moral titular+" },
      ],
    },
    {
      id: "cooling",
      title: "Radiadores al límite",
      body: "En los circuitos de calor el coche va justo. Abrir la carrocería pierde décimas; no abrirla, motores.",
      options: [
        { id: "a", label: "Carrocería cerrada", detail: "Rápido y caliente.", hint: "Aero+ / fiabilidad−" },
        { id: "b", label: "Paquete de calor", detail: "Pierdes poco, llegas entero.", hint: "Equilibrio" },
        { id: "c", label: "Sobreenfriar", detail: "El motor vive. El crono no.", hint: "Fiabilidad+ / aero−" },
      ],
    },
    {
      id: "homologation",
      title: "Crash test de última hora",
      body: "El chasis no pasa el test lateral. Hay que engordar, retrasar homologación o hablar con el laboratorio.",
      options: [
        { id: "a", label: "Engordar el chasis", detail: "Pasas. El coche pesa.", hint: "Fiabilidad+ / chasis−" },
        { id: "b", label: "Retrasar el test", detail: "Llegas justo a la primera cita.", hint: "Riesgo calendario" },
        { id: "c", label: "Insistir en el lab", detail: "Si cuela, milagro. Si no, titular feo.", hint: "Azar prestigio" },
      ],
    },
    {
      id: "wind_alloc",
      title: "Cupo de túnel",
      body: "La FIA reparte horas de viento. Puedes gastarlas ya, guardarlas para julio o intercambiarlas con un satélite.",
      options: [
        { id: "a", label: "Quemar el cupo ahora", detail: "El coche de invierno llega más hecho.", hint: "Aero+" },
        { id: "b", label: "Guardar para julio", detail: "Arranque flojo, segundo tercio vivo.", hint: "Aero tardío" },
        { id: "c", label: "Intercambiar cupo", detail: "Caja extra. El satélite corre más.", hint: "Caja+ / rival+" },
      ],
    },
    {
      id: "telemetry",
      title: "Telemetría compartida",
      body: "El fabricante de PU pide acceso total a tus mapas de carrera. A cambio, un recorte de fiabilidad menos agresivo.",
      options: [
        { id: "a", label: "Abrir los mapas", detail: "Motor más entero. Menos secretos.", hint: "Fiabilidad+ / prestigio−" },
        { id: "b", label: "Solo clasificación", detail: "Compromiso de ingeniero.", hint: "Leve" },
        { id: "c", label: "Puerta cerrada", detail: "Tus datos se quedan. El motor, igual.", hint: "Moral+" },
      ],
    },
    {
      id: "hospitality",
      title: "Hospitality de oro",
      body: "Marketing quiere un motorhome de dos plantas. Impresiona a patrocinadores. El presupuesto de fábrica lo nota.",
      options: [
        { id: "a", label: "Montar el palacio", detail: "Prestigio y caja futura. Fábrica más justa.", hint: "Prestigio+ / fábrica−" },
        { id: "b", label: "Renovación contenida", detail: "Se ve bien. No duele tanto.", hint: "Caja− / prestigio leve" },
        { id: "c", label: "Seguir con el de siempre", detail: "El box agradece las prioridades.", hint: "Moral+ / fábrica+" },
      ],
    },
    {
      id: "driver_coach",
      title: "Coach de élite",
      body: "Un excampeón ofrece un programa de invierno para tus dos asientos. Caro. El veterano no quiere que le toquen el estilo.",
      options: [
        { id: "a", label: "Contratarlo", detail: "Los dos rinden más. El veterano gruñe.", hint: "Pilotos+ / caja−" },
        { id: "b", label: "Solo el joven", detail: "Mensaje claro. Factura a medias.", hint: "Leve+" },
        { id: "c", label: "Confiar en el muro", detail: "Sin coach externo. El box manda.", hint: "Moral+" },
      ],
    },
    {
      id: "kers",
      title: "Mapa de regeneración",
      body: "El grupo de energía quiere un harvest más agresivo a costa de estabilidad en curva lenta.",
      options: [
        { id: "a", label: "Harvest al máximo", detail: "Rectas más vivas. El tren delantero protesta.", hint: "PU+ / chasis−" },
        { id: "b", label: "Equilibrio", detail: "El compromiso de siempre.", hint: "Leve+" },
        { id: "c", label: "Estabilidad primero", detail: "Menos harvest, coche más limpio.", hint: "Chasis+" },
      ],
    },
    {
      id: "academy_fund",
      title: "Beca de cantera",
      body: "Un kartista de 16 años pide plaza pagada. La academia ya está llena. O lo fichas o lo pierde un rival.",
      options: [
        { id: "a", label: "Pagar la beca", detail: "Gasto y un nombre en el radar.", hint: "Caja− / futuro" },
        { id: "b", label: "Compartir con un satélite", detail: "Menos control, menos factura.", hint: "Leve" },
        { id: "c", label: "Pasar", detail: "Otro muro se lo queda.", hint: "Riesgo rival" },
      ],
    },
    {
      id: "steering",
      title: "Volante nuevo",
      body: "Electrónica tiene un volante con más palancas y un software que aún pica. Los pilotos están divididos.",
      options: [
        { id: "a", label: "Montarlo ya", detail: "Más control. Más botones que fallan.", hint: "Ritmo+ / fiabilidad−" },
        { id: "b", label: "Versión de prueba", detail: "Solo el titular lo usa tres GPs.", hint: "Leve" },
        { id: "c", label: "El de siempre", detail: "Nadie se pierde un botón en Mónaco.", hint: "Consistencia+" },
      ],
    },
    {
      id: "media_day",
      title: "Día de prensa en fábrica",
      body: "Abrir la fábrica a cámaras da titulares. También enseña el suelo a quien no debería verlo.",
      options: [
        { id: "a", label: "Abrir con protocolo", detail: "Prestigio. El suelo se tapa a medias.", hint: "Prestigio+ / riesgo" },
        { id: "b", label: "Solo el motorhome", detail: "Cámaras lejos del túnel.", hint: "Leve+" },
        { id: "c", label: "Cerrado", detail: "Sin titulares. Sin fotos del suelo.", hint: "Seguro" },
      ],
    },
    {
      id: "spare_chassis",
      title: "Tercer chasis",
      body: "Homologar un chasis de recambio cuesta una fortuna. Un golpe en callejeras te puede dejar sin él.",
      options: [
        { id: "a", label: "Fabricarlo", detail: "Duermes en Mónaco. La caja no.", hint: "Caja−− / seguro" },
        { id: "b", label: "Uno de 2025 adaptado", detail: "Barato y peor. Sirve de puente.", hint: "Caja− / leve" },
        { id: "c", label: "Sin recambio", detail: "Si rompes, usas el del compañero.", hint: "Riesgo / caja+" },
      ],
    },
    {
      id: "fuel_flow",
      title: "Caudalímetro en el límite",
      body: "Hay décimas en el recorte de caudal. La FIA ha pillado a más de uno este invierno.",
      options: [
        { id: "a", label: "Al límite", detail: "Ritmo ahora. Si te pillan, recorte.", hint: "PU+ / riesgo" },
        { id: "b", label: "Margen legal", detail: "Duermes. El crono no vuela.", hint: "Fiabilidad+" },
        { id: "c", label: "Denunciar el truco ajeno", detail: "Si cuela, todos recortan. Si no, quejica.", hint: "Azar" },
      ],
    },
    {
      id: "night_shift",
      title: "Turno de noche",
      body: "La fábrica pide un tercer turno hasta Melbourne. El convenio no lo contempla. El sindicato ya ha llamado.",
      options: [
        { id: "a", label: "Pagar extra y abrir", detail: "El coche llega. La gente, justa.", hint: "Coche+ / moral− / caja−" },
        { id: "b", label: "Turno partido", detail: "Compromiso. Menos milagros.", hint: "Leve+" },
        { id: "c", label: "Respetar el convenio", detail: "El box agradece. El invierno se queda corto.", hint: "Moral+" },
      ],
    },
    {
      id: "radio",
      title: "Política de radio",
      body: "El director deportivo quiere radios abiertas al público. Marketing aplaude. Los pilotos no.",
      options: [
        { id: "a", label: "Radio en abierto", detail: "Titulares y riesgo de frase fea.", hint: "Prestigio+ / riesgo" },
        { id: "b", label: "Solo boxes cerrados", detail: "El muro se entiende. La tele se queja.", hint: "Moral+" },
        { id: "c", label: "Mezcla editada", detail: "Marketing recorta. Nadie se quema.", hint: "Leve+" },
      ],
    },
    {
      id: "livery",
      title: "Librea de invierno",
      body: "Diseño quiere un cambio radical. El título de siempre vende. El nuevo da que hablar.",
      options: [
        { id: "a", label: "Librea nueva", detail: "Ruido y merchandising. El vestuario se acostumbra.", hint: "Caja+ / moral mixta" },
        { id: "b", label: "Evolución", detail: "Se reconoce el coche. Poco titular.", hint: "Estable" },
        { id: "c", label: "Homenaje clásico", detail: "La afición aplaude. Los sponsors, menos.", hint: "Prestigio+ / caja−" },
      ],
    },
    {
      id: "neighbor",
      title: "Vecino de garage",
      body: "La FIA sortea el vecino de box. Puedes presionar para no compartir muro con un rival directo.",
      options: [
        { id: "a", label: "Presionar a la FIA", detail: "Si cuela, respiras. Si no, quedas mal.", hint: "Azar" },
        { id: "b", label: "Aceptar el sorteo", detail: "Sin enemigos. Sin ventajas.", hint: "Neutro" },
        { id: "c", label: "Pedir al satélite al lado", detail: "Más control. Más habladurías.", hint: "Leve+" },
      ],
    },
    {
      id: "esports",
      title: "Programa de sim racing",
      body: "Un piloto de sim pide plaza pagada y acceso al simulador oficial. Los de pista lo ven como un juguete.",
      options: [
        { id: "a", label: "Ficharlo", detail: "Datos baratos. El vestuario se ríe... hasta que correlaciona.", hint: "Coche leve / caja−" },
        { id: "b", label: "Contrato de prueba", detail: "Tres meses. Luego se ve.", hint: "Leve" },
        { id: "c", label: "Pista primero", detail: "El sim se queda para ingenieros.", hint: "Moral titular+" },
      ],
    },
    {
      id: "blankets",
      title: "Sin calentadores",
      body: "Se rumorea un recorte de blankets. Puedes adelantarte, esperar o presionar para que no pase.",
      options: [
        { id: "a", label: "Entrenar en frío", detail: "Si llega la norma, llegas listo. Si no, has perdido tiempo.", hint: "Riesgo" },
        { id: "b", label: "Esperar la directiva", detail: "Nadie se adelanta. Nadie se equivoca.", hint: "Neutro" },
        { id: "c", label: "Lobby contra el recorte", detail: "Si cuela, sigues con goma caliente.", hint: "Azar" },
      ],
    },
    {
      id: "hotel",
      title: "Hotel o motorhome",
      body: "Finanzas quiere recortar noches de hotel y meter al muro en el motorhome. El cuerpo técnico ya viaja justo.",
      options: [
        { id: "a", label: "Motorhome para todos", detail: "Ahorras. El ánimo baja.", hint: "Caja+ / moral−" },
        { id: "b", label: "Hoteles en callejeras", detail: "Compromiso. Mónaco se duerme bien.", hint: "Leve" },
        { id: "c", label: "Hoteles serios", detail: "El box llega entero. La factura también.", hint: "Moral+ / caja−" },
      ],
    },
    {
      id: "drone",
      title: "Drones de filmación",
      body: "Un documental pide drones sobre el shakedown. Imágenes de oro. El suelo, otra vez, al aire.",
      options: [
        { id: "a", label: "Abrir el shakedown", detail: "Prestigio y riesgo de foto del fondo.", hint: "Prestigio+ / riesgo" },
        { id: "b", label: "Solo el pitlane", detail: "Cámaras lejos del coche.", hint: "Leve+" },
        { id: "c", label: "Cerrado", detail: "Sin titulares. Sin fotos.", hint: "Seguro" },
      ],
    },
  ];

  if (t.budget < 70) {
    pool.push({
      id: "crisis",
      title: "Caja de emergencia",
      body: "La casa madre recorta. Sin un parche, el invierno se queda a medias.",
      options: [
        { id: "a", label: "Pedir un crédito puente", detail: "Oxígeno ahora, intereses después.", hint: "Caja+ / prestigio−" },
        { id: "b", label: "Vender un paquete de túnel", detail: "Ritmo rival arriba, tú cobras.", hint: "Caja+ / aero rival" },
        { id: "c", label: "Aguantar", detail: "Orgullo. El coche lo nota.", hint: "Coche−" },
      ],
    });
  }

  const filtered = pool.filter((d) => !exclude.includes(d.id));
  return rng.pick(filtered.length ? filtered : pool);
}

function finishDecision(w: GameWorld, rng: Rng, usedId: string): GameWorld {
  const used = [...(w.decisionIdsThisYear ?? []), usedId];
  const latest = w.news[0];
  const lastDecisionResult: DecisionResult = {
    title: w.pendingDecision?.title ?? "Decisión",
    text: latest && latest.year === w.year ? latest.text : "La decisión queda registrada.",
    tone: latest && latest.year === w.year ? latest.tone : "neutral",
  };
  const wantAnother = used.length < 2 && rng.chance(0.4) && !w.quietYear;
  if (wantAnother) {
    const pending = makeDecision(w, rng, used);
    return {
      ...w,
      pendingDecision: pending,
      lastDecisionResult,
      decisionTaken: false,
      decisionIdsThisYear: used,
      phase: "decision",
      playPhase: "decision",
      seed: rng.state(),
    };
  }
  return {
    ...w,
    pendingDecision: null,
    lastDecisionResult,
    decisionTaken: true,
    decisionIdsThisYear: used,
    phase: "decision",
    playPhase: "decision",
    seed: rng.state(),
  };
}

export function ackDecisionResult(w: GameWorld): GameWorld {
  const next = { ...w, lastDecisionResult: null };
  const queued = queueOffseason(next, new Rng(next.seed));
  if (queued.autoLaunchAfterDecision && launchBlock(queued) === "none") {
    return simulateSeason({ ...queued, autoLaunchAfterDecision: false });
  }
  return queued;
}

export function ackRetireTalkResult(w: GameWorld): GameWorld {
  const next = { ...w, lastRetireTalkResult: null };
  if ((next.pendingRetireTalks ?? []).length) {
    return { ...next, phase: "retire-talk", playPhase: "retire-talk" };
  }
  return { ...next, phase: "hub", playPhase: "hub" };
}

export function queueOffseason(w: GameWorld, rng: Rng): GameWorld {
  const next: GameWorld = { ...w };
  if (isDriverMode(next) && ((next.pendingDriverOffers ?? []).length || next.driverDeal)) {
    return { ...next, phase: "driver-offer", playPhase: "driver-offer", seed: rng.state() };
  }
  if ((next.pendingJobOffers ?? []).length) {
    return { ...next, phase: "job", playPhase: "job", seed: rng.state() };
  }
  if ((next.pendingRenewals ?? []).length) {
    return { ...next, phase: "renewal", playPhase: "renewal", seed: rng.state() };
  }
  if ((next.pendingBids ?? []).length) {
    return { ...next, phase: "bid", playPhase: "bid", seed: rng.state() };
  }
  if ((next.pendingSponsorOffers ?? []).length) {
    return { ...next, phase: "sponsor", playPhase: "sponsor", seed: rng.state() };
  }
  if (next.lastDecisionResult) {
    return { ...next, phase: "decision", playPhase: "decision", seed: rng.state() };
  }
  if (!next.decisionTaken && isValidDecision(next.pendingDecision)) {
    return { ...next, phase: "decision", playPhase: "decision", seed: rng.state() };
  }
  if (!next.decisionTaken && !next.quietYear) {
    next.pendingDecision = makeDecision(next, rng, next.decisionIdsThisYear ?? []);
    next.phase = "hub";
    next.playPhase = "hub";
    next.seed = rng.state();
    return next;
  }
  next.pendingDecision = null;
  next.decisionTaken = true;
  next.phase = "hub";
  next.playPhase = "hub";
  next.seed = rng.state();
  return next;
}

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function previewSale(w: GameWorld, driverId: string): SellOffer | null {
  const driver = w.drivers.find((d) => d.id === driverId);
  if (!driver || driver.teamId !== w.playerTeamId) return null;
  if (driver.status !== "f1" && driver.status !== "reserve") return null;
  const rng = new Rng(seedFrom((w.seed ^ hashStr(driverId) ^ (w.year * 997)) >>> 0));
  return makeSellOfferSys(w, driver, rng);
}

function placeDriverAtTeam(
  drivers: Driver[],
  driverId: string,
  team: Team,
  years: number,
  salary: number,
  year: number,
  asReserve: boolean,
): Driver[] {
  let next = drivers.map((d) => ({ ...d }));
  const seats = next.filter((d) => d.teamId === team.id && d.status === "f1");
  const reserves = next.filter((d) => d.teamId === team.id && d.status === "reserve");
  if (asReserve) {
    if (reserves.length >= MAX_RESERVES && !reserves.some((d) => d.id === driverId)) {
      const weakest = [...reserves].sort((a, b) => overall(a) - overall(b))[0];
      if (weakest) {
        next = next.map((d) =>
          d.id === weakest.id
            ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 }
            : d,
        );
      }
    }
  } else if (seats.length >= 2 && !seats.some((d) => d.id === driverId)) {
    const weakest = [...seats].sort((a, b) => overall(a) - overall(b))[0];
    if (weakest) {
      const moved = displaceTitularToReserve(next, team.id, weakest.id, driverId);
      next = moved.drivers;
    }
  }
  next = next.map((d) =>
    d.id === driverId
      ? {
          ...d,
          status: asReserve ? ("reserve" as const) : ("f1" as const),
          teamId: team.id,
          contractYears: years,
          salary,
          lastDealYear: year,
          morale: clamp(d.morale + 6, 20, 99),
        }
      : d,
  );
  return next;
}

export function resolveSale(w: GameWorld, driverId: string, accept: boolean): GameWorld {
  const rng = new Rng(w.seed);
  const offer = previewSale(w, driverId);
  const driver = w.drivers.find((d) => d.id === driverId);
  if (!driver || driver.teamId !== w.playerTeamId) return w;
  if (!accept || !offer) {
    const newsItems = [
      news(w.year, `Rechazas vender a ${driver.name}. Sigue en el muro.`, "neutral", rng, "contract"),
      ...w.news,
    ];
    return { ...w, news: keepNews(newsItems), seed: rng.state() };
  }
  const buyer = w.teams.find((t) => t.id === offer.teamId);
  if (!buyer) return w;
  let drivers = placeDriverAtTeam(w.drivers, driverId, buyer, offer.years, offer.salary, w.year, false);
  const teams = w.teams.map((t) => {
    if (t.id === w.playerTeamId) return { ...t, budget: Math.round((t.budget + offer.fee) * 10) / 10 };
    if (t.id === buyer.id) return { ...t, budget: Math.round((t.budget - offer.fee * 0.4) * 10) / 10 };
    return t;
  });
  const newsItems = [
    news(
      w.year,
      `${driver.name} se va a ${buyer.name} por ${offer.fee} M€. Contrato de ${offer.years} ${offer.years === 1 ? "año" : "años"} a ${offer.salary} M€.`,
      "neutral",
      rng,
      "signing",
    ),
    ...w.news,
  ];
  const pendingRenewals = (w.pendingRenewals ?? []).filter((id) => id !== driverId);
  const pendingRetireTalks = (w.pendingRetireTalks ?? []).filter((id) => id !== driverId);
  const pendingBids = (w.pendingBids ?? []).filter((b) => b.driverId !== driverId);
  return {
    ...w,
    drivers,
    teams,
    news: keepNews(newsItems),
    pendingRenewals,
    pendingRetireTalks,
    pendingBids,
    seed: rng.state(),
  };
}

export function releaseFee(d: Driver): number {
  return d.contractYears > 0 ? Math.round(d.salary * d.contractYears * 0.25 * 10) / 10 : 0;
}

export function releaseDriver(w: GameWorld, driverId: string): GameWorld {
  const rng = new Rng(w.seed);
  const driver = w.drivers.find((d) => d.id === driverId);
  if (!driver || driver.teamId !== w.playerTeamId) return w;
  const fee = releaseFee(driver);
  const drivers = w.drivers.map((d) =>
    d.id === driverId
      ? {
          ...d,
          status: "free" as const,
          teamId: null,
          contractYears: 0,
          salary: 0,
          morale: clamp(d.morale - 14, 20, 99),
          releasedByPlayerYear: w.year,
        }
      : d,
  );
  const teams = w.teams.map((t) =>
    t.id === w.playerTeamId ? { ...t, budget: Math.round((t.budget - fee) * 10) / 10 } : t,
  );
  const newsItems = [
    news(
      w.year,
      fee
        ? `Rescindes el contrato de ${driver.name}. Queda libre. Coste ${fee} M€.`
        : `Dejas marchar a ${driver.name}. Queda libre.`,
      "bad",
      rng,
      "contract",
    ),
    ...w.news,
  ];
  return {
    ...w,
    drivers,
    teams,
    news: keepNews(newsItems),
    pendingRenewals: (w.pendingRenewals ?? []).filter((id) => id !== driverId),
    pendingRetireTalks: (w.pendingRetireTalks ?? []).filter((id) => id !== driverId),
    pendingBids: (w.pendingBids ?? []).filter((b) => b.driverId !== driverId),
    seed: rng.state(),
  };
}

export function declineRenewal(w: GameWorld, driverId: string): GameWorld {
  const next = releaseDriver(w, driverId);
  return queueOffseason(next, new Rng(next.seed));
}

export function resolveIncomingBid(w: GameWorld, bidId: string, accept: boolean): GameWorld {
  const rng = new Rng(w.seed);
  const bid = (w.pendingBids ?? []).find((b) => b.id === bidId);
  if (!bid) return queueOffseason({ ...w, pendingBids: [] }, rng);
  const driver = w.drivers.find((d) => d.id === bid.driverId);
  const buyer = w.teams.find((t) => t.id === bid.teamId);
  const rest = (w.pendingBids ?? []).filter((b) => b.id !== bidId && b.driverId !== bid.driverId);
  if (!driver || !buyer) {
    return queueOffseason({ ...w, pendingBids: rest }, rng);
  }
  if (!accept) {
    const high = bid.interest >= 75;
    const mid = bid.interest >= 55;
    const drivers = w.drivers.map((d) =>
      d.id === driver.id
        ? { ...d, morale: clamp(d.morale - (high ? 14 : mid ? 6 : 2), 20, 99) }
        : d,
    );
    const newsItems = [
      news(
        w.year,
        high
          ? `Rechazas la oferta de ${buyer.name} por ${driver.name}. Estaba muy interesado: su moral se hunde.`
          : `Rechazas la oferta de ${buyer.name} por ${driver.name}. Sigue en el muro.`,
        high ? "bad" : "neutral",
        rng,
        "signing",
      ),
      ...w.news,
    ];
    return queueOffseason(
      { ...w, drivers, news: keepNews(newsItems), pendingBids: rest, seed: rng.state() },
      rng,
    );
  }
  let drivers = placeDriverAtTeam(w.drivers, driver.id, buyer, bid.years, bid.salary, w.year, false);
  const teams = w.teams.map((t) => {
    if (t.id === w.playerTeamId) return { ...t, budget: Math.round((t.budget + bid.buyout) * 10) / 10 };
    if (t.id === buyer.id) return { ...t, budget: Math.round((t.budget - bid.buyout * 0.35) * 10) / 10 };
    return t;
  });
  const newsItems = [
    news(
      w.year,
      `Aceptas la oferta: ${driver.name} ficha por ${buyer.name}. Entra una cláusula de ${bid.buyout} M€.`,
      "neutral",
      rng,
      "signing",
    ),
    ...w.news,
  ];
  const pendingRenewals = (w.pendingRenewals ?? []).filter((id) => id !== driver.id);
  return queueOffseason(
    {
      ...w,
      drivers,
      teams,
      news: keepNews(newsItems),
      pendingBids: rest,
      pendingRenewals,
      seed: rng.state(),
    },
    rng,
  );
}

export function changeDriverNumber(
  w: GameWorld,
  driverId: string,
  number: number,
): { world: GameWorld; reason: string } {
  const rng = new Rng(w.seed);
  const driver = w.drivers.find((d) => d.id === driverId);
  const ownDriver = isDriverMode(w) && driverId === w.playerDriverId;
  if (!driver || (!ownDriver && driver.teamId !== w.playerTeamId)) {
    return { world: w, reason: "Solo puedes cambiar el número de tus pilotos." };
  }
  if (!ownDriver && driver.status !== "f1" && driver.status !== "reserve") {
    return { world: w, reason: "Ese piloto no está en la parrilla." };
  }
  const champId = lastChampionId(w);
  if (champId === driver.id) {
    return { world: w, reason: "El último campeón mundial tiene que usar el 1. No se puede cambiar." };
  }
  const n = Math.round(number);
  if (n < 2 || n > 99) return { world: w, reason: "El número tiene que estar entre 2 y 99." };
  const used = usedRaceNumbers(w.drivers, driver.id);
  if (n === 1) return { world: w, reason: "El 1 está reservado al último campeón mundial." };
  if (used.has(n)) return { world: w, reason: `El ${n} ya lo usa otro piloto en la parrilla.` };
  const drivers = w.drivers.map((d) => (d.id === driver.id ? { ...d, number: n } : d));
  const newsItems = [
    news(w.year, `${driver.name} pasará a llevar el número ${n}.`, "neutral", rng, "career"),
    ...w.news,
  ];
  return {
    world: { ...w, drivers, news: keepNews(newsItems), seed: rng.state() },
    reason: `De acuerdo. ${driver.name} usará el ${n}.`,
  };
}

export function changePlayerName(w: GameWorld, raw: string): { world: GameWorld; reason: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2) return { world: w, reason: "El nombre es demasiado corto." };
  if (name.length > 40) return { world: w, reason: "El nombre es demasiado largo." };
  if (!/^[\p{L}][\p{L}\s.'-]*[\p{L}]$/u.test(name) && !/^[\p{L}]{2,}$/u.test(name)) {
    return { world: w, reason: "Usa letras, espacios o guiones." };
  }
  const rng = new Rng(w.seed);
  if (isDriverMode(w)) {
    const driver = playerDriver(w);
    if (!driver) return { world: w, reason: "No hay piloto que renombrar." };
    if (name === driver.name) return { world: w, reason: "Ese ya es tu nombre." };
    const taken = w.drivers.some((d) => d.id !== driver.id && d.name.toLowerCase() === name.toLowerCase());
    if (taken) return { world: w, reason: "Ese nombre ya está en la parrilla." };
    const code = codeFrom(name);
    const drivers = w.drivers.map((d) => (d.id === driver.id ? { ...d, name, code } : d));
    const newsItems = [
      news(w.year, `El paddock te conocerá como ${name}.`, "neutral", rng, "career"),
      ...w.news,
    ];
    return {
      world: { ...w, drivers, playerName: name, news: keepNews(newsItems), seed: rng.state() },
      reason: `De acuerdo. Ahora eres ${name}.`,
    };
  }
  if (name === (w.playerName ?? "")) return { world: w, reason: "Ese ya es tu nombre." };
  const newsItems = [
    news(w.year, `El paddock te conocerá como ${name}.`, "neutral", rng, "career"),
    ...w.news,
  ];
  return {
    world: { ...w, playerName: name, news: keepNews(newsItems), seed: rng.state() },
    reason: `De acuerdo. Ahora eres ${name}.`,
  };
}

export function assignChampionNumber(drivers: Driver[], champId?: string): Driver[] {
  if (!champId) return drivers;
  const champ = drivers.find((d) => d.id === champId);
  if (!champ || (champ.status !== "f1" && champ.status !== "reserve")) return drivers;
  let next = drivers.map((d) => (d.id === champId ? { ...d, number: 1 } : d));
  const clash = next.filter(
    (d) => d.id !== champId && d.number === 1 && (d.status === "f1" || d.status === "reserve"),
  );
  for (const d of clash) {
    const used = usedRaceNumbers(next, d.id);
    used.add(1);
    const num = firstFreeNumber(used, d.number === 1 ? undefined : d.number);
    next = next.map((x) => (x.id === d.id ? { ...x, number: num } : x));
  }
  return next;
}

export function afterPlayerRenewal(w: GameWorld): GameWorld {
  if ((w.pendingRenewals ?? []).length) return { ...w, phase: "renewal", playPhase: "renewal" };
  return queueOffseason(w, new Rng(w.seed));
}

export function resolveRetireTalk(
  w: GameWorld,
  driverId: string,
  attempt: boolean,
): { world: GameWorld; result: { text: string; tone: NewsItem["tone"]; stayed: boolean; extraYears: number } } {
  const rng = new Rng(w.seed);
  const driver = w.drivers.find((d) => d.id === driverId);
  if (!driver || !canTalkRetirement(w, driver)) {
    const pendingRetireTalks = (w.pendingRetireTalks ?? []).filter((id) => id !== driverId);
    const next = { ...w, pendingRetireTalks, seed: rng.state() };
    return { world: next, result: { text: "Ya no hay nada que hablar.", tone: "neutral", stayed: false, extraYears: 0 } };
  }

  const a = age(driver, w.year);
  const wentOutOnTop = w.lastChampionId === driver.id;
  let stayed = false;
  let extraYears = 0;
  let text: string;
  let tone: NewsItem["tone"] = "neutral";

  if (!attempt) {
    text = `Respetas la decisión de ${driver.name}. ${w.year} sigue siendo su última temporada.`;
    tone = "neutral";
  } else {
    const chance = retirementStayChance(a, driver.morale, wentOutOnTop);
    if (rng.chance(chance)) {
      stayed = true;
      extraYears = retirementExtraYears(a, rng);
      text =
        extraYears === 1
          ? `${driver.name} se lo piensa y acepta seguir un año más. A su edad no quiere atarse más.`
          : `${driver.name} da marcha atrás: seguirá ${extraYears} años más.`;
      tone = "good";
    } else {
      text =
        a >= 41
          ? `${driver.name} no cambia de idea. El cuerpo ya no da para otra temporada extra.`
          : `${driver.name} agradece la charla, pero ${w.year} será su último año.`;
      tone = "bad";
    }
  }

  const drivers = w.drivers.map((d) => {
    if (d.id !== driverId) return d;
    if (stayed) {
      return {
        ...d,
        retiringYear: undefined,
        retireTalked: true,
        retireTalkedBy: w.playerTeamId,
        contractYears: Math.max(d.contractYears, extraYears),
        morale: clamp(d.morale + 8, 20, 99),
      };
    }
    return { ...d, retireTalked: true, retireTalkedBy: w.playerTeamId };
  });

  const newsItems = [news(w.year, text, tone, rng, "career"), ...w.news];
  const pendingRetireTalks = (w.pendingRetireTalks ?? []).filter((id) => id !== driverId);
  const pendingRenewals = stayed
    ? (w.pendingRenewals ?? []).filter((id) => {
        if (id !== driverId) return true;
        const live = drivers.find((d) => d.id === id);
        return Boolean(live && live.contractYears <= 0);
      })
    : (w.pendingRenewals ?? []);

  const lastRetireTalkResult: DecisionResult = {
    title: stayed ? "Sigue en el coche" : attempt ? "No cambia de idea" : "Respetas su decisión",
    text,
    tone,
  };

  const next: GameWorld = {
    ...w,
    drivers,
    news: keepNews(newsItems),
    pendingRetireTalks,
    pendingRenewals,
    lastRetireTalkResult,
    seed: rng.state(),
    phase: w.phase === "retire-talk" ? "retire-talk" : w.phase,
    playPhase: w.phase === "retire-talk" ? "retire-talk" : w.playPhase,
  };

  return { world: next, result: { text, tone, stayed, extraYears } };
}

export function convinceComeback(
  w: GameWorld,
  driverId: string,
): { world: GameWorld; text: string; ok: boolean } {
  const driver = w.drivers.find((d) => d.id === driverId);
  if (!driver || driver.status !== "retired" || driver.id === "player") {
    return { world: w, text: "Ese piloto ya no está retirado.", ok: false };
  }
  if (isSpectator(w) || isDriverMode(w)) {
    return { world: w, text: "Desde la grada no se convence a nadie.", ok: false };
  }
  if (driver.returnTalkedYear === w.year) {
    return {
      world: w,
      text: `${driver.name} ya rechazó la llamada este año. El siguiente invierno es otra historia.`,
      ok: false,
    };
  }
  const rng = new Rng(w.seed);
  const chance = convinceComebackChance(driver, w.year);
  const ok = rng.chance(chance);
  const yearsOut = yearsRetired(driver, w.year);
  const drivers = w.drivers.map((d) => {
    if (d.id !== driverId) return d;
    if (!ok) return { ...d, returnTalkedYear: w.year };
    const demand = driverMarketSalary(w, { ...d, status: "free" }, "f1");
    return {
      ...d,
      status: "free" as const,
      teamId: null,
      contractYears: 0,
      salary: 0,
      retiringYear: undefined,
      retireTalked: undefined,
      retireTalkedBy: undefined,
      returnTalkedYear: undefined,
      retiredYear: undefined,
      morale: clamp((d.morale || 70) + 4, 40, 92),
      salaryDemand: Math.max(d.salaryDemand || 0.8, demand),
    };
  });
  const text = ok
    ? `${driver.name} descuelga. Vuelve como agente libre, con el ritmo que le queda tras ${yearsOut} ${yearsOut === 1 ? "año" : "años"} fuera. Podés ofrecerle asiento.`
    : `${driver.name} dice que no. ${age(driver, w.year)} años y ${yearsOut} ${yearsOut === 1 ? "año" : "años"} fuera pesan más que la llamada.`;
  const newsItems = ok ? [news(w.year, text, "good", rng, "career"), ...w.news] : w.news;
  return {
    world: { ...w, drivers, news: keepNews(newsItems), seed: rng.state() },
    text,
    ok,
  };
}

export { lastChampionId, driverDevCap, isSpectator, isDriverMode, isManagerFree, isManaging };

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function seatRoleLabel(role: SeatRole) {
  return role === "reserve" ? "reserva" : "titular";
}

function wantedPlayerSalary(me: Driver, team: Team, role: SeatRole, w: GameWorld) {
  return driverMarketSalary(w, me, role, team);
}

function offerPitch(team: Team, role: SeatRole, kind: DriverContractOffer["kind"], me: Driver) {
  if (kind === "exit") {
    return role === "reserve"
      ? `${team.name} te abre la puerta de reserva si cortás con tu muro actual.`
      : `${team.name} te recibe de titular si pedís la salida.`;
  }
  if (kind === "renewal") {
    return role === "reserve"
      ? `${team.name} quiere renovarte en el asiento de reserva.`
      : `${team.name} te ofrece seguir de titular.`;
  }
  if (kind === "promotion") {
    return `${team.name} te sube: hay asiento titular si firmas.`;
  }
  if (role === "reserve") {
    return overall(me) >= 84
      ? `${team.name} te ofrece el programa de reserva, con la puerta del asiento titular entreabierta.`
      : `${team.name} te llama como reserva. Un pie en la parrilla.`;
  }
  return team.prestige >= 86
    ? `${team.name} pone un asiento titular sobre la mesa. Presión de mundial.`
    : `${team.name} quiere tu nombre en un coche de carrera.`;
}

function buildDriverOffer(
  rng: Rng,
  year: number,
  team: Team,
  me: Driver,
  role: SeatRole,
  kind: DriverContractOffer["kind"],
  w: GameWorld,
): DriverContractOffer {
  const years = capContractYears(me, rng.int(1, role === "f1" ? 4 : 3), year);
  const salary = wantedPlayerSalary(me, team, role, w);
  return {
    id: `do-${year}-${team.id}-${kind}-${rng.int(100, 99999)}`,
    teamId: team.id,
    role,
    years: Math.max(1, Math.min(5, years)),
    salary,
    kind,
    pitch: offerPitch(team, role, kind, me),
  };
}

export function prepareDriverOffseason(w: GameWorld, rng: Rng): GameWorld {
  if (!isDriverMode(w)) return w;
  const me = playerDriver(w);
  if (!me || me.status === "retired") {
    return { ...w, pendingDriverOffers: [], driverDeal: null };
  }

  const offers: DriverContractOffer[] = [];
  const current = me.teamId ? w.teams.find((t) => t.id === me.teamId && t.active) : undefined;
  const form = recentDriverForm(w, me.id);
  const ov = overall(me);
  const wdcPos = form.lastWdcPos ?? 22;
  const starts = form.lastStarts;
  const used = new Set<string>();

  if (current && (me.status === "f1" || me.status === "reserve") && me.contractYears <= 1) {
    let keep = me.status === "f1" ? 0.74 : 0.6;
    if (starts >= 3 && wdcPos <= 12) keep += 0.14;
    if (me.status === "f1" && wdcPos <= 8) keep += 0.12;
    if (wdcPos <= 3 && starts >= 8) keep += 0.1;
    if (wdcPos >= 18 && starts >= 8) keep -= 0.24;
    if (ov > current.prestige + 6) keep += 0.12;
    if (me.morale < 45) keep -= 0.12;
    if (rng.chance(Math.min(0.94, Math.max(0.12, keep)))) {
      const seats = teamDrivers(w.drivers, current.id).filter((d) => d.id !== me.id);
      const weakest = [...seats].sort((a, b) => overall(a) - overall(b))[0];
      let role: SeatRole = me.status === "f1" ? "f1" : "reserve";
      let kind: DriverContractOffer["kind"] = "renewal";
      if (
        me.status === "reserve" &&
        (starts >= 2 || (weakest && ov + 1 >= overall(weakest))) &&
        rng.chance(0.28 + ov / 250 + (wdcPos <= 12 ? 0.12 : 0))
      ) {
        role = "f1";
        kind = "promotion";
      }
      offers.push(buildDriverOffer(rng, w.year, current, me, role, kind, w));
      used.add(current.id);
    }
  }

  const others = w.teams.filter((t) => t.active && t.id !== me.teamId);
  const freeOrExpiring = me.status === "free" || me.contractYears <= 0 || !me.teamId;
  let maxOffers = 0;
  const hot = ov >= 88 || wdcPos <= 6 || form.windowTitles > 0;
  if (freeOrExpiring) {
    maxOffers = hot ? rng.int(2, Math.min(5, Math.max(2, others.length))) : rng.int(1, Math.min(3, Math.max(1, others.length)));
  } else if (hot) maxOffers = rng.chance(0.78) ? rng.int(1, 3) : 0;
  else if (ov >= 80 || wdcPos <= 10) maxOffers = rng.chance(0.4) ? 1 : 0;
  else maxOffers = rng.chance(0.14) ? 1 : 0;

  for (const team of rng.shuffle(others)) {
    if (offers.filter((o) => o.kind === "signing").length >= maxOffers) break;
    if (used.has(team.id)) continue;
    const seats = teamDrivers(w.drivers, team.id);
    const reserves = teamReserves(w.drivers, team.id);
    const weakest = [...seats].sort((a, b) => overall(a) - overall(b))[0];
    const formBoost = wdcPos <= 8 ? 3 : wdcPos <= 12 ? 1 : wdcPos >= 18 ? -3 : 0;
    let wantF1 = seats.length < 2 || (weakest ? ov + 3 + formBoost >= overall(weakest) : false);
    if (team.prestige >= 88 && (ov < 86 || wdcPos > 10)) wantF1 = wantF1 && rng.chance(0.22 + (wdcPos <= 6 ? 0.3 : 0));
    if (me.status === "reserve" && ov < 82 && team.prestige >= 80) wantF1 = wantF1 && rng.chance(0.35);
    let role: SeatRole = wantF1 && rng.chance(0.62) ? "f1" : "reserve";
    if (
      role === "reserve" &&
      reserves.length >= MAX_RESERVES &&
      reserves.every((r) => overall(r) > ov + 4) &&
      !freeOrExpiring
    ) {
      continue;
    }
    if (role === "f1" && weakest && overall(weakest) > ov + 8 && team.prestige >= 86 && wdcPos > 8) {
      role = "reserve";
    }
    const chance = freeOrExpiring ? 0.55 : 0.32;
    const fit = 1 - Math.abs(team.prestige - ov) / 80;
    const formFit = wdcPos <= 6 ? 0.12 : wdcPos >= 16 ? -0.1 : 0;
    if (!rng.chance(Math.min(0.88, Math.max(0.08, chance + fit * 0.25 + formFit)))) continue;
    offers.push(buildDriverOffer(rng, w.year, team, me, role, "signing", w));
    used.add(team.id);
  }

  if (!offers.length && freeOrExpiring && others.length) {
    const fallback = [...others].sort((a, b) => Math.abs(a.prestige - ov) - Math.abs(b.prestige - ov))[0];
    if (fallback) offers.push(buildDriverOffer(rng, w.year, fallback, me, "reserve", "signing", w));
  }

  return { ...w, pendingDriverOffers: offers, driverDeal: null };
}

function releasePlayerToFree(w: GameWorld, rng: Rng, reason: string): GameWorld {
  const me = playerDriver(w);
  if (!me) return w;
  const drivers = w.drivers.map((d) =>
    d.id === me.id
      ? {
          ...d,
          status: "free" as const,
          teamId: null,
          contractYears: 0,
          salary: 0,
          morale: clamp(d.morale - 8, 20, 99),
        }
      : d,
  );
  const newsItems = [news(w.year, reason, "neutral", rng, "signing"), ...w.news];
  let next: GameWorld = {
    ...w,
    drivers,
    news: keepNews(newsItems),
    playerTeamId: "",
    pendingDriverOffers: [],
    driverDeal: null,
    seed: rng.state(),
  };
  next = fillAiSeats(next, rng);
  return next;
}

export function requestPlayerExit(w: GameWorld): GameWorld {
  if (!isDriverMode(w)) return w;
  const me = playerDriver(w);
  if (!me || me.status === "retired") return w;
  if (w.exitRequested) return w;
  if (me.status !== "f1" && me.status !== "reserve") return w;
  if (!me.teamId) return w;
  if (w.seasonLog?.year === w.year) return w;

  const rng = new Rng(w.seed);
  const current = w.teams.find((t) => t.id === me.teamId && t.active);
  let drivers = w.drivers.map((d) =>
    d.id === me.id ? { ...d, morale: clamp(d.morale - 2, 20, 99) } : d,
  );
  const teams = w.teams.map((t) =>
    t.id === me.teamId ? { ...t, morale: clamp(t.morale - 6, 20, 99) } : t,
  );
  const live = drivers.find((d) => d.id === me.id)!;
  const ov = overall(live);
  const form = recentDriverForm(w, live.id);
  const wdcPos = form.lastWdcPos ?? 22;
  const others = w.teams.filter((t) => t.active && t.id !== me.teamId);
  const offers: DriverContractOffer[] = [];
  const used = new Set<string>();

  let maxOffers = 0;
  if (ov >= 88 || wdcPos <= 8) maxOffers = rng.int(1, Math.min(3, Math.max(1, others.length)));
  else if (ov >= 80 || wdcPos <= 12) maxOffers = rng.chance(0.72) ? rng.int(1, 2) : 0;
  else if (ov >= 74) maxOffers = rng.chance(0.38) ? 1 : 0;
  else maxOffers = rng.chance(0.14) ? 1 : 0;
  if (live.morale < 50) maxOffers = Math.max(maxOffers, rng.chance(0.45) ? 1 : maxOffers);
  if (live.contractYears >= 3) maxOffers = Math.max(0, maxOffers - (rng.chance(0.5) ? 1 : 0));

  for (const team of rng.shuffle(others)) {
    if (offers.length >= maxOffers) break;
    if (used.has(team.id)) continue;
    const seats = teamDrivers(drivers, team.id);
    const reserves = teamReserves(drivers, team.id);
    const weakest = [...seats].sort((a, b) => overall(a) - overall(b))[0];
    let wantF1 = seats.length < 2 || (weakest ? ov + 2 >= overall(weakest) : false);
    if (team.prestige >= 88 && (ov < 86 || wdcPos > 10)) wantF1 = wantF1 && rng.chance(0.28);
    let role: SeatRole = wantF1 && rng.chance(0.6) ? "f1" : "reserve";
    if (role === "reserve" && reserves.length >= MAX_RESERVES && reserves.every((r) => overall(r) > ov + 5)) continue;
    if (role === "f1" && weakest && overall(weakest) > ov + 8 && team.prestige >= 86) role = "reserve";
    let chance = 0.34 + (1 - Math.abs(team.prestige - ov) / 80) * 0.28;
    if (wdcPos <= 6) chance += 0.12;
    if (wdcPos >= 16) chance -= 0.1;
    if (live.contractYears >= 3) chance *= 0.55;
    if (live.morale < 50) chance += 0.1;
    if (!rng.chance(Math.min(0.86, Math.max(0.06, chance)))) continue;
    offers.push(buildDriverOffer(rng, w.year, team, live, role, "exit", w));
    used.add(team.id);
  }

  const newsItems = [
    news(
      w.year,
      current
        ? `${live.name} pide la salida de ${current.name}. El paddock se entera.`
        : `${live.name} pide la salida. El paddock se entera.`,
      "neutral",
      rng,
      "signing",
    ),
    ...w.news,
  ];

  if (!offers.length) {
    offers.push({
      id: `do-${w.year}-free-exit-${rng.int(100, 99999)}`,
      teamId: "",
      role: "f1",
      years: 1,
      salary: 0,
      kind: "exit",
      pitch:
        "Nadie del paddock se interesa ahora. Podés cortar y quedar como agente libre, o seguir donde estás.",
    });
  }

  return {
    ...w,
    drivers,
    teams,
    pendingDriverOffers: offers,
    driverDeal: null,
    exitRequested: true,
    news: keepNews(newsItems),
    seed: rng.state(),
    phase: "driver-offer",
    playPhase: "driver-offer",
  };
}

function placePlayerAtTeam(
  w: GameWorld,
  teamId: string,
  role: SeatRole,
  years: number,
  salary: number,
  rng: Rng,
): GameWorld {
  const me = playerDriver(w);
  if (!me) return w;
  let drivers = w.drivers.map((d) => ({ ...d }));
  const newsItems = [...w.news];
  const live = drivers.find((d) => d.id === me.id)!;
  const prevTeamId = live.teamId;
  const team = w.teams.find((t) => t.id === teamId);
  if (!team) return w;

  if (role === "f1") {
    const seats = drivers.filter((d) => d.teamId === teamId && d.status === "f1" && d.id !== me.id);
    if (seats.length >= 2) {
      const weakest = [...seats].sort((a, b) => overall(a) - overall(b))[0]!;
      const moved = displaceTitularToReserve(drivers, teamId, weakest.id, me.id);
      drivers = moved.drivers;
      newsItems.unshift(
        news(
          w.year,
          moved.released
            ? `${weakest.name} pasa a reserva en ${team.shortName}. ${moved.released.name} (menor OVR) queda libre.`
            : `${weakest.name} pasa a reserva en ${team.shortName}.`,
          "neutral",
          rng,
          "signing",
        ),
      );
    }
  } else {
    const existing = drivers.filter(
      (d) => d.teamId === teamId && d.status === "reserve" && d.id !== me.id,
    );
    if (existing.length >= MAX_RESERVES) {
      const weakest = [...existing].sort((a, b) => overall(a) - overall(b))[0]!;
      drivers = drivers.map((d) =>
        d.id === weakest.id
          ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 }
          : d,
      );
    }
  }

  drivers = drivers.map((d) =>
    d.id === me.id
      ? {
          ...d,
          teamId,
          status: role === "reserve" ? ("reserve" as const) : ("f1" as const),
          contractYears: Math.max(1, Math.min(5, years)),
          salary: Math.max(0.3, salary),
          lastDealYear: w.year,
          morale: clamp(d.morale + 6, 20, 99),
        }
      : d,
  );

  const kindText =
    prevTeamId === teamId
      ? `${live.name} sigue en ${team.name} como ${seatRoleLabel(role)}: ${years} ${years === 1 ? "año" : "años"} a ${salary} M€.`
      : `${live.name} ficha por ${team.name} como ${seatRoleLabel(role)}: ${years} ${years === 1 ? "año" : "años"} a ${salary} M€.`;
  newsItems.unshift(news(w.year, kindText, "good", rng, "signing"));

  let next: GameWorld = {
    ...w,
    drivers,
    news: keepNews(newsItems),
    playerTeamId: teamId,
    pendingDriverOffers: [],
    driverDeal: null,
    seed: rng.state(),
  };
  next = fillAiSeats(next, rng);
  return next;
}

function releasePlayerIfExpired(w: GameWorld, rng: Rng): GameWorld {
  const me = playerDriver(w);
  if (!me) return w;
  if (me.contractYears > 0 && (me.status === "f1" || me.status === "reserve") && me.teamId) return w;
  if (me.status === "free" || !me.teamId) {
    const drivers = w.drivers.map((d) =>
      d.id === me.id ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 } : d,
    );
    let next: GameWorld = { ...w, drivers, playerTeamId: "", pendingDriverOffers: [], driverDeal: null };
    next = fillAiSeats(next, rng);
    return next;
  }
  const team = w.teams.find((t) => t.id === me.teamId);
  const drivers = w.drivers.map((d) =>
    d.id === me.id ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 } : d,
  );
  const newsItems = [
    news(
      w.year,
      team
        ? `${me.name} se queda sin contrato y sale de ${team.name}. Agente libre.`
        : `${me.name} queda como agente libre.`,
      "neutral",
      rng,
      "contract",
    ),
    ...w.news,
  ];
  let next: GameWorld = {
    ...w,
    drivers,
    news: keepNews(newsItems),
    playerTeamId: "",
    pendingDriverOffers: [],
    driverDeal: null,
    seed: rng.state(),
  };
  next = fillAiSeats(next, rng);
  return next;
}

function finishDriverOffers(w: GameWorld, rng: Rng): GameWorld {
  const cleared: GameWorld = { ...w, pendingDriverOffers: [], driverDeal: null };
  const released = releasePlayerIfExpired(cleared, rng);
  return queueOffseason({ ...released, seed: rng.state() }, rng);
}

export function openDriverDeal(w: GameWorld, offerId: string): GameWorld {
  const offer = (w.pendingDriverOffers ?? []).find((o) => o.id === offerId);
  if (!offer) return w;
  const deal: DriverDeal = {
    offer,
    proposedYears: offer.years,
    proposedSalary: offer.salary,
    proposedRole: offer.role,
    round: 0,
    teamReply: "pending",
  };
  return { ...w, driverDeal: deal, phase: "driver-offer", playPhase: "driver-offer" };
}

function teamResponds(
  w: GameWorld,
  deal: DriverDeal,
  proposedYears: number,
  proposedSalary: number,
  proposedRole: SeatRole,
  rng: Rng,
): DriverDeal {
  const me = playerDriver(w);
  const team = w.teams.find((t) => t.id === deal.offer.teamId);
  if (!me || !team) {
    return { ...deal, teamReply: "reject", note: "La escudería ya no está en la parrilla.", round: deal.round + 1 };
  }
  const wantedYears = deal.offer.years;
  const wantedSalary = Math.max(0.4, deal.offer.salary);
  const wantedRole = deal.offer.role;
  const ov = overall(me);
  const ratio = proposedSalary / wantedSalary;
  let stretch = 0;
  if (ratio > 1.6) stretch += 3.2;
  else if (ratio > 1.35) stretch += 2.1;
  else if (ratio > 1.15) stretch += 1;
  else if (ratio < 0.82) stretch -= 0.4;

  if (proposedRole === "f1" && wantedRole === "reserve") {
    const seats = teamDrivers(w.drivers, team.id).filter((d) => d.id !== me.id);
    const weakest = [...seats].sort((a, b) => overall(a) - overall(b))[0];
    if (!weakest || ov + 2 >= overall(weakest)) stretch += 0.7;
    else stretch += 2.3;
  }
  if (proposedRole === "reserve" && wantedRole === "f1") stretch -= 0.35;
  if (proposedYears === 5 && ov < 88) stretch += 0.55;
  if (proposedYears === 1 && wantedYears >= 3) stretch += 0.45;
  if (team.prestige >= 88 && proposedSalary > wantedSalary * 1.2) stretch += 0.4;
  if (deal.round >= 3) stretch += 0.5;

  const hardReject = stretch >= 3.4 || (deal.round >= 4 && stretch >= 1.4);
  const accept = stretch <= 0.55 || (stretch <= 1.05 && rng.chance(0.42 + Math.max(0, 0.35 - deal.round * 0.1)));

  if (hardReject) {
    return {
      ...deal,
      proposedYears,
      proposedSalary,
      proposedRole,
      round: deal.round + 1,
      teamReply: "reject",
      note:
        stretch >= 3.4
          ? `${team.shortName} corta la negociación. Pides de más.`
          : `${team.shortName} se cansa y retira el papel.`,
    };
  }
  if (accept) {
    return {
      ...deal,
      proposedYears,
      proposedSalary,
      proposedRole,
      round: deal.round + 1,
      teamReply: "accept",
      note: `${team.shortName} acepta tus términos.`,
    };
  }

  const years = Math.max(1, Math.min(5, Math.round(wantedYears * 0.62 + proposedYears * 0.38)));
  const salary = round1(Math.max(0.4, wantedSalary * 0.72 + proposedSalary * 0.28));
  const role: SeatRole =
    proposedRole === "f1" && wantedRole === "reserve" && stretch >= 1.3 ? "reserve" : proposedRole;
  return {
    ...deal,
    offer: { ...deal.offer, years, salary, role },
    proposedYears,
    proposedSalary,
    proposedRole,
    round: deal.round + 1,
    teamReply: "counter",
    counterYears: years,
    counterSalary: salary,
    counterRole: role,
    note: `${team.shortName} no firma así. Contraoferta: ${seatRoleLabel(role)}, ${years} ${years === 1 ? "año" : "años"} a ${salary} M€.`,
  };
}

export function respondDriverDeal(
  w: GameWorld,
  action: "accept" | "reject" | "counter" | "accept-counter",
  proposal?: { years: number; salary: number; role: SeatRole },
): GameWorld {
  const rng = new Rng(w.seed);
  const deal = w.driverDeal;
  if (!deal) {
    if (action === "reject") return finishDriverOffers(w, rng);
    const rest = w.pendingDriverOffers ?? [];
    if (!rest.length) return finishDriverOffers(w, rng);
    return { ...w, phase: "driver-offer", playPhase: "driver-offer" };
  }

  const paper = deal.offer;
  if (action === "reject") {
    const rest = (w.pendingDriverOffers ?? []).filter((o) => o.id !== paper.id);
    const who = !paper.teamId
      ? "quedar libre"
      : (w.teams.find((t) => t.id === paper.teamId)?.name ?? "la escudería");
    const newsItems = [
      news(
        w.year,
        !paper.teamId ? "Rechazas irte libre y seguís donde estás." : `Rechazas el papel de ${who}.`,
        "neutral",
        rng,
        "contract",
      ),
      ...w.news,
    ];
    const next: GameWorld = {
      ...w,
      pendingDriverOffers: rest,
      driverDeal: null,
      news: keepNews(newsItems),
      seed: rng.state(),
    };
    if (!rest.length) return finishDriverOffers(next, rng);
    return { ...next, phase: "driver-offer", playPhase: "driver-offer" };
  }

  if (action === "accept" || action === "accept-counter") {
    if (!paper.teamId) {
      const me = playerDriver(w);
      const freed = releasePlayerToFree(
        w,
        rng,
        me
          ? `${me.name} corta y queda como agente libre.`
          : "Cortás y quedás como agente libre.",
      );
      return queueOffseason({ ...freed, pendingDriverOffers: [], driverDeal: null, seed: rng.state() }, rng);
    }
    const years = action === "accept-counter" ? (deal.counterYears ?? paper.years) : paper.years;
    const salary = action === "accept-counter" ? (deal.counterSalary ?? paper.salary) : paper.salary;
    const role = action === "accept-counter" ? (deal.counterRole ?? paper.role) : paper.role;
    const signed = placePlayerAtTeam(w, paper.teamId, role, years, salary, rng);
    return queueOffseason({ ...signed, pendingDriverOffers: [], driverDeal: null, seed: rng.state() }, rng);
  }

  const years = Math.max(1, Math.min(5, Math.round(proposal?.years ?? deal.proposedYears)));
  const salary = Math.max(0.3, round1(proposal?.salary ?? deal.proposedSalary));
  const role: SeatRole = proposal?.role ?? deal.proposedRole;
  const same = years === paper.years && Math.abs(salary - paper.salary) < 0.05 && role === paper.role;
  if (same) {
    const signed = placePlayerAtTeam(w, paper.teamId, role, years, salary, rng);
    return queueOffseason({ ...signed, pendingDriverOffers: [], driverDeal: null, seed: rng.state() }, rng);
  }

  const answered = teamResponds(w, deal, years, salary, role, rng);
  if (answered.teamReply === "accept") {
    const signed = placePlayerAtTeam(w, paper.teamId, years === deal.proposedYears ? role : answered.proposedRole, years, salary, rng);
    const newsItems = answered.note
      ? [news(w.year, answered.note, "good", rng, "contract"), ...signed.news]
      : signed.news;
    return queueOffseason(
      { ...signed, news: keepNews(newsItems), pendingDriverOffers: [], driverDeal: null, seed: rng.state() },
      rng,
    );
  }
  if (answered.teamReply === "reject") {
    const rest = (w.pendingDriverOffers ?? []).filter((o) => o.id !== paper.id);
    const newsItems = [
      news(w.year, answered.note ?? "La negociación se rompe.", "bad", rng, "contract"),
      ...w.news,
    ];
    const next: GameWorld = {
      ...w,
      pendingDriverOffers: rest,
      driverDeal: { ...answered },
      news: keepNews(newsItems),
      seed: rng.state(),
      phase: "driver-offer",
      playPhase: "driver-offer",
    };
    return next;
  }
  return {
    ...w,
    driverDeal: answered,
    seed: rng.state(),
    phase: "driver-offer",
    playPhase: "driver-offer",
  };
}

export function dismissDriverDeal(w: GameWorld): GameWorld {
  const rng = new Rng(w.seed);
  const deal = w.driverDeal;
  if (!deal) {
    const rest = w.pendingDriverOffers ?? [];
    if (!rest.length) return finishDriverOffers(w, rng);
    return w;
  }
  const rest = (w.pendingDriverOffers ?? []).filter((o) => o.id !== deal.offer.id);
  const next: GameWorld = { ...w, pendingDriverOffers: rest, driverDeal: null, seed: rng.state() };
  if (!rest.length) return finishDriverOffers(next, rng);
  return { ...next, phase: "driver-offer", playPhase: "driver-offer" };
}

function rollFreeManagerOffers(w: GameWorld, rng: Rng, guaranteed: boolean): JobOffer[] {
  const others = w.teams.filter((t) => t.active && t.id !== w.playerTeamId);
  if (!others.length) return [];
  const p = guaranteed ? 1 : w.exDriver ? 0.7 : 0.45;
  if (!rng.chance(p)) return [];
  const scored = others.map((t) => {
    let weight = 10;
    if (t.prestige >= 86) weight += w.exDriver ? 8 : 2;
    if (t.origin === "newcomer") weight += 10;
    if ((t.recentWcc[t.recentWcc.length - 1] ?? 50) < 38) weight += 8;
    if (t.challenge >= 4) weight += 6;
    return { item: t, weight };
  });
  const count = guaranteed || rng.chance(0.4) ? rng.int(2, 3) : 1;
  const picked: Team[] = [];
  const pool = [...scored];
  for (let i = 0; i < count && pool.length; i++) {
    const choice = pickWeighted(pool, rng);
    if (!choice) break;
    picked.push(choice);
    const idx = pool.findIndex((x) => x.item.id === choice.id);
    if (idx >= 0) pool.splice(idx, 1);
  }
  return picked.map((t) => {
    const pressure: JobOffer["pressure"] = t.prestige >= 88 ? "alta" : t.prestige >= 72 ? "media" : "baja";
    const signingBonus = round1(8 + t.prestige * 0.12 + rng.float(0, 8));
    const pitch = w.exDriver
      ? `${t.name} vio tu etapa en pista y quiere ese criterio en el muro.`
      : t.origin === "newcomer"
        ? `${t.name} busca un mánager para asentar el proyecto.`
        : `${t.name} ofrece el muro a alguien que aún no tiene casa.`;
    return { teamId: t.id, signingBonus, pitch, pressure };
  });
}

export function becomeManagerFromDriver(w: GameWorld): GameWorld {
  if (!isDriverMode(w)) return w;
  const rng = new Rng(w.seed);
  const me = playerDriver(w);
  const drivers = w.drivers.map((d) =>
    d.id === w.playerDriverId
      ? {
          ...d,
          status: "retired" as const,
          teamId: null,
          lastTeamId: d.teamId ?? d.lastTeamId,
          retiredYear: w.year,
          contractYears: 0,
          salary: 0,
          retiringYear: w.year,
        }
      : d,
  );
  let next: GameWorld = {
    ...w,
    drivers,
    driverMode: false,
    exDriverId: w.playerDriverId,
    managerBirthYear: me?.birthYear ?? w.year - rng.int(30, 50),
    playerDriverId: undefined,
    playerTeamId: "",
    managerFree: true,
    spectator: false,
    exDriver: true,
    pendingDriverOffers: [],
    driverDeal: null,
    pendingRenewals: [],
    pendingBids: [],
    pendingRetireTalks: [],
    pendingDecision: null,
    decisionTaken: true,
    quietYear: true,
    hubTab: "oficina",
  };
  next = fillAiSeats(next, rng);
  const ageNow = me ? w.year - me.birthYear : undefined;
  next.news = keepNews([
    news(
      w.year,
      me
        ? `${me.name} cuelga el casco${ageNow ? ` a los ${ageNow}` : ""} y se ofrece como mánager. Empieza sin muro. La edad sigue corriendo.`
        : "Cuelgas el casco y te ofreces como mánager. Empiezas sin muro.",
      "neutral",
      rng,
      "career",
    ),
    ...next.news,
  ]);
  const offers = rollFreeManagerOffers(next, rng, true);
  next.pendingJobOffers = offers;
  next.seed = rng.state();
  if (offers.length) return { ...next, phase: "job", playPhase: "job" };
  return { ...next, phase: "hub", playPhase: "hub" };
}

export function returnToDriving(w: GameWorld): GameWorld {
  if (isDriverMode(w) || isSpectator(w) || !w.exDriver) return w;
  const id = w.exDriverId || w.drivers.find((d) => d.id === "player")?.id;
  const me = id ? w.drivers.find((d) => d.id === id) : undefined;
  if (!id || !me) return w;
  const rng = new Rng(w.seed);
  const yearsOut = yearsRetired(me, w.year);
  const drivers = w.drivers.map((d) =>
    d.id === id
      ? {
          ...d,
          status: "free" as const,
          teamId: null,
          contractYears: 0,
          salary: 0,
          retiringYear: undefined,
          retireTalked: undefined,
          retireTalkedBy: undefined,
          returnTalkedYear: undefined,
          retiredYear: undefined,
          morale: clamp((d.morale || 70) - Math.min(18, yearsOut * 3), 32, 90),
        }
      : d,
  );
  const wall = w.playerTeamId ? w.teams.find((t) => t.id === w.playerTeamId) : undefined;
  let next: GameWorld = {
    ...w,
    drivers,
    driverMode: true,
    playerDriverId: id,
    exDriver: false,
    playerTeamId: "",
    managerFree: false,
    spectator: false,
    retired: false,
    pendingJobOffers: [],
    pendingRenewals: [],
    pendingBids: [],
    pendingRetireTalks: [],
    pendingSponsorOffers: [],
    pendingDecision: null,
    decisionTaken: true,
    quietYear: true,
    hubTab: "oficina",
    exitRequested: false,
  };
  next = fillAiSeats(next, rng);
  next = prepareDriverOffseason(next, rng);
  const note =
    yearsOut <= 0
      ? `${me.name} vuelve al cockpit el mismo año del retiro. Los atributos son los últimos que tuvo. Empieza libre.`
      : yearsOut === 1
        ? `${me.name} vuelve en el primer año fuera. Los atributos siguen siendo los últimos. Empieza como agente libre.`
        : `${me.name} vuelve a correr tras ${yearsOut} años fuera. El ritmo cayó por la falta de kilometraje. Empieza como agente libre.`;
  const left = wall ? ` Deja el muro de ${wall.name}, que sigue en la parrilla.` : "";
  next.news = keepNews([news(w.year, note + left, "neutral", rng, "career"), ...next.news]);
  next.seed = rng.state();
  const offers = next.pendingDriverOffers ?? [];
  if (offers.length) return { ...next, phase: "driver-offer", playPhase: "driver-offer" };
  return { ...next, phase: "hub", playPhase: "hub" };
}

export function resolveDecision(w: GameWorld, optionId: string): GameWorld {
  if (!w.pendingDecision) return { ...w, decisionTaken: true, phase: "hub", playPhase: "hub" };
  const rng = new Rng(w.seed);
  const id = w.pendingDecision.id;
  if (isDriverMode(w) || isDriverDecisionId(id)) {
    const next = resolveDriverDecision(w, optionId, rng);
    return finishDecision(next, rng, id);
  }
  const t = playerTeam(w);
  let effect: Effect = { text: "La decisión queda registrada.", tone: "neutral" };

  const roll = rng.next();

  if (id === "tunnel") {
    if (optionId === "a")
      effect = { car: { aero: 3 }, morale: -6, text: "El túnel saca carga. El personal llega justo a Melbourne.", tone: "good" };
    else if (optionId === "c")
      effect = { budget: -12, factory: 1, text: "Nuevo banco de simulador. El efecto se verá en el segundo tercio.", tone: "good" };
    else effect = { car: { aero: 1 }, text: "Programa de aero contenido. Sin dramas.", tone: "neutral" };
  } else if (id === "star") {
    const ds = teamDrivers(w.drivers, t.id);
    const star = [...ds].sort((a, b) => overall(b) - overall(a))[0];
    const other = ds.find((d) => d.id !== star?.id);
    if (optionId === "a" && star) {
      let drivers = w.drivers.map((d) => {
        if (d.id === star.id) return { ...d, morale: clamp(d.morale + 10, 20, 99) };
        if (other && d.id === other.id) return { ...d, morale: clamp(d.morale - 14, 20, 99) };
        return d;
      });
      const next = applyEffects(
        { ...w, drivers },
        { text: `${star.name} queda como referente. El otro lado del box se enfría.`, tone: "neutral", morale: 2 },
        rng,
      );
      return finishDecision(next, rng, id);
    }
    if (optionId === "b")
      effect = { driverMorale: 6, morale: 4, text: "Igualdad oficial. El vestuario respira.", tone: "good" };
    else
      effect = {
        driverMorale: roll > 0.5 ? 3 : -5,
        text: roll > 0.5 ? "El mensaje cala: que hable el crono." : "La prensa convierte el silencio en crisis interna.",
        tone: roll > 0.5 ? "good" : "bad",
      };
  } else if (id === "wing") {
    if (optionId === "a") {
      if (roll > 0.28)
        effect = { car: { chassis: 2, pu: 1 }, text: "El alerón aguanta las verificaciones. Rectas más vivas.", tone: "good" };
      else
        effect = { car: { chassis: -2 }, prestige: -6, text: "Directiva técnica. Hay que recortar el alerón a mitad de año.", tone: "bad" };
    } else if (optionId === "c") {
      const teams = w.teams.map((tm) =>
        tm.id === t.id ? tm : { ...tm, car: bumpCar(tm.car, "aero", -1) },
      );
      const next = applyEffects(
        { ...w, teams },
        { prestige: 4, text: "La FIA cierra la zona gris. Toda la parrilla pierde un poco de carga.", tone: "good" },
        rng,
      );
      return finishDecision(next, rng, id);
    } else effect = { car: { reliability: 2 }, text: "Pieza conservadora. Cero titulares, cero sustos.", tone: "neutral" };
  } else if (id === "sponsor") {
    if (optionId === "a") effect = { budget: 28, prestige: -5, morale: -4, text: "El cheque entra. El coche parece un anuncio andante.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: 12, text: "Acuerdo razonable. Marketing contento, ingenieros también.", tone: "good" };
    else effect = { morale: 6, prestige: 3, text: "Rechazas el ruido. El box lo agradece.", tone: "good" };
  } else if (id === "poach") {
    if (optionId === "a") effect = { budget: -18, car: { chassis: 2, aero: 2 }, text: "El fichaje técnico aterriza. Primeras correlaciones buenas.", tone: "good" };
    else if (optionId === "b") {
      if (roll > 0.4) effect = { car: { aero: 3 }, text: "Los mapas cuadran. Nadie pregunta de dónde salen.", tone: "good" };
      else effect = { prestige: -10, budget: -15, text: "Investigación de la FIA. Multa y titular feo.", tone: "bad" };
    } else effect = { factory: 1, morale: 5, text: "Promoción interna. Más lento, más limpio.", tone: "good" };
  } else if (id === "tires") {
    if (optionId === "a") effect = { car: { chassis: 1, aero: 1 }, driverMorale: -5, text: "Mejor lectura de Pirelli. Un piloto llega más justo a los viernes.", tone: "neutral" };
    else if (optionId === "c") effect = { budget: -8, car: { chassis: 1, aero: 1 }, text: "Test pagado. Datos sin sacrificar a nadie.", tone: "good" };
    else effect = { text: "Sin test extra. Se corre con lo que hay.", tone: "neutral" };
  } else if (id === "junior") {
    if (optionId === "a") effect = { budget: -4, morale: 4, prestige: 2, text: "El junior entra como reserva. La cantera se enciende.", tone: "good" };
    else if (optionId === "c") effect = { prestige: 5, text: "Cedes al junior. La prensa habla de cantera seria.", tone: "good" };
    else effect = { text: "Otro año de F2. A ver si no te lo quitan.", tone: "neutral" };
  } else if (id === "engine") {
    if (optionId === "a") effect = { car: { pu: 4, reliability: -5 }, text: "Mapa de clasificación brutal. El domingo pide piedad.", tone: "neutral" };
    else if (optionId === "c") effect = { car: { reliability: 4, pu: -1 }, text: "Motor de carrera. Menos flash, más meta.", tone: "good" };
    else effect = { car: { pu: 1, reliability: 1 }, text: "Mapa equilibrado. Ingenieros de PU contentos.", tone: "good" };
  } else if (id === "media") {
    if (optionId === "a") effect = { morale: 7, prestige: -4, text: "El recado a la FIA enciende a la afición y a un comisario.", tone: "neutral" };
    else if (optionId === "b") effect = { morale: 5, driverMorale: 3, text: "Elogio al equipo. Poco titular, buen vestuario.", tone: "good" };
    else effect = { text: "Rueda de prensa gris. Nadie se acuerda mañana.", tone: "neutral" };
  } else if (id === "costcap") {
    if (optionId === "a") effect = { car: { chassis: -2, aero: -2 }, text: "Recorte para cumplir el techo. El coche se queda corto.", tone: "bad" };
    else if (optionId === "b") {
      if (roll > 0.45) effect = { car: { chassis: 2 }, text: "La contabilidad aguanta. Sigues al límite.", tone: "good" };
      else effect = { prestige: -12, car: { chassis: -3, aero: -2 }, text: "Sanción por techo de gastos. Recorte de desarrollo y titular global.", tone: "bad" };
    } else effect = { budget: -10, prestige: 6, text: "Libros abiertos. Multa menor, imagen limpia.", tone: "good" };
  } else if (id === "crisis") {
    if (optionId === "a") effect = { budget: 22, prestige: -4, text: "Crédito puente. Hay invierno, hay intereses.", tone: "neutral" };
    else if (optionId === "b") {
      const teams = w.teams.map((tm) =>
        tm.id === t.id ? { ...tm, budget: tm.budget + 16 } : { ...tm, car: bumpCar(tm.car, "aero", 1) },
      );
      const next = applyEffects(
        { ...w, teams },
        { text: "Vendes tiempo de túnel. Cobras. Los demás corren un poco más.", tone: "neutral" },
        rng,
      );
      return finishDecision(next, rng, id);
    } else effect = { car: { chassis: -2, aero: -2 }, text: "Aguantas sin parche. El coche lo paga.", tone: "bad" };
  } else if (id === "pitcrew") {
    if (optionId === "a") effect = { budget: -6, morale: 5, text: "El pitlane entrena de madrugada. Las paradas bajan décimas.", tone: "good" };
    else if (optionId === "c") effect = { prestige: -3, car: { chassis: 1 }, text: "Fichas un gunner. El otro muro lo comenta en el paddock.", tone: "neutral" };
    else effect = { text: "Pitlane sin cambios. Ni milagros ni milésimas.", tone: "neutral" };
  } else if (id === "floor") {
    if (optionId === "a") {
      if (roll > 0.38) effect = { car: { aero: 5 }, text: "El suelo nuevo correlaciona. Primeras corridas por encima del mapa.", tone: "good" };
      else effect = { car: { aero: -2, chassis: -1 }, text: "El concepto no arranca. Habéis perdido el invierno.", tone: "bad" };
    } else if (optionId === "c") effect = { budget: -22, factory: 1, car: { aero: 2 }, text: "Dos suelos en paralelo. La factura duele; el dato llega.", tone: "good" };
    else effect = { car: { aero: 2 }, text: "Evolución del suelo actual. Sin sobresaltos.", tone: "good" };
  } else if (id === "protest") {
    if (optionId === "a") {
      if (roll > 0.45) {
        const teams = w.teams.map((tm) =>
          tm.id === t.id ? tm : { ...tm, car: bumpCar(tm.car, "aero", tm.prestige > 85 ? -2 : 0) },
        );
        const next = applyEffects(
          { ...w, teams },
          { prestige: 2, text: "La protesta cuela. A un rival de arriba le recortan el alerón.", tone: "good" },
          rng,
        );
        return finishDecision(next, rng, id);
      }
      effect = { prestige: -5, text: "La protesta se archiva. Quedas como el que se queja.", tone: "bad" };
    } else if (optionId === "c") {
      if (roll > 0.4) effect = { car: { aero: 2 }, text: "Copias el truco. Las verificaciones lo dejan pasar.", tone: "good" };
      else effect = { prestige: -4, car: { aero: -1 }, text: "Directiva exprés. El truco copiado sobra y hay que recortar.", tone: "bad" };
    } else effect = { prestige: 2, text: "Queja privada. La FIA mira, nadie se entera.", tone: "neutral" };
  } else if (id === "wellness") {
    if (optionId === "a") effect = { budget: -9, factory: 1, morale: 6, text: "Rotas y contratas. El muro llega más entero a julio.", tone: "good" };
    else if (optionId === "b") effect = { budget: -5, morale: 2, text: "Bonus de temporada. Compras semanas, no cabezas.", tone: "neutral" };
    else effect = { morale: -8, driverMorale: -3, text: "Aguantáis el año. Dos ingenieros piden el traslado en agosto.", tone: "bad" };
  } else if (id === "battery") {
    if (optionId === "a") effect = { car: { chassis: 3, reliability: -4 }, text: "Pack nuevo, kilos de menos. El ciclo de vida es una incógnita.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: -11, car: { chassis: 1, reliability: 1 }, text: "Dos proveedores. Logística pesada, margen técnico.", tone: "good" };
    else effect = { car: { reliability: 2 }, text: "Mismo pack. Pesado y conocido.", tone: "neutral" };
  } else if (id === "brakes") {
    if (optionId === "a") effect = { car: { chassis: 2 }, morale: -3, text: "Paquete de callejeras. El proveedor de siempre se enfada.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: 6, car: { reliability: 1 }, text: "Renováis. Hay descuento y continuidad.", tone: "good" };
    else effect = { budget: -7, car: { chassis: 1, aero: 1 }, text: "Dos paquetes según el circuito. El camión se llena.", tone: "good" };
  } else if (id === "fuel") {
    if (optionId === "a") effect = { car: { pu: 3, reliability: -3 }, text: "Mezcla de laboratorio. Rectas vivas, telemetría nerviosa.", tone: "neutral" };
    else if (optionId === "b") effect = { car: { pu: 1 }, text: "Solo el sábado. Compromiso de ingeniero.", tone: "good" };
    else effect = { car: { reliability: 2 }, text: "Mezcla homologada. Nadie se apunta un susto.", tone: "neutral" };
  } else if (id === "board") {
    if (optionId === "a") effect = { morale: 5, prestige: roll > 0.5 ? 3 : -6, text: roll > 0.5 ? "El consejo compra el discurso. El box se crece." : "Prometiste de más. El consejo toma nota.", tone: roll > 0.5 ? "good" : "bad" };
    else if (optionId === "b") effect = { prestige: -4, morale: 6, text: "Pides paciencia. El consejo se enfría, el vestuario respira.", tone: "neutral" };
    else {
      if (roll > 0.42) effect = { budget: 18, text: "El consejo suelta presupuesto. Hay invierno de verdad.", tone: "good" };
      else effect = { prestige: -5, text: "Pides dinero y te miran raro. Quedas débil en la mesa.", tone: "bad" };
    }
  } else if (id === "leak") {
    if (optionId === "a") effect = { morale: -5, prestige: roll > 0.5 ? 3 : -3, text: roll > 0.5 ? "Cazáis al topo. El USB era interno." : "Cacería en el box. Nadie confiesa y el ambiente se agriá.", tone: roll > 0.5 ? "good" : "bad" };
    else if (optionId === "b") effect = { car: { aero: -1 }, factory: 1, text: "Cambiáis el concepto para no regalar nada. Semanas tiradas, idea nueva.", tone: "neutral" };
    else effect = { car: { aero: roll > 0.55 ? 2 : -2 }, text: roll > 0.55 ? "Era bluff. Aceleráis y el suelo rinde." : "Corrían con tu suelo. El daño ya está hecho.", tone: roll > 0.55 ? "good" : "bad" };
  } else if (id === "sim") {
    if (optionId === "a") effect = { car: { chassis: 2, aero: 1 }, driverMorale: -6, text: "El titular se queda en el sim. Datos de oro, sábado frío.", tone: "neutral" };
    else if (optionId === "b") effect = { morale: 3, text: "La reserva come kilómetros de sim. El titular rueda en pista.", tone: "good" };
    else effect = { morale: 4, driverMorale: 3, text: "Los dos en pista. Menos correlación, más kilometraje real.", tone: "good" };
  } else if (id === "weight") {
    if (optionId === "a") effect = { car: { chassis: 3, reliability: -4 }, text: "Crash structure al límite. El coche vuela; un golpe te puede dejar fuera.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: -10, car: { chassis: 2 }, text: "Titanio y factura. Kilos fuera, tesorería dentro.", tone: "good" };
    else effect = { car: { reliability: 3 }, text: "Respetáis el margen. Más pesado, más entero.", tone: "neutral" };
  } else if (id === "fia_vote") {
    if (optionId === "a") effect = { prestige: 3, car: { aero: 1 }, text: "Se recorta el DRS. La clasificación vale más. Tu voto se nota.", tone: "good" };
    else if (optionId === "b") {
      const teams = w.teams.map((tm) =>
        tm.prestige >= 88 ? { ...tm, car: bumpCar(tm.car, "aero", -2) } : tm,
      );
      const next = applyEffects(
        { ...w, teams },
        { text: "Tope de túnel para todos. Los de arriba pierden más que tú.", tone: "good" },
        rng,
      );
      return finishDecision(next, rng, id);
    } else effect = { text: "Votas con el rebaño. Sin enemigos, sin milagros.", tone: "neutral" };
  } else if (id === "content") {
    if (optionId === "a") effect = { budget: 14, morale: -5, prestige: 2, text: "Cámaras en el muro. Cheque, pose y alguna frase de más.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: 6, prestige: 3, text: "Serie en fábrica. Marketing contento, el domingo intacto.", tone: "good" };
    else effect = { morale: 5, text: "Puerta cerrada. El box agradece el silencio.", tone: "good" };
  } else if (id === "suspension") {
    if (optionId === "a") effect = { car: { chassis: 3 }, driverMorale: -4, text: "Eje agresivo. Coche vivo, ventana estrecha, piloto al límite.", tone: "neutral" };
    else if (optionId === "b") effect = { car: { chassis: 1, reliability: 1 }, text: "Versión intermedia. El compromiso de siempre.", tone: "good" };
    else effect = { car: { reliability: 2 }, text: "Misma cinemática. Conocéis el techo.", tone: "neutral" };
  } else if (id === "wet_setup") {
    if (optionId === "a") effect = { car: { aero: -1 }, driverMorale: 4, text: "Test en mojado. Los pilotos se sueltan; el túnel pierde una semana.", tone: "good" };
    else if (optionId === "b") effect = { car: { chassis: 1 }, text: "Simulador de lluvia. Barato, menos real.", tone: "neutral" };
    else effect = { car: { aero: 2 }, text: "Túnel primero. El seco manda en este mundial.", tone: "good" };
  } else if (id === "youth_camp") {
    if (optionId === "a") effect = { budget: -5, morale: 3, prestige: 2, text: "Campus de cantera. El futuro se enciende, el veterano gruñe.", tone: "good" };
    else if (optionId === "b") effect = { budget: -2, morale: 2, text: "Solo la reserva al campus. Mensaje claro, factura menor.", tone: "neutral" };
    else effect = { driverMorale: 4, text: "Año de pista. El veterano sonríe y rueda.", tone: "good" };
  } else if (id === "cooling") {
    if (optionId === "a") effect = { car: { aero: 3, reliability: -4 }, text: "Carrocería cerrada. Rápido y caliente.", tone: "neutral" };
    else if (optionId === "b") effect = { car: { aero: 1, reliability: 1 }, text: "Paquete de calor. Perdéis poco, llegáis enteros.", tone: "good" };
    else effect = { car: { reliability: 3, aero: -2 }, text: "Sobreenfriáis. El motor vive, el crono no.", tone: "neutral" };
  } else if (id === "homologation") {
    if (optionId === "a") effect = { car: { reliability: 3, chassis: -2 }, text: "Engordáis el chasis. Pasáis el crash test, el coche pesa.", tone: "neutral" };
    else if (optionId === "b") effect = { morale: -3, car: { chassis: 1 }, text: "Retrasáis el test. Llegáis justos a la primera cita.", tone: "neutral" };
    else {
      if (roll > 0.4) effect = { prestige: 4, car: { chassis: 2 }, text: "El laboratorio acepta. Chasis ligero y homologado.", tone: "good" };
      else effect = { prestige: -7, car: { chassis: -2 }, text: "El lab no traga. Titular feo y chasis de más.", tone: "bad" };
    }
  } else if (id === "wind_alloc") {
    if (optionId === "a") effect = { car: { aero: 3 }, text: "Quemáis el cupo de túnel. El coche de invierno llega más hecho.", tone: "good" };
    else if (optionId === "b") effect = { car: { aero: 1 }, factory: 1, text: "Guardáis horas para julio. Arranque contenido, segundo tercio vivo.", tone: "neutral" };
    else {
      const teams = w.teams.map((tm) =>
        tm.id === t.id ? { ...tm, budget: tm.budget + 8 } : rng.chance(0.4) ? { ...tm, car: bumpCar(tm.car, "aero", 1) } : tm,
      );
      const next = applyEffects(
        { ...w, teams },
        { text: "Intercambiáis cupo. Entra caja. Un satélite corre un poco más.", tone: "neutral" },
        rng,
      );
      return finishDecision(next, rng, id);
    }
  } else if (id === "telemetry") {
    if (optionId === "a") effect = { car: { reliability: 3 }, prestige: -3, text: "Abrís los mapas al fabricante. El motor llega más entero.", tone: "neutral" };
    else if (optionId === "b") effect = { car: { reliability: 1 }, text: "Solo los sábados. Compromiso de ingeniero.", tone: "good" };
    else effect = { morale: 4, text: "Puerta cerrada. Tus datos se quedan en casa.", tone: "good" };
  } else if (id === "hospitality") {
    if (optionId === "a") effect = { prestige: 6, factory: -1, budget: -8, text: "Motorhome de dos plantas. Impresiona. La fábrica se queda justa.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: -4, prestige: 2, text: "Renovación contenida. Se ve bien, no duele tanto.", tone: "good" };
    else effect = { morale: 4, factory: 1, text: "El de siempre. El box agradece las prioridades.", tone: "good" };
  } else if (id === "driver_coach") {
    if (optionId === "a") effect = { budget: -9, driverMorale: 5, text: "El coach aterriza. Los dos asientos rinden; el veterano gruñe y mejora.", tone: "good" };
    else if (optionId === "b") effect = { budget: -4, morale: 2, text: "Solo el joven entra al programa. Mensaje claro.", tone: "neutral" };
    else effect = { morale: 4, text: "Sin coach externo. El muro manda.", tone: "good" };
  } else if (id === "kers") {
    if (optionId === "a") effect = { car: { pu: 3, chassis: -2 }, text: "Harvest al máximo. Rectas vivas, tren delantero nervioso.", tone: "neutral" };
    else if (optionId === "b") effect = { car: { pu: 1, chassis: 1 }, text: "Mapa equilibrado. El compromiso de siempre.", tone: "good" };
    else effect = { car: { chassis: 2 }, text: "Estabilidad primero. Menos harvest, coche más limpio.", tone: "good" };
  } else if (id === "academy_fund") {
    if (optionId === "a") effect = { budget: -3, prestige: 2, text: "Pagáis la beca. Un kartista de 16 entra en el radar.", tone: "good" };
    else if (optionId === "b") effect = { prestige: 1, text: "Compartís la beca con un satélite. Menos control, menos factura.", tone: "neutral" };
    else effect = { text: "Pasáis. Otro muro se queda al kartista.", tone: "neutral" };
  } else if (id === "steering") {
    if (optionId === "a") effect = { car: { chassis: 2, reliability: -2 }, driverMorale: 2, text: "Volante nuevo. Más control, más botones que fallan.", tone: "neutral" };
    else if (optionId === "b") effect = { car: { chassis: 1 }, text: "El titular lo prueba tres GPs. El otro, el de siempre.", tone: "good" };
    else effect = { car: { reliability: 1 }, driverMorale: 3, text: "El volante de siempre. Nadie se pierde un botón en Mónaco.", tone: "good" };
  } else if (id === "media_day") {
    if (optionId === "a") {
      if (roll > 0.55) effect = { prestige: 5, text: "Día de prensa con protocolo. Titulares limpios, suelo tapado.", tone: "good" };
      else effect = { prestige: 2, car: { aero: -1 }, text: "Una cámara se cuela. El suelo aparece en un foro.", tone: "bad" };
    } else if (optionId === "b") effect = { prestige: 2, text: "Cámaras en el motorhome. El túnel intacto.", tone: "good" };
    else effect = { text: "Fábrica cerrada. Sin titulares, sin fotos del suelo.", tone: "neutral" };
  } else if (id === "spare_chassis") {
    if (optionId === "a") effect = { budget: -16, morale: 3, text: "Tercer chasis homologado. Duermes en Mónaco. La caja no.", tone: "good" };
    else if (optionId === "b") effect = { budget: -6, car: { reliability: -1 }, text: "Chasis de 2025 adaptado. Sirve de puente.", tone: "neutral" };
    else effect = { budget: 4, text: "Sin recambio. Si rompes, usas el del compañero.", tone: "neutral" };
  } else if (id === "fuel_flow") {
    if (optionId === "a") {
      if (roll > 0.38) effect = { car: { pu: 3 }, text: "Caudalímetro al límite. Nadie pregunta. Rectas vivas.", tone: "good" };
      else effect = { car: { pu: -2 }, prestige: -5, text: "La FIA os pilla. Recorte de caudal y titular feo.", tone: "bad" };
    } else if (optionId === "c") {
      if (roll > 0.45) {
        const teams = w.teams.map((tm) =>
          tm.prestige >= 86 ? { ...tm, car: bumpCar(tm.car, "pu", -2) } : tm,
        );
        const next = applyEffects(
          { ...w, teams },
          { prestige: 2, text: "La denuncia cuela. A los de arriba les recortan caudal.", tone: "good" },
          rng,
        );
        return finishDecision(next, rng, id);
      }
      effect = { prestige: -4, text: "La denuncia se archiva. Quedas como el que se queja.", tone: "bad" };
    } else effect = { car: { reliability: 2 }, text: "Margen legal. Duermes. El crono no vuela.", tone: "neutral" };
  } else if (id === "night_shift") {
    if (optionId === "a") effect = { budget: -7, morale: -5, car: { chassis: 2, aero: 2 }, text: "Tercer turno hasta Melbourne. El coche llega. La gente, justa.", tone: "neutral" };
    else if (optionId === "b") effect = { budget: -3, car: { aero: 1 }, text: "Turno partido. Compromiso, menos milagros.", tone: "good" };
    else effect = { morale: 6, text: "Respetáis el convenio. El box agradece. El invierno se queda corto.", tone: "good" };
  } else if (id === "radio") {
    if (optionId === "a") {
      if (roll > 0.45) effect = { prestige: 4, morale: -3, text: "Radios en abierto. Titulares limpios... esta vez.", tone: "good" };
      else effect = { prestige: -4, driverMorale: -4, text: "Una frase de más en radio abierta da la vuelta al paddock.", tone: "bad" };
    } else if (optionId === "b") effect = { morale: 5, text: "Radios cerradas. El muro se entiende. La tele se queja.", tone: "good" };
    else effect = { prestige: 2, text: "Mezcla editada. Marketing recorta, nadie se quema.", tone: "neutral" };
  } else if (id === "livery") {
    if (optionId === "a") effect = { budget: 8, morale: -2, prestige: 2, text: "Librea nueva. El merchandising vuela. El vestuario tarda en reconocerse.", tone: "neutral" };
    else if (optionId === "c") effect = { prestige: 5, budget: -4, text: "Homenaje clásico. La afición aplaude; algún sponsor menos.", tone: "good" };
    else effect = { text: "Evolución de librea. Se reconoce el coche. Poco titular.", tone: "neutral" };
  } else if (id === "neighbor") {
    if (optionId === "a") {
      if (roll > 0.5) effect = { morale: 4, text: "La FIA mueve el garage. Respiráis lejos del rival directo.", tone: "good" };
      else effect = { prestige: -3, text: "La presión no cuela. Quedáis como el que pide sillas.", tone: "bad" };
    } else if (optionId === "c") effect = { morale: 2, text: "El satélite queda al lado. Más control, más habladurías.", tone: "neutral" };
    else effect = { text: "Aceptáis el sorteo. Sin enemigos, sin ventajas.", tone: "neutral" };
  } else if (id === "esports") {
    if (optionId === "a") effect = { budget: -3, car: { chassis: 1 }, text: "El sim racer entra. Primeras correlaciones útiles.", tone: "good" };
    else if (optionId === "b") effect = { budget: -1, text: "Tres meses de prueba. Luego se ve.", tone: "neutral" };
    else effect = { driverMorale: 3, text: "Pista primero. El sim se queda para ingenieros.", tone: "good" };
  } else if (id === "blankets") {
    if (optionId === "a") {
      if (roll > 0.5) effect = { car: { chassis: 2 }, text: "Llega el recorte de blankets. Habéis entrenado en frío. Ventaja clara.", tone: "good" };
      else effect = { car: { aero: -1 }, text: "No hay recorte. Habéis perdido una semana de túnel por entrenar en frío.", tone: "bad" };
    } else if (optionId === "c") {
      if (roll > 0.45) effect = { prestige: 2, text: "El lobby funciona. Los calentadores se quedan.", tone: "good" };
      else effect = { prestige: -2, text: "El recorte pasa igual. El lobby no sirvió.", tone: "bad" };
    } else effect = { text: "Esperáis la directiva. Nadie se adelanta.", tone: "neutral" };
  } else if (id === "hotel") {
    if (optionId === "a") effect = { budget: 6, morale: -6, text: "El muro duerme en el motorhome. Ahorráis. El ánimo baja.", tone: "neutral" };
    else if (optionId === "c") effect = { budget: -7, morale: 5, text: "Hoteles serios. El box llega entero. La factura también.", tone: "good" };
    else effect = { budget: -3, morale: 2, text: "Hoteles en callejeras. Compromiso razonable.", tone: "good" };
  } else if (id === "drone") {
    if (optionId === "a") {
      if (roll > 0.55) effect = { prestige: 5, text: "Drones en el shakedown. Imágenes de oro, suelo tapado.", tone: "good" };
      else effect = { prestige: 2, car: { aero: -1 }, text: "Una toma del fondo se cuela. El suelo aparece en un foro.", tone: "bad" };
    } else if (optionId === "b") effect = { prestige: 2, text: "Drones en el pitlane. El coche intacto.", tone: "good" };
    else effect = { text: "Shakedown cerrado. Sin titulares, sin fotos.", tone: "neutral" };
  }

  const next = applyEffects(w, effect, rng);
  return finishDecision(next, rng, id);
}

function weatherFor(rng: Rng): RaceResult["weather"] {
  const r = rng.next();
  if (r < 0.12) return "wet";
  if (r < 0.3) return "mixed";
  return "dry";
}

function raceScore(
  driver: Driver,
  team: Team,
  kind: TrackKind,
  weather: RaceResult["weather"],
  rng: Rng,
  w?: GameWorld,
) {
  const c = team.car;
  let carP = c.chassis * 0.3 + c.aero * 0.3 + c.pu * 0.28 + c.reliability * 0.12;
  if (kind === "power") carP = c.pu * 0.46 + c.chassis * 0.2 + c.aero * 0.18 + c.reliability * 0.16;
  if (kind === "aero") carP = c.aero * 0.44 + c.chassis * 0.28 + c.pu * 0.16 + c.reliability * 0.12;
  if (kind === "street") carP = c.chassis * 0.28 + c.aero * 0.22 + c.pu * 0.18 + c.reliability * 0.32;

  const pace =
    weather === "wet"
      ? driver.wet * 0.7 + driver.pace * 0.3
      : weather === "mixed"
        ? driver.wet * 0.4 + driver.pace * 0.6
        : driver.pace;

  const streetBoost = kind === "street" ? driver.racecraft * 0.16 + driver.consistency * 0.1 : 0;
  const st = strategyMods(driver, team);
  const noise = (rng.next() - 0.5) * (weather === "dry" ? 9.5 : 14) * st.noise;
  const morale = (driver.morale - 70) * 0.12;
  let score =
    carP * 0.5 +
    pace * 0.26 +
    driver.racecraft * 0.1 +
    driver.consistency * 0.08 +
    streetBoost +
    noise +
    morale +
    st.score;
  if (w && isPlayerAffected(w, driver.id, team.id)) score += playerRaceBias(difficultyOf(w));
  return score;
}

function dnfChance(
  driver: Driver,
  team: Team,
  kind: TrackKind,
  weather: RaceResult["weather"],
  w?: GameWorld,
) {
  let p =
    0.012 +
    ((100 - team.car.reliability) / 100) * 0.23 +
    ((100 - driver.consistency) / 100) * 0.08;
  if (kind === "street") p += 0.04;
  if (weather === "wet") p += 0.055;
  if (weather === "mixed") p += 0.032;
  p += strategyMods(driver, team).dnf;
  if (w && isPlayerAffected(w, driver.id, team.id)) p += playerDnfBonus(difficultyOf(w));
  return Math.min(0.45, Math.max(0.004, p));
}

export function simulateSeason(w: GameWorld): GameWorld {
  const rng = new Rng(w.seed);
  const calendar = sortByDate((w.calendar?.length ? w.calendar : CALENDAR).map((r) => hydrateTrack(r)));
  const activeTeams = w.teams.filter((t) => t.active);
  const raceSeats = w.drivers.filter((d) => d.status === "f1" && d.teamId && activeTeams.some((t) => t.id === d.teamId));
  const rules = worldRules(w);
  const raceByRace = seasonPaceOf(w) === "race";
  const continuing =
    w.seasonLog?.year === w.year &&
    (w.seasonLog.races?.length ?? 0) > 0 &&
    (w.seasonLog.races.length < calendar.length);

  const pointsTable =
    continuing && w.seasonSim?.pointsTable?.length
      ? w.seasonSim.pointsTable
      : !rules.dynamicPoints && rules.pointsTable.length
        ? rules.pointsTable
        : scoringTable(calendar.length, activeTeams.length, rules);

  const absences = new Map<string, Set<number>>();
  if (continuing && w.seasonSim?.absences) {
    for (const [id, list] of Object.entries(w.seasonSim.absences)) {
      absences.set(id, new Set(list));
    }
  } else {
    for (const d of raceSeats) {
      const missed = new Set<number>();
      if (rng.chance(0.1)) {
        const start = rng.int(0, Math.max(0, calendar.length - 1));
        const len = rng.int(1, Math.min(3, calendar.length - start));
        for (let k = 0; k < len; k++) missed.add(start + k);
      }
      for (let k = 0; k < calendar.length; k++) {
        if (rng.chance(0.016)) missed.add(k);
      }
      if (missed.size) absences.set(d.id, missed);
    }
  }

  const wdc = new Map<string, WdcRow>();
  const wcc = new Map<string, WccRow>();
  const ensureWdc = (driver: Driver, teamId: string) => {
    if (!wdc.has(driver.id)) {
      wdc.set(driver.id, {
        driverId: driver.id,
        teamId,
        points: 0,
        wins: 0,
        podiums: 0,
        dnfs: 0,
        starts: 0,
      });
    }
    return wdc.get(driver.id)!;
  };
  for (const d of raceSeats) ensureWdc(d, d.teamId!);
  for (const t of activeTeams) wcc.set(t.id, { teamId: t.id, points: 0, wins: 0 });

  const races: RaceResult[] = continuing && w.seasonLog ? [...w.seasonLog.races] : [];
  const mid = Math.floor(calendar.length / 2);
  const startI = races.length;
  const endI = raceByRace ? Math.min(startI + 1, calendar.length) : calendar.length;

  let teams = w.teams.map((t) => ({ ...t, car: { ...t.car }, recentWcc: [...(t.recentWcc ?? [])] }));
  let drivers = w.drivers.map((d) => ({ ...d }));
  const newsItems = [...w.news];
  let midApplied = Boolean(continuing && w.seasonSim?.midApplied);

  const pickGuest = (teamId: string, used: Set<string>) => {
    const pool = drivers
      .filter(
        (d) =>
          !used.has(d.id) &&
          (d.status === "f2" || d.status === "free" || (d.status === "reserve" && d.teamId !== teamId)),
      )
      .sort((a, b) => overall(b) - overall(a));
    const academy = pool.find((d) => d.teamId === teamId);
    return academy ?? pool[0] ?? null;
  };

  for (let i = startI; i < endI; i++) {
    if (i === mid && !midApplied) {
      teams = teams.map((t) => ({
        ...t,
        car: addCar(t.car, {
          chassis: rng.float(0.2, 1.4),
          aero: rng.float(0.2, 1.6),
          pu: rng.float(0, 0.8),
          reliability: rng.float(0, 1.1),
        }),
      }));
      midApplied = true;
    }
    const race = calendar[i]!;
    const weather = weatherFor(rng);
    type Row = {
      driver: Driver;
      team: Team;
      score: number;
      dnf: boolean;
      reason?: string;
      substitute?: boolean;
      replacingId?: string;
    };
    const built: Row[] = [];
    const usedIds = new Set<string>();

    for (const team of activeTeams) {
      const liveTeam = teams.find((t) => t.id === team.id);
      if (!liveTeam) continue;
      const seats = teamDrivers(drivers, team.id);
      const reserves = teamReserves(drivers, team.id);
      const out = seats.filter((d) => absences.get(d.id)?.has(i));
      const available = seats.filter((d) => !absences.get(d.id)?.has(i));
      const starters: { driver: Driver; substitute: boolean; replacingId?: string }[] = available.map((d) => ({
        driver: d,
        substitute: false,
      }));

      for (const missing of out) {
        if (starters.length >= 2) break;
        const sub = reserves.find(
          (r) =>
            !usedIds.has(r.id) &&
            !starters.some((s) => s.driver.id === r.id) &&
            !absences.get(r.id)?.has(i),
        );
        if (sub) {
          starters.push({ driver: sub, substitute: true, replacingId: missing.id });
          if (team.id === w.playerTeamId || missing.reputation >= 88) {
            newsItems.unshift(
              news(
                w.year,
                `${sub.name} sustituye a ${missing.name} en ${race.city} (${team.shortName}).`,
                "neutral",
                rng,
              ),
            );
          }
          continue;
        }
        const guest = pickGuest(team.id, new Set([...usedIds, ...starters.map((s) => s.driver.id)]));
        if (guest) {
          starters.push({ driver: guest, substitute: true, replacingId: missing.id });
        }
      }

      while (starters.length < 2) {
        const guest = pickGuest(team.id, new Set([...usedIds, ...starters.map((s) => s.driver.id)]));
        if (!guest) break;
        starters.push({ driver: guest, substitute: true });
      }

      for (const slot of starters) {
        usedIds.add(slot.driver.id);
        const dnf = rng.chance(dnfChance(slot.driver, liveTeam, race.kind, weather, w));
        built.push({
          driver: slot.driver,
          team: liveTeam,
          score: dnf ? rng.float(-20, 0) : raceScore(slot.driver, liveTeam, race.kind, weather, rng, w),
          dnf,
          reason: dnf ? rng.pick(DNF_REASONS) : undefined,
          substitute: slot.substitute,
          replacingId: slot.replacingId,
        });
      }
    }

    const finishers = built.filter((b) => !b.dnf).sort((a, b) => b.score - a.score);
    const dnfs = built.filter((b) => b.dnf).sort((a, b) => b.score - a.score);
    const order = [...finishers, ...dnfs];
    const rows = order.map((row, idx) => {
      const pos = idx + 1;
      const points = row.dnf ? 0 : pointsTable[idx] ?? 0;
      const entry = ensureWdc(row.driver, row.team.id);
      entry.teamId = row.team.id;
      entry.points += points;
      entry.starts += 1;
      const wccRow = wcc.get(row.team.id);
      if (!row.dnf && pos === 1) {
        entry.wins += 1;
        if (wccRow) wccRow.wins += 1;
      }
      if (!row.dnf && pos <= 3) entry.podiums += 1;
      if (row.dnf) entry.dnfs += 1;
      if (wccRow) wccRow.points += points;
      return {
        pos,
        driverId: row.driver.id,
        teamId: row.team.id,
        points,
        dnf: row.dnf,
        reason: row.reason,
        substitute: row.substitute,
        replacingId: row.replacingId,
      };
    });
    races.push({ raceId: race.id, weather, rows });
  }

  const absenceRec: Record<string, number[]> = {};
  for (const [id, set] of absences) absenceRec[id] = [...set];
  const seasonSimState = { absences: absenceRec, pointsTable, midApplied };

  wdc.clear();
  wcc.clear();
  for (const t of activeTeams) wcc.set(t.id, { teamId: t.id, points: 0, wins: 0 });
  for (const race of races) {
    for (const row of race.rows) {
      const drv = drivers.find((d) => d.id === row.driverId);
      if (!drv) continue;
      const entry = ensureWdc(drv, row.teamId);
      entry.teamId = row.teamId;
      entry.points += row.points;
      entry.starts += 1;
      const wccRow = wcc.get(row.teamId) ?? { teamId: row.teamId, points: 0, wins: 0 };
      if (!wcc.has(row.teamId)) wcc.set(row.teamId, wccRow);
      if (!row.dnf && row.pos === 1) {
        entry.wins += 1;
        wccRow.wins += 1;
      }
      if (!row.dnf && row.pos <= 3) entry.podiums += 1;
      if (row.dnf) entry.dnfs += 1;
      wccRow.points += row.points;
    }
  }

  const seasonLog: SeasonLog = {
    year: w.year,
    calendar,
    races,
    wdc: [...wdc.values()].sort((a, b) => b.points - a.points || b.wins - a.wins),
    wcc: [...wcc.values()].sort((a, b) => b.points - a.points || b.wins - a.wins),
    pointsTable,
    teamLooks: snapshotTeamLooks(teams, w.sponsors),
  };

  if (raceByRace && seasonLog.races.length < calendar.length) {
    let nextWorld: GameWorld = {
      ...w,
      teams,
      drivers,
      seasonLog,
      seasonSim: seasonSimState,
      news: keepNews(newsItems),
      seed: rng.state(),
      phase: "sim",
      playPhase: "sim",
    };
    return nextWorld;
  }

  const playerWcc = seasonLog.wcc.findIndex((r) => r.teamId === w.playerTeamId) + 1;
  const playerDrivers = drivers.filter((d) => d.teamId === w.playerTeamId && (d.status === "f1" || d.status === "reserve"));
  const best = seasonLog.wdc.filter((r) => playerDrivers.some((d) => d.id === r.driverId));
  const bestPos = best.length ? seasonLog.wdc.findIndex((r) => r.driverId === best[0]!.driverId) + 1 : 22;
  const wins = best.reduce((s, r) => s + r.wins, 0);
  const points = seasonLog.wcc.find((r) => r.teamId === w.playerTeamId)?.points ?? 0;

  let titlesWcc = w.titlesWcc;
  let titlesWdc = w.titlesWdc;
  const me = playerDriver(w);
  if (isManaging(w) && playerWcc === 1) {
    titlesWcc += 1;
    newsItems.unshift(news(w.year, `Campeones del mundo de constructores ${w.year}.`, "good", rng));
  }
  const champ = seasonLog.wdc[0];
  if (isManaging(w) && champ && playerDrivers.some((d) => d.id === champ.driverId)) {
    titlesWdc += 1;
    const dn = w.drivers.find((d) => d.id === champ.driverId);
    if (dn) newsItems.unshift(news(w.year, `${dn.name} es campeón del mundo ${w.year}.`, "good", rng));
  }
  if (isDriverMode(w) && me && champ && champ.driverId === me.id) {
    titlesWdc += 1;
    newsItems.unshift(news(w.year, `${me.name} es campeón del mundo ${w.year}.`, "good", rng));
  }

  const moraleAdj = playerWcc <= 3 ? 8 : playerWcc <= 6 ? 2 : playerWcc >= 9 ? -8 : -2;
  teams = teams.map((t) => {
    const pos = seasonLog.wcc.findIndex((r) => r.teamId === t.id) + 1;
    const pts = seasonLog.wcc.find((r) => r.teamId === t.id)?.points;
    const delta = pos === 1 ? 8 : pos <= 3 ? 4 : pos >= activeTeams.length - 1 ? -6 : pos > 7 ? -2 : 1;
    const recentWcc = t.active && pts != null ? [...t.recentWcc, pts].slice(-4) : t.recentWcc;
    return {
      ...t,
      morale: clamp(t.morale + delta + (t.id === w.playerTeamId ? moraleAdj - delta : 0), 20, 99),
      prestige: clamp(t.prestige + (pos <= 3 ? 3 : pos >= 10 ? -2 : 0), 20, 99),
      consecutiveLast: t.active && pos === activeTeams.length ? t.consecutiveLast + 1 : t.active ? 0 : t.consecutiveLast,
      recentWcc,
    };
  });

  drivers = drivers.map((d) => {
    const row = seasonLog.wdc.find((r) => r.driverId === d.id);
    if (!row) return d;
    const pos = seasonLog.wdc.findIndex((r) => r.driverId === d.id) + 1;
    return {
      ...d,
      careerWins: d.careerWins + row.wins,
      championships: d.championships + (pos === 1 ? 1 : 0),
      morale: clamp(d.morale + (pos <= 3 ? 8 : pos <= 8 ? 2 : pos >= 16 ? -7 : -1), 20, 99),
      reputation: clamp(d.reputation + (pos === 1 ? 5 : pos <= 3 ? 2 : pos >= 18 ? -3 : 0), 20, 99),
    };
  });

  const driverRows = isSpectator(w) || isManagerFree(w)
    ? []
    : isDriverMode(w) && me
      ? seasonLog.wdc
          .filter((r) => r.driverId === me.id)
          .map((r) => ({
            driverId: r.driverId,
            pos: seasonLog.wdc.findIndex((x) => x.driverId === r.driverId) + 1,
            points: r.points,
            wins: r.wins,
            role: (me.status === "f1" || me.status === "reserve" ? me.status : "f1") as SeatRole,
          }))
      : (() => {
          const seats = teamDrivers(drivers, w.playerTeamId);
          const reserves = teamReserves(drivers, w.playerTeamId);
          const listed = [...seats, ...reserves];
          return listed.map((d) => {
            const r = seasonLog.wdc.find((x) => x.driverId === d.id);
            return {
              driverId: d.id,
              pos: r ? seasonLog.wdc.findIndex((x) => x.driverId === d.id) + 1 : 0,
              points: r?.points ?? 0,
              wins: r?.wins ?? 0,
              role: (d.status === "reserve" ? "reserve" : "f1") as SeatRole,
            };
          });
        })();

  const history = isSpectator(w)
    ? w.history
    : isDriverMode(w) && me
      ? [
          ...w.history,
          {
            year: w.year,
            teamId: me.teamId ?? "",
            wccPos: me.teamId ? seasonLog.wcc.findIndex((r) => r.teamId === me.teamId) + 1 : 0,
            wdcPos: seasonLog.wdc.findIndex((r) => r.driverId === me.id) + 1,
            points: seasonLog.wdc.find((r) => r.driverId === me.id)?.points ?? 0,
            wins: seasonLog.wdc.find((r) => r.driverId === me.id)?.wins ?? 0,
            podiums: seasonLog.wdc.find((r) => r.driverId === me.id)?.podiums ?? 0,
            starts: seasonLog.wdc.find((r) => r.driverId === me.id)?.starts ?? 0,
            dnfs: seasonLog.wdc.find((r) => r.driverId === me.id)?.dnfs ?? 0,
            role: (me.status === "f1" || me.status === "reserve" ? me.status : "free") as "f1" | "reserve" | "free",
            drivers: driverRows,
          },
        ]
      : isManagerFree(w) || !w.playerTeamId
        ? [
            ...w.history,
            {
              year: w.year,
              teamId: "",
              wccPos: 0,
              wdcPos: 0,
              points: 0,
              wins: 0,
              role: "manager" as const,
              drivers: [],
            },
          ]
        : [
            ...w.history,
            {
              year: w.year,
              teamId: w.playerTeamId,
              wccPos: playerWcc,
              wdcPos: bestPos,
              points,
              wins,
              role: "manager" as const,
              drivers: driverRows,
              wccTarget: w.objective?.wccTarget,
              driverTarget: w.objective?.driverTarget,
            },
          ];

  const archive = [...(w.archive ?? []).filter((a) => a.year !== w.year), seasonLog];

  let objective = w.objective ?? makeSeasonObjective({ ...w, teams, drivers });
  let missedObjectives = w.missedObjectives ?? 0;
  let firedThisYear = false;
  if (isManaging(w) && objective) {
    const graded = evaluateObjective({ ...w, teams, drivers, objective, missedObjectives }, seasonLog);
    objective = graded.objective;
    missedObjectives = graded.missed;
    newsItems.unshift(news(w.year, graded.note, graded.fire ? "bad" : graded.objective.status === "met" ? "good" : "neutral", rng, "career"));
    if (graded.fire) {
      firedThisYear = true;
      newsItems.unshift(
        news(
          w.year,
          `El consejo de ${playerTeam({ ...w, teams }).name} te echa del muro. Al cierre de temporada quedás libre.`,
          "bad",
          rng,
          "career",
        ),
      );
    }
  }

  let nextWorld: GameWorld = {
    ...w,
    teams,
    drivers,
    seasonLog,
    archive,
    history,
    news: keepNews(newsItems),
    titlesWcc,
    titlesWdc,
    seed: rng.state(),
    phase: "sim",
    playPhase: "sim",
    seasonSim: null,
    objective,
    missedObjectives,
    firedThisYear,
  };
  try {
    const judged = evaluateAchievements(nextWorld);
    if (judged.unlocked.length) {
      const rng2 = new Rng(nextWorld.seed);
      const extra = judged.unlocked.map((a) =>
        news(nextWorld.year, `Logro: ${a.title}. ${a.hint}`, "good", rng2, "career"),
      );
      nextWorld = {
        ...judged.world,
        news: keepNews([...extra, ...judged.world.news]),
        seed: rng2.state(),
      };
    } else {
      nextWorld = judged.world;
    }
  } catch {
    /* logros no pueden tumbar el cierre */
  }
  return nextWorld;
}

function codeFrom(name: string) {
  const parts = name.toUpperCase().split(" ");
  const last = parts[parts.length - 1] ?? "XXX";
  return last.replace(/[^A-Z]/g, "").slice(0, 3).padEnd(3, "X");
}

function generateJunior(w: GameWorld, rng: Rng, academyId?: string | null): Driver {
  const used = new Set(w.drivers.map((d) => d.name));
  let name = "";
  let last = "";
  for (let i = 0; i < 12; i++) {
    const first = rng.pick(FIRST_NAMES);
    last = rng.pick(LAST_NAMES);
    name = `${first} ${last}`;
    if (!used.has(name)) break;
  }
  const nat = NAME_NATS[last] ?? rng.pick(["ITA", "GBR", "FRA", "ESP", "GER", "BRA", "JPN", "USA", "AUS", "MEX", "NED", "FIN"]);
  const roll = rng.next();
  let potential: number;
  let paceLo: number;
  let paceHi: number;
  if (roll < 0.1) {
    potential = rng.int(95, 99);
    paceLo = 81;
    paceHi = 90;
  } else if (roll < 0.42) {
    potential = rng.int(90, 96);
    paceLo = 77;
    paceHi = 86;
  } else {
    potential = rng.int(82, 92);
    paceLo = 73;
    paceHi = 83;
  }
  const pace = rng.int(paceLo, Math.min(paceHi, potential - 4));
  const usedNums = usedRaceNumbers(w.drivers);
  let number = rng.int(2, 98);
  for (let i = 0; i < 20 && usedNums.has(number); i++) number = rng.int(2, 98);
  const seq = w.nextDriverSeq;
  const active = w.teams.filter((t) => t.active);
  const attached = academyId ?? (rng.chance(0.5) && active.length ? rng.pick(active).id : null);
  const junior: Driver = {
    id: `gen-${seq}`,
    name,
    code: codeFrom(name),
    number,
    nationality: nat,
    birthYear: w.year - rng.int(17, 21),
    pace,
    racecraft: clamp(pace + rng.int(-5, 5)),
    wet: rng.int(70, 92),
    development: rng.int(74, 94),
    consistency: rng.int(70, 88),
    potential,
    reputation: rng.int(52, 70),
    salaryDemand: 1.2,
    status: "f2",
    teamId: attached,
    contractYears: 0,
    salary: 0,
    morale: rng.int(72, 90),
    careerWins: 0,
    championships: 0,
    generated: true,
    strategy: pickDriverStrategy(
      {
        pace,
        racecraft: clamp(pace + rng.int(-5, 5)),
        consistency: rng.int(70, 88),
      } as Driver,
      rng,
    ),
  };
  junior.salaryDemand = driverMarketSalary(w, junior, "reserve");
  return junior;
}

function willAiSign(driver: Driver, team: Team, year: number) {
  const ov = overall(driver);
  const a = age(driver, year);
  if (ov - 12 > team.prestige && team.prestige < 80 && a < 32) return false;
  if (driver.reputation > team.prestige + 25 && ov > 88) return false;
  if (a > 38 && team.prestige > 85 && ov < 90) return false;
  return true;
}

function maybeAiTransfers(w: GameWorld, rng: Rng): GameWorld {
  let drivers = w.drivers.map((d) => ({ ...d }));
  const newsItems = [...w.news];
  const aiTeams = w.teams.filter((t) => t.active && t.id !== managedTeamId(w));
  if (aiTeams.length < 2) return w;

  const maxMoves = rng.int(1, 4);
  let moved = 0;
  const taken = new Set<string>();

  for (const buyer of rng.shuffle(aiTeams)) {
    if (moved >= maxMoves) break;
    if (!rng.chance(0.42)) continue;
    const seats = drivers.filter((d) => d.teamId === buyer.id && d.status === "f1");
    if (seats.length < 2) continue;
    const weakest = [...seats].filter((d) => d.id !== w.playerDriverId).sort((a, b) => overall(a) - overall(b))[0];
    if (!weakest) continue;

    const targets = drivers.filter((d) => {
      if (taken.has(d.id)) return false;
      if (d.status !== "f1" || !d.teamId) return false;
      if (d.teamId === buyer.id || d.id === w.playerDriverId) return false;
      const seller = w.teams.find((t) => t.id === d.teamId);
      if (!seller || !seller.active) return false;
      if (d.contractYears >= 4) return false;
      if (!willAiSign(d, buyer, w.year)) return false;
      if (overall(d) < overall(weakest) + 2) return false;
      const powerGap = teamPower(buyer) - teamPower(seller);
      if (powerGap < -10 && d.contractYears >= 2) return false;
      if (powerGap < 0 && d.reputation >= 90 && d.contractYears >= 2) return false;
      return true;
    });
    if (!targets.length) continue;
    const pick = [...targets].sort((a, b) => {
      const sa = overall(a) + (buyer.academy.includes(a.id) ? 5 : 0) - a.contractYears * 2;
      const sb = overall(b) + (buyer.academy.includes(b.id) ? 5 : 0) - b.contractYears * 2;
      return sb - sa;
    })[0];
    if (!pick) continue;
    const seller = w.teams.find((t) => t.id === pick.teamId);
    if (!seller) continue;
    if (teamPower(seller) > teamPower(buyer) + 8 && !rng.chance(0.28)) continue;

    const years = capContractYears(pick, rng.int(1, pick.reputation > 85 ? 3 : 4), w.year);
    const salary = Math.round(Math.max(pick.salary * 1.18, pick.salaryDemand * 1.1) * 10) / 10;
    drivers = drivers.map((d) => {
      if (d.id === pick.id) {
        return {
          ...d,
          teamId: buyer.id,
          status: "f1" as const,
          contractYears: years,
          salary,
          lastDealYear: w.year,
          morale: clamp(d.morale + 5, 20, 99),
        };
      }
      if (d.id === weakest.id && weakest.id !== pick.id) {
        return {
          ...d,
          status: "free" as const,
          teamId: null,
          contractYears: 0,
          salary: 0,
          morale: clamp(d.morale - 6, 20, 99),
        };
      }
      return d;
    });
    taken.add(pick.id);
    taken.add(weakest.id);
    const filled = fillTeamVacancy(drivers, seller, w.year, managedTeamId(w), rng, w.nextDriverSeq, w.playerDriverId);
    drivers = filled.drivers;
    newsItems.unshift(
      news(
        w.year,
        `${pick.name} deja ${seller.name} y ficha por ${buyer.name} (${years} ${years === 1 ? "año" : "años"}).${
          filled.signed ? ` ${seller.shortName} responde con ${filled.signed.name}.` : ""
        }`,
        "neutral",
        rng,
      ),
    );
    moved += 1;
    if (filled.signed) taken.add(filled.signed.id);
    w = { ...w, nextDriverSeq: filled.nextSeq };
  }

  return { ...w, drivers, news: keepNews(newsItems) };
}

function fillAiSeats(w: GameWorld, rng: Rng, includeManaged = false): GameWorld {
  let drivers = w.drivers.map((d) => ({ ...d }));
  const newsItems = [...w.news];
  const managed = includeManaged ? "" : managedTeamId(w);
  const skipId = includeManaged ? undefined : w.playerDriverId;
  const teams = w.teams.filter((t) => t.active && t.id !== managed);
  let nextSeq = w.nextDriverSeq;

  for (const team of rng.shuffle(teams)) {
    let seats = drivers.filter((d) => d.teamId === team.id && d.status === "f1");
    while (seats.length < 2) {
      const pool = drivers
        .filter((d) => d.status === "free" || d.status === "f2" || (d.status === "reserve" && d.teamId !== managed))
        .filter((d) => d.id !== skipId)
        .filter((d) => d.teamId !== managed)
        .filter((d) => willAiSign(d, team, w.year));
      const ranked = [...pool].sort((a, b) => {
        const sa =
          overall(a) +
          (team.academy.includes(a.id) ? 6 : 0) +
          (a.teamId === team.id ? 3 : 0) +
          (a.status === "reserve" ? 2 : 0) -
          age(a, w.year) * 0.15;
        const sb =
          overall(b) +
          (team.academy.includes(b.id) ? 6 : 0) +
          (b.teamId === team.id ? 3 : 0) +
          (b.status === "reserve" ? 2 : 0) -
          age(b, w.year) * 0.15;
        return sb - sa;
      });
      const pick = ranked[0];
      if (!pick) {
        const junior = generateJunior({ ...w, drivers, nextDriverSeq: nextSeq }, rng);
        nextSeq += 1;
        junior.status = "f1";
        junior.teamId = team.id;
        junior.contractYears = rng.int(1, 3);
        junior.salary = junior.salaryDemand;
        junior.lastDealYear = w.year;
        drivers.push(junior);
        newsItems.unshift(news(w.year, `${team.name} sube a ${junior.name} desde la cantera.`, "neutral", rng));
        seats = drivers.filter((d) => d.teamId === team.id && d.status === "f1");
        continue;
      }
      const years = capContractYears(pick, rng.int(1, pick.reputation > 85 ? 3 : 4), w.year);
      drivers = drivers.map((d) =>
        d.id === pick.id
          ? {
              ...d,
              status: "f1" as const,
              teamId: team.id,
              contractYears: years,
              salary: Math.round(pick.salaryDemand * rng.float(0.9, 1.15) * 10) / 10,
              lastDealYear: w.year,
            }
          : d,
      );
      newsItems.unshift(
        news(w.year, `${pick.name} ficha por ${team.name} (${years} ${years === 1 ? "año" : "años"}).`, "neutral", rng),
      );
      seats = drivers.filter((d) => d.teamId === team.id && d.status === "f1");
    }
    const reserveCount = drivers.filter((d) => d.teamId === team.id && d.status === "reserve").length;
    const wantSecond =
      reserveCount === 1 && rng.chance(team.prestige >= 86 ? 0.2 : team.prestige >= 76 ? 0.08 : 0.04);
    if (reserveCount === 0 || wantSecond) {
      const pool = drivers
        .filter((d) => d.status === "f2" || d.status === "free")
        .filter((d) => d.id !== skipId)
        .filter((d) => d.teamId !== managed)
        .filter((d) => willAiSign(d, team, w.year));
      const ranked = [...pool].sort((a, b) => {
        const sa =
          overall(a) +
          (team.academy.includes(a.id) ? 8 : 0) +
          (a.teamId === team.id ? 4 : 0) -
          age(a, w.year) * 0.1;
        const sb =
          overall(b) +
          (team.academy.includes(b.id) ? 8 : 0) +
          (b.teamId === team.id ? 4 : 0) -
          age(b, w.year) * 0.1;
        return sb - sa;
      });
      const pick = ranked[0];
      if (pick) {
        const years = capContractYears(pick, rng.int(1, 2), w.year);
        const salary = Math.round(pick.salaryDemand * rng.float(0.35, 0.55) * 10) / 10;
        drivers = drivers.map((d) =>
          d.id === pick.id
            ? {
                ...d,
                status: "reserve" as const,
                teamId: team.id,
                contractYears: years,
                salary,
                lastDealYear: w.year,
              }
            : d,
        );
      } else {
        const junior = generateJunior({ ...w, drivers, nextDriverSeq: nextSeq }, rng, team.id);
        nextSeq += 1;
        junior.status = "reserve";
        junior.teamId = team.id;
        junior.contractYears = rng.int(1, 2);
        junior.salary = Math.round(junior.salaryDemand * 0.45 * 10) / 10;
        junior.lastDealYear = w.year;
        drivers.push(junior);
      }
    }
  }

  return { ...w, drivers, news: keepNews(newsItems), nextDriverSeq: nextSeq };
}

function struggleScore(t: Team, activeCount: number) {
  const recent = t.recentWcc ?? [];
  const last = recent[recent.length - 1] ?? 40;
  const avg = recent.length ? recent.reduce((s, n) => s + n, 0) / recent.length : last;
  const protectedMul = PROTECTED_TEAMS.has(t.id) ? 0.18 : 1;
  return (
    ((90 - avg) * 1.15 + (80 - last) * 0.7 + t.consecutiveLast * 18 + (60 - t.prestige) * 0.35 + (90 - t.budget) * 0.08) *
    protectedMul *
    (activeCount > 11 ? 1.1 : 1)
  );
}

function pickWeighted<T>(items: { item: T; weight: number }[], rng: Rng): T | null {
  const usable = items.filter((x) => x.weight > 0);
  if (!usable.length) return null;
  const total = usable.reduce((s, x) => s + x.weight, 0);
  let r = rng.next() * total;
  for (const x of usable) {
    r -= x.weight;
    if (r <= 0) return x.item;
  }
  return usable[usable.length - 1]!.item;
}

function sortCalendar(races: RaceWeekend[]) {
  return [...races].sort((a, b) => a.slot - b.slot);
}

function shakeCalendar(current: RaceWeekend[], rng: Rng, pool: RaceWeekend[], minRaces: number, maxRaces: number) {
  let calendar = current.map((r) => ({ ...r }));
  const dropped: RaceWeekend[] = [];
  const added: RaceWeekend[] = [];
  const lo = Math.min(minRaces, maxRaces);
  const hi = Math.max(minRaces, maxRaces);
  const target = rng.int(lo, hi);
  const present = new Set(calendar.map((r) => r.id));
  const source = pool.length ? pool : TRACK_POOL;

  const dropOne = () => {
    const rotating = calendar.filter((r) => !r.core);
    if (!rotating.length) return;
    const pick = rng.pick(rotating);
    calendar = calendar.filter((r) => r.id !== pick.id);
    present.delete(pick.id);
    dropped.push(pick);
  };

  const addOne = () => {
    const rest = source.filter((r) => !present.has(r.id));
    if (!rest.length) return;
    const pick = rng.pick(rest);
    calendar.push({ ...pick });
    present.add(pick.id);
    added.push(pick);
  };

  while (calendar.length > target && calendar.some((r) => !r.core)) dropOne();
  while (calendar.length < target) addOne();

  const swaps = rng.int(0, 2);
  for (let i = 0; i < swaps; i++) {
    if (calendar.filter((r) => !r.core).length === 0) break;
    dropOne();
    addOne();
  }

  if (!calendar.some((r) => r.id === "abu")) {
    const abu = source.find((r) => r.id === "abu") ?? TRACK_POOL.find((r) => r.id === "abu");
    if (abu) calendar.push({ ...abu });
  }

  const dated = scheduleCalendar(calendar, rng, true);
  return { calendar: dated, dropped, added };
}

function instantiateTeam(blueprint: Team, year: number, rng: Rng): Team {
  return openTeamStint(
    {
      ...blueprint,
      car: {
        chassis: rng.int(62, 74),
        aero: rng.int(62, 74),
        pu: rng.int(70, 84),
        reliability: rng.int(64, 76),
      },
      consecutiveLast: 0,
      recentWcc: [],
      budget: blueprint.budget + rng.int(-10, 12),
    },
    year,
  );
}

function reviveTeam(pick: Team, year: number, rng: Rng): Team {
  return openTeamStint(
    {
      ...pick,
      consecutiveLast: 0,
      recentWcc: [],
      morale: clamp(pick.morale + 8, 20, 99),
      prestige: clamp(pick.prestige + rng.int(0, 6), 20, 92),
      budget: Math.max(90, pick.budget + rng.int(10, 28)),
      car: {
        chassis: rng.int(64, 76),
        aero: rng.int(64, 76),
        pu: rng.int(72, 86),
        reliability: rng.int(66, 78),
      },
    },
    year,
  );
}

function eligibleReturns(teams: Team[], year: number, playerTeamId: string) {
  return teams.filter((t) => {
    if (t.active || t.id === playerTeamId) return false;
    const gate = t.returnYear ?? ((t.leaveYear ?? 0) + 1);
    return gate > 0 && year >= gate;
  });
}

function applyHistoricalEvents(w: GameWorld, rng: Rng): GameWorld | null {
  if (!w.historicalTransitions) return null;
  const ev = eventsForYear(w.year);
  if (!ev) return null;
  let teams = w.teams.map((t) => ({ ...t, car: { ...t.car }, academy: [...t.academy], recentWcc: [...(t.recentWcc ?? [])] }));
  let drivers = w.drivers.map((d) => ({ ...d }));
  let calendar = (w.calendar?.length ? w.calendar : CALENDAR).map((r) => ({ ...r }));
  const newsItems = [...w.news];
  const pool = (w.trackPool?.length ? w.trackPool : TRACK_POOL).map((r) => hydrateTrack(r));
  let playerTeamId = w.playerTeamId;

  for (const rb of ev.rebrands ?? []) {
    const from = teams.find((t) => t.id === rb.fromId);
    const to = teams.find((t) => t.id === rb.toId);
    if (!from || !to || !from.active || to.active) continue;
    const handed = handoverTeam(teams, drivers, rb.fromId, rb.toId, w.year, 12);
    if (!handed) continue;
    teams = handed.teams;
    drivers = handed.drivers;
    if (playerTeamId === rb.fromId) playerTeamId = rb.toId;
    newsItems.unshift(news(w.year, (rb.note ?? "").trim() || rebrandNote(from.name, to.name), "neutral", rng, "team"));
  }

  for (const j of ev.join ?? []) {
    const team = teams.find((t) => t.id === j.id);
    if (!team || team.active) continue;
      teams = teams.map((t) =>
        t.id === j.id
          ? openTeamStint({ ...t, consecutiveLast: 0, morale: clamp(t.morale + 6, 20, 99) }, w.year)
          : t,
      );
    newsItems.unshift(news(w.year, (j.note ?? "").trim() || joinNote(team.name), "good", rng, "team"));
  }

  for (const l of ev.leave ?? []) {
    const team = teams.find((t) => t.id === l.id);
    if (!team || !team.active) continue;
    teams = teams.map((t) =>
      t.id === l.id ? closeTeamStint(t, w.year, w.year + rng.int(4, 14)) : t,
    );
    drivers = drivers.map((d) =>
      d.teamId === l.id && (d.status === "f1" || d.status === "reserve")
        ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 }
        : d,
    );
    if (playerTeamId === l.id) playerTeamId = "";
    newsItems.unshift(news(w.year, (l.note ?? "").trim() || leaveNote(team.name), "bad", rng, "team"));
  }

  const rules = worldRules(w);
  let nextCal = calendar.filter((r) => !(ev.calendarRemove ?? []).includes(r.id));
  for (const id of ev.calendarAdd ?? []) {
    if (nextCal.some((r) => r.id === id)) continue;
    const found = pool.find((r) => r.id === id);
    if (found) nextCal.push({ ...found });
  }
  if (nextCal.length < rules.minRaces) {
    const extras = pool.filter((r) => !nextCal.some((c) => c.id === r.id));
    for (const extra of extras) {
      if (nextCal.length >= rules.minRaces) break;
      nextCal.push({ ...extra });
    }
  }
  if (nextCal.length > rules.maxRaces) nextCal = nextCal.slice(0, rules.maxRaces);
  if (nextCal.map((r) => r.id).join(",") !== calendar.map((r) => r.id).join(",")) {
    calendar = sortByDate(nextCal);
    newsItems.unshift(
      news(w.year, `La FIA confirma el calendario ${w.year}: ${calendar.length} grandes premios.`, "neutral", rng, "calendar"),
    );
  }

  return {
    ...w,
    teams,
    drivers,
    calendar,
    playerTeamId,
    managerFree: playerTeamId ? w.managerFree : true,
    news: keepNews(newsItems),
  };
}

function maybeWorldChanges(w: GameWorld, rng: Rng): GameWorld {
  const scheduledOn = w.scheduledChangesEnabled !== false;
  let scriptedHadEvents = false;
  if (scheduledOn) {
    const scripted = applyScheduledChanges(w, w.year);
    scriptedHadEvents = scripted.hadYearEvents || scripted.applied;
    if (scripted.applied) {
      const newsItems = [...w.news];
      for (const n of scripted.notes) {
        const text = (n.text ?? "").trim();
        if (!text) continue;
        newsItems.unshift(news(w.year, text, n.tone, rng, n.kind));
      }
      let next: GameWorld = {
        ...w,
        teams: scripted.teams,
        drivers: scripted.drivers,
        calendar: scripted.calendar,
        playerTeamId: scripted.playerTeamId,
        managerFree: scripted.managerFree,
        news: keepNews(newsItems),
        seed: rng.state(),
      };
      if (w.year >= 2027 && w.year <= 2030) {
        next = {
          ...next,
          teams: next.teams.map((t) => {
            if (t.id === "audi" && t.active) return { ...t, factory: clamp(t.factory + 0.4, 1, 10), car: addCar(t.car, { chassis: 1, aero: 1 }) };
            if (t.id === "cadillac" && t.active) return { ...t, factory: clamp(t.factory + 0.3, 1, 10), car: addCar(t.car, { chassis: 0.8, aero: 0.6 }) };
            return t;
          }),
        };
      }
      if (scriptedHadEvents && !w.allowExtraOnScheduled) return next;
      w = next;
    }
  } else {
    const scripted = applyHistoricalEvents(w, rng);
    if (scripted) {
      let next = scripted;
      if (w.year >= 2027 && w.year <= 2030) {
        next = {
          ...next,
          teams: next.teams.map((t) => {
            if (t.id === "audi" && t.active) return { ...t, factory: clamp(t.factory + 0.4, 1, 10), car: addCar(t.car, { chassis: 1, aero: 1 }) };
            if (t.id === "cadillac" && t.active) return { ...t, factory: clamp(t.factory + 0.3, 1, 10), car: addCar(t.car, { chassis: 0.8, aero: 0.6 }) };
            return t;
          }),
        };
      }
      return { ...next, seed: rng.state() };
    }
  }
  let teams = w.teams.map((t) => ({ ...t, recentWcc: [...(t.recentWcc ?? [])] }));
  let drivers = w.drivers.map((d) => ({ ...d }));
  let calendar = (w.calendar?.length ? w.calendar : CALENDAR).map((r) => ({ ...r }));
  let nextGridShake = w.nextGridShake ?? w.year + rng.int(1, 3);
  let nextCalendarShake = w.nextCalendarShake ?? w.year + rng.int(1, 3);
  let playerTeamId = w.playerTeamId;
  let managerFree = Boolean(w.managerFree);
  let droppedThisYear = Boolean(w.droppedThisYear);
  const newsItems = [...w.news];
  const rules = worldRules(w);
  const pool = (w.trackPool?.length ? w.trackPool : TRACK_POOL).map((r) => hydrateTrack(r));
  const forceExtra = Boolean(w.allowExtraOnScheduled && scriptedHadEvents);

  const tryEntry = (preferReturn: boolean) => {
    const activeNow = teams.filter((t) => t.active);
    if (activeNow.length >= rules.maxTeams) return false;
    const returning = eligibleReturns(teams, w.year, w.playerTeamId);
    const fresh = teams.filter((t) => !t.active && t.id !== w.playerTeamId && !t.leaveYear);
    let newbie: Team | null = null;
    const takeReturn = returning.length && (preferReturn || rng.chance(0.62) || !fresh.length);
    if (takeReturn && returning.length) {
      const pick = rng.pick(returning);
      newbie = reviveTeam(pick, w.year, rng);
      teams = teams.map((t) => (t.id === newbie!.id ? newbie! : t));
      newsItems.unshift(
        news(
          w.year,
          `${branded(w, newbie)} recupera plaza y vuelve a la parrilla en ${w.year}${pick.origin === "historic" ? ": un nombre clásico regresa" : ""}.`,
          "good",
          rng,
        ),
      );
      return true;
    }
    if (fresh.length) {
      const pick = rng.pick(fresh);
      newbie = instantiateTeam(pick, w.year, rng);
      teams = teams.map((t) => (t.id === newbie!.id ? newbie! : t));
      const tag = pick.origin === "historic" ? "Regreso de un nombre clásico" : "Un fabricante nuevo entra";
      newsItems.unshift(news(w.year, `${branded(w, newbie)} recibe plaza para ${w.year}. ${tag} en el mundial.`, "good", rng));
      return true;
    }
    return false;
  };

  if (rules.allowTeamChanges && (w.year >= nextGridShake || forceExtra)) {
    const active = teams.filter((t) => t.active);
    let left = false;
    let replaced = false;
    const heirs = teams.filter((t) => !t.active && t.id !== playerTeamId);
    if (heirs.length && active.length > rules.minTeams && rng.chance(active.length >= rules.maxTeams - 1 ? 0.62 : 0.4)) {
      const ranked = active
        .map((t) => ({ item: t, weight: Math.max(1, struggleScore(t, active.length)) }))
        .sort((a, b) => b.weight - a.weight);
      const victim = pickWeighted(ranked.slice(0, Math.min(4, ranked.length)), rng) ?? ranked[0]?.item;
      const due = heirs.filter((t) => {
        const gate = t.returnYear ?? 0;
        return gate > 0 && w.year >= gate;
      });
      const fresh = heirs.filter((t) => !t.leaveYear);
      const pool = due.length ? due : fresh.length ? fresh : heirs;
      const heir = rng.pick(pool.filter((t) => t.id !== victim?.id));
      if (victim && heir) {
        const handed = handoverTeam(teams, drivers, victim.id, heir.id, w.year, rng.int(6, 14));
        if (handed) {
          teams = handed.teams;
          drivers = handed.drivers;
          const yours = playerTeamId === victim.id;
          if (yours) {
            playerTeamId = heir.id;
            managerFree = false;
            droppedThisYear = false;
          }
          const drivingIt = isDriverMode(w) && yours;
          newsItems.unshift(
            news(
              w.year,
              drivingIt
                ? `${victim.name} pasa a ser ${heir.name}. Seguís en el mismo proyecto: mismo coche, otro nombre.`
                : yours
                  ? `${victim.name} es reemplazada por ${heir.name}. El coche, el presupuesto y los pilotos siguen. Vos también: ahora el muro es ${heir.name}.`
                  : `${heir.name} reemplaza a ${victim.name} y se queda con el coche, el presupuesto y los pilotos.`,
              "neutral",
              rng,
              "team",
            ),
          );
          replaced = true;
        }
      }
    }
    if (!replaced && active.length > rules.minTeams) {
      const ranked = active
        .map((t) => ({ item: t, weight: Math.max(1, struggleScore(t, active.length)) }))
        .sort((a, b) => b.weight - a.weight);
      const bottom = ranked[0]?.item;
      const leaveChance =
        active.length >= rules.maxTeams
          ? 0.88
          : active.length >= rules.maxTeams - 2
            ? 0.68
            : active.length >= rules.minTeams + 3
              ? 0.5
              : active.length > rules.minTeams
                ? 0.34
                : 0.14;
      const extra = bottom && bottom.consecutiveLast >= 2 ? 0.22 : 0;
      if (ranked.length && rng.chance(Math.min(0.94, leaveChance + extra))) {
        const victim = pickWeighted(ranked.slice(0, Math.min(4, ranked.length)), rng) ?? bottom;
        if (victim) {
          teams = teams.map((t) =>
            t.id === victim.id
              ? closeTeamStint(
                  {
                    ...t,
                    consecutiveLast: 0,
                  },
                  w.year,
                  rng.chance(0.28) ? rng.int(8, 40) : rng.int(2, 14),
                )
              : t,
          );
          drivers = drivers.map((d) =>
            d.teamId === victim.id && (d.status === "f1" || d.status === "reserve")
              ? { ...d, status: "free" as const, teamId: null, contractYears: 0, salary: 0 }
              : d,
          );
          newsItems.unshift(
            news(
              w.year,
              `${branded(w, victim)} no inscribe para ${w.year}. Cierre de proyecto tras sumar poco en las últimas temporadas.`,
              "bad",
              rng,
              "team",
            ),
          );
          if (playerTeamId === victim.id) {
            playerTeamId = "";
            droppedThisYear = true;
            if (isDriverMode(w)) {
              newsItems.unshift(
                news(
                  w.year,
                  `${victim.name} cierra el proyecto. Te quedás sin asiento: agente libre.`,
                  "bad",
                  rng,
                  "career",
                ),
              );
            } else {
              managerFree = true;
              newsItems.unshift(
                news(
                  w.year,
                  `Tu escudería ${victim.name} queda fuera de la parrilla. El consejo te deja en la calle: sos agente libre.`,
                  "bad",
                  rng,
                  "career",
                ),
              );
            }
          }
          left = true;
        }
      }
    }

    const activeNow = teams.filter((t) => t.active);
    const wantEntry =
      activeNow.length < rules.minTeams
        ? true
        : activeNow.length < rules.minTeams + 2
          ? rng.chance(0.82)
          : activeNow.length < rules.maxTeams
            ? rng.chance(left ? 0.78 : 0.48)
            : false;

    if (wantEntry) tryEntry(left);
    if (left && teams.filter((t) => t.active).length < rules.maxTeams && rng.chance(0.35)) {
      tryEntry(true);
    }

    nextGridShake = w.year + rng.int(1, 3);
  } else if (rules.allowTeamChanges) {
    const activeNow = teams.filter((t) => t.active);
    const returning = eligibleReturns(teams, w.year, w.playerTeamId);
    if (returning.length && activeNow.length < rules.maxTeams && rng.chance(activeNow.length < rules.minTeams + 3 ? 0.38 : 0.22)) {
      tryEntry(true);
    }
  }

  if (rules.allowCalendarChanges && (w.year >= nextCalendarShake || forceExtra)) {
    const before = calendar.map((r) => r.id).join(",");
    const shaken = shakeCalendar(calendar, rng, pool, rules.minRaces, rules.maxRaces);
    calendar = shaken.calendar;
    if (calendar.map((r) => r.id).join(",") !== before) {
      for (const d of shaken.dropped) {
        newsItems.unshift(
          news(w.year, `El GP de ${d.name} (${d.city}) sale del calendario ${w.year}.`, "neutral", rng),
        );
      }
      for (const a of shaken.added) {
        newsItems.unshift(
          news(w.year, `Entra el GP de ${a.name} en ${a.city}. El mundial pasa a ${calendar.length} citas.`, "good", rng),
        );
      }
      if (!shaken.dropped.length && !shaken.added.length) {
        newsItems.unshift(
          news(w.year, `La FIA confirma ${calendar.length} grandes premios para ${w.year}.`, "neutral", rng),
        );
      }
    }
    nextCalendarShake = w.year + rng.int(1, 4);
  }

  if (w.year === 2028 && rng.chance(0.35)) {
    newsItems.unshift(
      news(w.year, "La FIA anuncia un ajuste aerodinámico para el año que viene. Se comprime el medio de la tabla.", "neutral", rng),
    );
    teams = teams.map((t) => ({
      ...t,
      car: {
        chassis: clamp(70 + (t.car.chassis - 70) * 0.75),
        aero: clamp(70 + (t.car.aero - 70) * 0.75),
        pu: t.car.pu,
        reliability: t.car.reliability,
      },
    }));
  }

  if (w.year >= 2027 && w.year <= 2030) {
    teams = teams.map((t) => {
      if (t.id === "audi" && t.active) return { ...t, factory: clamp(t.factory + 0.4, 1, 10), car: addCar(t.car, { chassis: 1, aero: 1 }) };
      if (t.id === "cadillac" && t.active) return { ...t, factory: clamp(t.factory + 0.3, 1, 10), car: addCar(t.car, { chassis: 0.8, aero: 0.6 }) };
      return t;
    });
  }

  return {
    ...w,
    teams,
    drivers,
    calendar,
    news: keepNews(newsItems),
    nextGridShake,
    nextCalendarShake,
    playerTeamId,
    managerFree,
    droppedThisYear,
  };
}

export function advanceYear(w: GameWorld): GameWorld {
  const rng = new Rng(w.seed);
  let drivers = w.drivers.map((d) => ({ ...d }));
  let teams = w.teams.map((t) => ({ ...t, recentWcc: [...(t.recentWcc ?? [])] }));
  const newsItems = [...w.news];

  const log = w.seasonLog;
  if (log && Array.isArray(log.wcc)) {
    teams = teams.map((t) => {
      const pos = log.wcc.findIndex((r) => r.teamId === t.id);
      const prize = pos >= 0 ? WCC_PRIZE[pos] ?? 30 : 30;
      const pts = log.wcc.find((r) => r.teamId === t.id)?.points ?? 0;
      const salaries = drivers
        .filter((d) => d.teamId === t.id && d.status === "f1")
        .reduce((s, d) => s + d.salary, 0);
      const deals = sponsorIncome(t);
      const commercial = deals > 0 ? deals + t.prestige * 0.15 + 6 : t.prestige * 0.45 + 18;
      const ops = 28 + t.factory * 4;
      const nextBudget = Math.round((t.budget + prize + pts * 0.12 + commercial - salaries - ops) * 10) / 10;
      return {
        ...t,
        budget: Math.max(8, nextBudget),
        prestige: clamp(t.prestige + (pos === 0 ? 4 : pos <= 2 ? 2 : pos >= 9 ? -3 : 0), 20, 99),
      };
    });
  }

  for (const d of drivers) {
    if (d.status === "retired") {
      const rusted = applyRetiredRust(d, w.year, rng);
      d.pace = rusted.pace;
      d.racecraft = rusted.racecraft;
      d.wet = rusted.wet;
      d.consistency = rusted.consistency;
      d.development = rusted.development;
      continue;
    }
    if ((d.status === "f1" || d.status === "reserve") && d.contractYears > 0) d.contractYears -= 1;
    const drifted = applySeasonalSkillDrift(d, w.year, rng);
    d.pace = drifted.pace;
    d.racecraft = drifted.racecraft;
    d.wet = drifted.wet;
    d.consistency = drifted.consistency;
    d.development = drifted.development;
    d.potential = drifted.potential;

    if (d.retiringYear === w.year && d.id !== w.playerDriverId) {
      const raced = d.status === "f1" || d.status === "reserve";
      if (d.teamId) d.lastTeamId = d.teamId;
      d.retiredYear = w.year;
      d.status = "retired";
      d.teamId = null;
      d.contractYears = 0;
      d.salary = 0;
      d.retireTalked = undefined;
      newsItems.unshift(
        news(
          w.year,
          raced
            ? `${d.name} cuelga el casco. Se cierra su última temporada en la Fórmula 1.`
            : `${d.name} no encuentra asiento y confirma su retirada de la Fórmula 1.`,
          "bad",
          rng,
          "career",
        ),
      );
    }
  }

  let nextSeq = w.nextDriverSeq;
  const spawn = rng.int(4, 7);
  for (let i = 0; i < spawn; i++) {
    const j = generateJunior({ ...w, drivers, nextDriverSeq: nextSeq }, rng);
    nextSeq += 1;
    drivers.push(j);
    if (j.potential >= 95) {
      newsItems.unshift(
        news(w.year, `La cantera señala a ${j.name}: potencial ${j.potential}, ya se habla de él en el paddock.`, "good", rng),
      );
    }
  }
  let f2Count = drivers.filter((d) => d.status === "f2").length;
  while (f2Count < 14) {
    const j = generateJunior({ ...w, drivers, nextDriverSeq: nextSeq }, rng);
    nextSeq += 1;
    drivers.push(j);
    f2Count += 1;
  }
  if (f2Count > 20) {
    const extras = drivers
      .filter((d) => d.status === "f2")
      .sort((a, b) => overall(a) - overall(b) || age(b, w.year) - age(a, w.year));
    const cut = extras.slice(0, f2Count - 18);
    const cutIds = new Set(cut.map((d) => d.id));
    drivers = drivers.map((d) =>
      cutIds.has(d.id) ? { ...d, status: "free" as const, teamId: null } : d,
    );
  }

  for (const d of drivers) {
    if (d.status !== "f2") continue;
    if (age(d, w.year) >= 26 && overall(d) < 82) {
      d.status = "free";
      d.teamId = null;
    }
  }

  teams = teams.map((t) => {
    if (!t.active) return t;
    const pts = 5 + t.factory + (t.budget > 140 ? 2 : 0);
    const keys: (keyof CarStats)[] = ["chassis", "aero", "pu", "reliability"];
    let car = { ...t.car };
    car = addCar(car, {
      chassis: rng.float(-1.2, 0.2),
      aero: rng.float(-1.2, 0.2),
      pu: rng.float(-0.6, 0.4),
      reliability: rng.float(-0.8, 0.4),
    });
    if (t.id !== managedTeamId(w)) {
      for (let i = 0; i < pts; i++) {
        const worst = keys.slice().sort((a, b) => car[a] - car[b])[0]!;
        const key = rng.chance(0.65) ? worst : rng.pick(keys);
        car = bumpCar(car, key, rng.float(0.7, 1.3));
      }
    } else {
      const developed = Boolean(w.devSpent);
      const band = factoryDecay(difficultyOf(w), developed);
      const drop = rng.float(band.min, band.max);
      car = addCar(car, {
        chassis: -drop * rng.float(0.85, 1.15),
        aero: -drop * rng.float(0.9, 1.2),
        pu: -drop * rng.float(0.45, 0.8),
        reliability: -drop * rng.float(0.55, 0.95),
      });
      if (!developed) {
        newsItems.unshift(
          news(
            w.year,
            `El ${t.shortName} llega al invierno sin programa de fábrica. El coche pierde ritmo: el reglamento no espera.`,
            "bad",
            rng,
          ),
        );
      }
    }
    return { ...t, car };
  });

  const champId = log?.wdc[0]?.driverId;
  let next: GameWorld = {
    ...w,
    year: w.year + 1,
    teams,
    drivers,
    news: keepNews(newsItems),
    seasonLog: null,
    pendingDecision: null,
    lastDecisionResult: null,
    decisionTaken: false,
    decisionIdsThisYear: [],
    quietYear: false,
    pendingJobOffers: [],
    pendingRenewals: [],
    pendingRetireTalks: [],
    pendingBids: [],
    lastChampionId: champId ?? w.lastChampionId,
    devSpent: false,
    driverDevSpent: false,
    nextDriverSeq: nextSeq,
    exitRequested: false,
    phase: "hub",
    hubTab: "oficina",
  };
  next.drivers = assignChampionNumber(next.drivers, next.lastChampionId);
  next.drivers = next.drivers.map((d) =>
    d.status === "retired" ? d : { ...d, salaryDemand: refreshSalaryDemand(next, d) },
  );
  next = maybeWorldChanges(next, rng);
  const skipSponsors = isSpectator(next) || isDriverMode(next) || isManagerFree(next);
  const commercial = tickSponsors(next, rng, skipSponsors ? null : managedTeamId(next));
  next.teams = commercial.teams;
  next.pendingSponsorOffers = skipSponsors ? [] : commercial.offers;
  for (const n of commercial.notes) {
    next.news.unshift(news(next.year, n.text, n.tone, rng, "sponsor"));
  }
  next.news = keepNews(next.news);
  next = applyAnnounceAndConvince(next, rng);
  const ai = aiRenewContracts(next, rng);
  next.drivers = ai.drivers;
  for (const n of ai.notes) {
    next.news.unshift(news(next.year, n.text, n.tone, rng, "contract"));
  }
  next.news = keepNews(next.news);
  const back = rollSpontaneousComebacks(next, rng);
  next.drivers = back.drivers;
  for (const n of back.notes) {
    next.news.unshift(news(next.year, n.text, n.tone, rng, "career"));
  }
  next.news = keepNews(next.news);
  next = maybeAiTransfers(next, rng);
  next = fillAiSeats(next, rng);

  if (w.firedThisYear && isManaging(w) && !isDriverMode(w) && !isSpectator(w)) {
    const teamName = playerTeam(w)?.name ?? "tu escudería";
    next.playerTeamId = "";
    next.managerFree = true;
    next.pendingRenewals = [];
    next.pendingRetireTalks = [];
    next.pendingBids = [];
    next.pendingDecision = null;
    next.decisionTaken = true;
    next.quietYear = true;
    next.devSpent = true;
    next.driverDevSpent = true;
    next.objective = null;
    next.missedObjectives = 0;
    next.news.unshift(
      news(
        next.year,
        `Arrancas ${next.year} sin muro: ${teamName} te echó al cierre. El paddock te mira; si alguien se interesa, te llamarán.`,
        "bad",
        rng,
        "career",
      ),
    );
    next.pendingJobOffers = maybeJobOffers({ ...next, firedThisYear: true }, rng);
    next.firedThisYear = false;
    next.seed = rng.state();
    return queueOffseason(next, rng);
  }

  if (isSpectator(next)) {
    next.pendingRenewals = [];
    next.pendingRetireTalks = [];
    next.pendingBids = [];
    next.pendingJobOffers = [];
    next.pendingDecision = null;
    next.decisionTaken = true;
    next.quietYear = true;
    next.news = keepNews(next.news);
    next.seed = rng.state();
    return queueOffseason(next, rng);
  }

  if (isManagerFree(next)) {
    next.pendingRenewals = [];
    next.pendingRetireTalks = [];
    next.pendingBids = [];
    next.pendingDecision = null;
    next.decisionTaken = true;
    next.quietYear = true;
    next.devSpent = true;
    next.driverDevSpent = true;
    next.objective = null;
    next.missedObjectives = 0;
    next.pendingJobOffers = maybeJobOffers(next, rng);
    next.news = keepNews(next.news);
    next.seed = rng.state();
    return queueOffseason(next, rng);
  }

  if (isDriverMode(next)) {
    next.pendingRenewals = [];
    next.pendingRetireTalks = [];
    next.pendingBids = [];
    next.pendingJobOffers = [];
    const me = playerDriver(next);
    next.playerTeamId = me?.teamId ?? "";
    const quietYear = rng.chance(0.2);
    next.quietYear = quietYear;
    next.decisionIdsThisYear = [];
    if (quietYear) {
      next.decisionTaken = true;
      next.pendingDecision = null;
      next.news.unshift(
        news(
          next.year,
          "Invierno tranquilo: no hay decisiones personales este año. La temporada puede salir cuando estés listo.",
          "neutral",
          rng,
          "decision",
        ),
      );
    } else {
      next.pendingDecision = makeDecision(next, rng, []);
      next.decisionTaken = false;
    }
    next = prepareDriverOffseason(next, rng);
    next.news = keepNews(next.news);
    next.seed = rng.state();
    return queueOffseason(next, rng);
  }

  next.pendingRenewals = collectPlayerRenewals(next);
  next.pendingRetireTalks = collectPlayerRetireTalks(next);
  const prevObjective = next.objective;
  next.objective = makeSeasonObjective(next);
  if (next.objective?.note && next.objective.note !== prevObjective?.note) {
    const tone = next.objective.shift === "eased" ? "good" : next.objective.shift === "raised" ? "neutral" : "neutral";
    next.news.unshift(news(next.year, next.objective.note, tone, rng, "career"));
  }
  const quietYear = rng.chance(0.22);
  next.quietYear = quietYear;
  if (quietYear) {
    next.decisionTaken = true;
    next.pendingDecision = null;
    next.news.unshift(
      news(
        next.year,
        "Invierno tranquilo: no hay decisiones de paddock este año. La temporada puede salir cuando el muro esté listo.",
        "neutral",
        rng,
        "decision",
      ),
    );
  }
  next.pendingBids = generateIncomingBids(next, rng);

  const ours = teamDrivers(next.drivers, next.playerTeamId);
  if (ours.length < 2) {
    next.news.unshift(
      news(
        next.year,
        ours.length === 0
          ? `Los dos asientos están vacíos. Ficha antes de ${next.calendar[0]?.city ?? "la primera cita"}.`
          : "Tienes un asiento libre. El mercado espera.",
        "bad",
        rng,
      ),
    );
  }

  const rng2 = new Rng(rng.state());
  const offers = maybeJobOffers(next, rng2);
  if (offers.length) {
    next.pendingJobOffers = offers;
    next.decisionTaken = quietYear;
    next.phase = "job";
    next.playPhase = "job";
    next.seed = rng2.state();
    return next;
  }

  if (!quietYear) {
    next.pendingDecision = makeDecision(next, rng2, next.decisionIdsThisYear ?? []);
    next.decisionTaken = false;
  }
  next.news = keepNews(next.news);
  return queueOffseason(next, rng2);
}

export function retireCareer(w: GameWorld, reason = "Decides colgar los auriculares."): GameWorld {
  return { ...w, retired: true, retireReason: reason, phase: "retired", playPhase: "retired" };
}

/** Cambia el muro del Team Principal. "" = libre. No retira ni despide. */
export function applyManagerSeat(w: GameWorld, seatId: string, how: "resign" | "editor" = "editor"): GameWorld {
  if (isDriverMode(w) || isSpectator(w)) return w;
  const rng = new Rng(w.seed);
  const wantFree = !seatId;
  if (wantFree) {
    if (!isManaging(w)) return w;
    const from = w.teams.find((t) => t.id === w.playerTeamId);
    const text =
      how === "resign"
        ? from
          ? `Renunciás al cargo en ${from.name}. Seguís en el paddock como Team Principal libre: no es un retiro y nadie te echó.`
          : "Renunciás al cargo y seguís como Team Principal libre."
        : from
          ? `Dejás el muro de ${from.name} y seguís como Team Principal libre.`
          : "Seguís como Team Principal libre.";
    return {
      ...w,
      playerTeamId: "",
      managerFree: true,
      pendingRenewals: [],
      pendingRetireTalks: [],
      pendingBids: [],
      pendingJobOffers: [],
      pendingSponsorOffers: [],
      pendingDecision: null,
      decisionTaken: true,
      quietYear: true,
      objective: null,
      missedObjectives: 0,
      devSpent: true,
      driverDevSpent: true,
      hubTab: "oficina",
      news: keepNews([news(w.year, text, "neutral", rng, "career"), ...w.news]),
      seed: rng.state(),
    };
  }
  const team = w.teams.find((t) => t.id === seatId && t.active);
  if (!team) return w;
  if (w.playerTeamId === team.id && isManaging(w)) return w;
  const from = w.playerTeamId ? w.teams.find((t) => t.id === w.playerTeamId) : undefined;
  const wasManaging = isManaging(w);
  let next: GameWorld = {
    ...w,
    playerTeamId: team.id,
    managerFree: false,
    spectator: false,
    pendingJobOffers: [],
    pendingSponsorOffers: [],
    pendingBids: [],
    missedObjectives: 0,
    firedThisYear: false,
    droppedThisYear: false,
    devSpent: wasManaging ? w.devSpent : false,
    driverDevSpent: wasManaging ? w.driverDevSpent : false,
    decisionTaken: true,
    pendingDecision: null,
    quietYear: true,
    lastJobChangeYear: w.year,
    hubTab: "oficina",
    news: keepNews([
      news(
        w.year,
        from ? `Dejás ${from.name} y pasás al muro de ${team.name}.` : `Tomás el muro de ${team.name}.`,
        "neutral",
        rng,
        "career",
      ),
      ...w.news,
    ]),
    seed: rng.state(),
  };
  next.objective = makeSeasonObjective(next);
  next.pendingRenewals = collectPlayerRenewals(next);
  next.pendingRetireTalks = collectPlayerRetireTalks(next);
  return next;
}

export function resignManager(w: GameWorld): GameWorld {
  return applyManagerSeat(w, "", "resign");
}

export function rollTeamStayAsk(w: GameWorld): { world: GameWorld; ask: boolean; pitch: string } {
  const rng = new Rng(w.seed);
  const me = playerDriver(w);
  if (!me || me.status === "free" || me.status === "retired" || !me.teamId) {
    return { world: { ...w, seed: rng.state() }, ask: false, pitch: "" };
  }
  const team = w.teams.find((t) => t.id === me.teamId && t.active);
  if (!team) return { world: { ...w, seed: rng.state() }, ask: false, pitch: "" };

  const ov = overall(me);
  const a = age(me, w.year);
  const form = recentDriverForm(w, me.id);
  let p = 0.22;
  if (me.contractYears >= 1) p += 0.2;
  if (me.contractYears >= 2) p += 0.08;
  if (ov >= 86) p += 0.14;
  if (ov >= 92) p += 0.12;
  if (form.lastWdcPos && form.lastWdcPos <= 6) p += 0.16;
  if (form.lastWdcPos && form.lastWdcPos <= 3) p += 0.1;
  if (form.lastWins >= 2) p += 0.08;
  if (me.status === "reserve") p -= 0.1;
  if (a >= 38) p -= 0.12;
  if (a >= 42) p -= 0.18;
  if (form.lastWdcPos && form.lastWdcPos >= 16) p -= 0.12;
  p = clamp(p, 0.06, 0.78);
  if (!rng.chance(p)) return { world: { ...w, seed: rng.state() }, ask: false, pitch: "" };

  const seat = me.status === "reserve" ? "el programa de reserva" : "el asiento";
  const pitch =
    form.lastWdcPos && form.lastWdcPos <= 3
      ? `${team.name} no quiere que te vayas ahora. El muro te pide que sigas en ${seat}: el campeonato todavía te necesita.`
      : ov >= 90
        ? `${team.name} te pide que no cuelgues el casco. Dicen que ${seat} es tuyo si te quedas.`
        : me.contractYears >= 1
          ? `${team.name} recuerda que aún hay contrato. Te piden que te quedes y cumplas ${seat}.`
          : `${team.name} te pide que te quedes. El proyecto, dicen, te necesita un año más.`;
  return { world: { ...w, seed: rng.state() }, ask: true, pitch };
}

export function playerStaysOn(w: GameWorld): GameWorld {
  const rng = new Rng(w.seed);
  const me = playerDriver(w);
  if (!me) return w;
  const team = me.teamId ? w.teams.find((t) => t.id === me.teamId) : undefined;
  const drivers = w.drivers.map((d) =>
    d.id !== me.id
      ? d
      : {
          ...d,
          retiringYear: undefined,
          retireTalked: true,
          contractYears: Math.max(d.contractYears, 1),
          morale: clamp(d.morale + 10, 20, 99),
        },
  );
  const text = team
    ? `${team.shortName} te convence: ${me.name} sigue en el coche.`
    : `${me.name} decide seguir un año más.`;
  return {
    ...w,
    drivers,
    news: keepNews([news(w.year, text, "good", rng, "career"), ...w.news]),
    seed: rng.state(),
  };
}

export function emergencyFill(w: GameWorld): GameWorld {
  if (isSpectator(w) || isDriverMode(w) || !w.playerTeamId) return w;
  const seats = teamDrivers(w.drivers, w.playerTeamId);
  if (seats.length >= 2) return w;
  const rng = new Rng(w.seed);
  let drivers = w.drivers.map((d) => ({ ...d }));
  const newsItems = [...w.news];
  const reserves = teamReserves(drivers, w.playerTeamId);
  for (const reserve of reserves) {
    if (drivers.filter((d) => d.teamId === w.playerTeamId && d.status === "f1").length >= 2) break;
    drivers = drivers.map((d) =>
      d.id === reserve.id
        ? { ...d, status: "f1" as const, contractYears: Math.max(1, d.contractYears) }
        : d,
    );
    newsItems.unshift(
      news(w.year, `La reserva ${reserve.name} ocupa el asiento libre esta temporada.`, "neutral", rng),
    );
  }
  while (drivers.filter((d) => d.teamId === w.playerTeamId && d.status === "f1").length < 2) {
    const pool = drivers
      .filter((d) => d.status === "f2" || d.status === "free" || (d.status === "reserve" && d.teamId !== w.playerTeamId))
      .sort((a, b) => overall(b) - overall(a));
    const pick = pool[0];
    if (!pick) break;
    drivers = drivers.map((d) =>
      d.id === pick.id
        ? {
            ...d,
            status: "f1" as const,
            teamId: w.playerTeamId,
            contractYears: 1,
            salary: Math.max(0.8, pick.salaryDemand),
          }
        : d,
    );
    newsItems.unshift(
      news(w.year, `Asiento de emergencia: ${pick.name} corre esta temporada con un año de contrato.`, "neutral", rng),
    );
  }
  return { ...w, drivers, news: keepNews(newsItems), seed: rng.state() };
}

function maybeJobOffers(w: GameWorld, rng: Rng): JobOffer[] {
  if (isSpectator(w) || isDriverMode(w)) return [];
  const start = w.startYear ?? START_YEAR;
  if (isManagerFree(w)) {
    if (w.year <= start && !w.exDriver && !w.firedThisYear) return [];
    return rollFreeManagerOffers(w, rng, Boolean(w.firedThisYear) || Boolean(w.exDriver));
  }
  if (!w.playerTeamId) return [];
  if (w.year <= start) return [];
  if (w.lastJobChangeYear && w.year - w.lastJobChangeYear < 2) return [];
  const last = w.history[w.history.length - 1];
  const pos = last?.wccPos ?? 10;
  const player = playerTeam(w);
  let p = 0.2;
  if (pos <= 3 && player.prestige < 88) p += 0.18;
  if (pos === 1) p += 0.1;
  if (pos <= 2 && player.challenge >= 4) p += 0.12;
  if (pos >= 8 && player.prestige >= 85) p += 0.08;
  if (!rng.chance(p)) return [];

  const others = w.teams.filter((t) => t.active && t.id !== w.playerTeamId);
  if (!others.length) return [];

  const scored = others.map((t) => {
    let weight = 8;
    if (pos <= 3) {
      if (t.prestige >= player.prestige) weight += 18;
      if (t.prestige >= 86) weight += 10;
    } else if (pos <= 6) {
      weight += Math.max(0, 12 - Math.abs(t.prestige - player.prestige) / 4);
    } else {
      if (t.prestige < player.prestige) weight += 10;
      if (t.challenge >= 4) weight += 6;
    }
    if (t.origin === "newcomer") weight += 6;
    if ((t.recentWcc[t.recentWcc.length - 1] ?? 50) < 40) weight += 5;
    if (PROTECTED_TEAMS.has(t.id) && pos <= 4) weight += 8;
    return { item: t, weight };
  });

  const count = rng.chance(0.35) ? rng.int(2, 3) : 1;
  const picked: Team[] = [];
  const pool = [...scored];
  for (let i = 0; i < count && pool.length; i++) {
    const choice = pickWeighted(pool, rng);
    if (!choice) break;
    picked.push(choice);
    const idx = pool.findIndex((x) => x.item.id === choice.id);
    if (idx >= 0) pool.splice(idx, 1);
  }

  return picked.map((t) => {
    const pressure: JobOffer["pressure"] = t.prestige >= 88 ? "alta" : t.prestige >= 72 ? "media" : "baja";
    const signingBonus = Math.round((8 + t.prestige * 0.12 + rng.float(0, 8)) * 10) / 10;
    const pitch =
      t.origin === "newcomer"
        ? `${t.name} busca un mánager con kilometraje de mundial para asentar el proyecto.`
        : t.prestige >= 88
          ? `${t.name} ofrece el muro. Presupuesto de obra y presión de título.`
          : pos <= 3
            ? `${t.name} ha visto lo que has hecho y quiere ese salto en su propio box.`
            : `${t.name} quiere un jefe de equipo que convierta el proyecto en algo más.`;
    return { teamId: t.id, signingBonus, pitch, pressure };
  });
}

export function resolveJobOffer(w: GameWorld, teamId: string | null): GameWorld {
  const rng = new Rng(w.seed);
  const offers = w.pendingJobOffers ?? [];
  if (!offers.length) {
    return queueOffseason({ ...w, pendingJobOffers: [] }, rng);
  }

  if (!teamId) {
    const staying = isManagerFree(w)
      ? `Sigues sin muro. El paddock queda informado.`
      : `Sigues en ${playerTeam(w).name}. Las otras puertas se cierran.`;
    const newsItems = [news(w.year, staying, "neutral", rng), ...w.news];
    return queueOffseason(
      { ...w, news: keepNews(newsItems), pendingJobOffers: [], seed: rng.state() },
      rng,
    );
  }

  const offer = offers.find((o) => o.teamId === teamId);
  const target = w.teams.find((t) => t.id === teamId && t.active);
  if (!offer || !target) {
    return queueOffseason({ ...w, pendingJobOffers: [] }, rng);
  }

  const from = w.playerTeamId ? playerTeam(w) : null;
  const comingFromFree = isManagerFree(w) || !w.playerTeamId;
  const teams = w.teams.map((t) =>
    t.id === target.id
      ? { ...t, budget: Math.round((t.budget + offer.signingBonus) * 10) / 10, morale: clamp(t.morale + 6, 20, 99) }
      : from && t.id === from.id
        ? { ...t, morale: clamp(t.morale - 4, 20, 99) }
        : t,
  );
  const newsItems = [
    news(
      w.year,
      from
        ? `Dejas ${from.name} y tomas el muro de ${target.name}. Prima de fichaje: ${offer.signingBonus.toFixed(1)} M€.`
        : `Tomas el muro de ${target.name}. Prima de fichaje: ${offer.signingBonus.toFixed(1)} M€.`,
      "good",
      rng,
    ),
    ...w.news,
  ];
  const next: GameWorld = {
    ...w,
    playerTeamId: target.id,
    managerFree: false,
    spectator: false,
    teams,
    news: keepNews(newsItems),
    pendingJobOffers: [],
    lastJobChangeYear: w.year,
    decisionIdsThisYear: [],
    hubTab: "oficina",
    devSpent: false,
    driverDevSpent: false,
    missedObjectives: 0,
    firedThisYear: false,
    droppedThisYear: false,
  };
  next.objective = makeSeasonObjective(next);
  next.pendingRenewals = collectPlayerRenewals(next);
  next.pendingRetireTalks = collectPlayerRetireTalks(next);
  next.pendingBids = generateIncomingBids(next, rng);
  if (comingFromFree) {
    next.quietYear = false;
    next.decisionTaken = false;
    next.pendingDecision = makeDecision(next, rng, []);
  } else if (!next.quietYear && !next.decisionTaken) {
    next.pendingDecision = makeDecision(next, rng, []);
    next.decisionTaken = false;
  }
  return queueOffseason(next, rng);
}

export function isPlayPhase(phase: GamePhase): boolean {
  return (
    phase !== "boot" &&
    phase !== "title" &&
    phase !== "select" &&
    phase !== "select-driver" &&
    phase !== "create-team" &&
    phase !== "db-editor" &&
    phase !== "live-editor" &&
    phase !== "achievements" &&
    phase !== "settings"
  );
}

export function isValidDecision(d: GameWorld["pendingDecision"]): d is Decision {
  return Boolean(
    d &&
      typeof d.id === "string" &&
      typeof d.title === "string" &&
      Array.isArray(d.options) &&
      d.options.length > 0 &&
      d.options.every((o) => o && typeof o.id === "string" && typeof o.label === "string"),
  );
}

function ensureManagerBirth(w: GameWorld): number | undefined {
  if (typeof w.managerBirthYear === "number" && w.managerBirthYear > 1920 && w.managerBirthYear < w.year - 17) {
    return w.managerBirthYear;
  }
  const prior = w.drivers.find((d) => d.id === (w.exDriverId || "player"));
  if (prior && (w.exDriver || w.driverMode)) return prior.birthYear;
  if (w.driverMode || isSpectator(w)) return w.managerBirthYear;
  const rng = new Rng((w.seed ^ 0x5a11) >>> 0);
  return w.year - rng.int(30, 50);
}

export function healCareer(w: GameWorld): GameWorld {
  if (w.retired) return { ...w, phase: "retired", playPhase: "retired" };

  const spectator = isSpectator(w);
  const driver = isDriverMode(w);
  const freeMgr = isManagerFree(w);
  const skipManagerDesk = spectator || driver || freeMgr;
  const skipDecisions = spectator || freeMgr;
  const next: GameWorld = {
    ...w,
    spectator,
    driverMode: driver,
    managerFree: freeMgr,
    pendingJobOffers: spectator || driver ? [] : (w.pendingJobOffers ?? []),
    decisionIdsThisYear: w.decisionIdsThisYear ?? [],
    pendingRenewals: skipManagerDesk ? [] : (w.pendingRenewals ?? []),
    pendingRetireTalks: skipManagerDesk ? [] : (w.pendingRetireTalks ?? collectPlayerRetireTalks(w)),
    pendingBids: skipManagerDesk ? [] : (w.pendingBids ?? []),
    pendingSponsorOffers: skipManagerDesk ? [] : (w.pendingSponsorOffers ?? []),
    sponsors: cloneSponsors(w.sponsors),
    scheduledChanges: Array.isArray(w.scheduledChanges)
      ? cloneScheduled(w.scheduledChanges)
      : defaultScheduledChanges(w.stockId),
    scheduledChangesEnabled: w.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(w.allowExtraOnScheduled),
    lastDecisionResult: skipDecisions ? null : (w.lastDecisionResult ?? null),
    quietYear: skipDecisions ? true : Boolean(w.quietYear),
    driverDevSpent: Boolean(w.driverDevSpent),
    archive: w.archive ?? [],
    news: w.news ?? [],
    history: w.history ?? [],
    lastChampionId: w.lastChampionId ?? lastChampionId(w),
    decisionTaken: skipDecisions ? true : w.decisionTaken,
    pendingDecision: skipDecisions ? null : w.pendingDecision,
    pendingDriverOffers: driver ? (w.pendingDriverOffers ?? []) : [],
    driverDeal: driver ? (w.driverDeal ?? null) : null,
    exDriver: Boolean(w.exDriver),
    exDriverId: w.exDriverId || (w.exDriver ? w.drivers.find((d) => d.id === "player")?.id : undefined),
    managerBirthYear: ensureManagerBirth(w),
    rules: worldRules(w),
    trackPool: w.trackPool?.length ? w.trackPool : TRACK_POOL.map((r) => hydrateTrack(r)),
    customTeam: Boolean(w.customTeam),
    usedEditedDb: Boolean(w.usedEditedDb),
    freshAchievements: w.freshAchievements ?? [],
    exitRequested: Boolean(w.exitRequested),
  };
  const seeded = seedWorldStrategies(next, new Rng((next.seed ^ 0x51a7) >>> 0));
  next.teams = applyDefaultDeals(mergeMissingTeams(seeded.teams), next.sponsors);
  next.drivers = seeded.drivers;
  const seasonDone = seasonFinished(next);

  if (!seasonDone && calendarNeedsDates(next.calendar ?? [])) {
    const rng = new Rng((next.seed ^ 0xc0ffee) >>> 0);
    next.calendar = scheduleCalendar(next.calendar ?? [], rng, false);
  }

  if (seasonDone) {
    if (!isValidDecision(next.pendingDecision)) next.pendingDecision = null;
    return next;
  }

  if (next.pendingJobOffers.length) {
    if (!isValidDecision(next.pendingDecision)) next.pendingDecision = null;
    return next;
  }

  if ((next.pendingRenewals ?? []).length) {
    if (!isValidDecision(next.pendingDecision) && next.decisionTaken) next.pendingDecision = null;
    return next;
  }

  if ((next.pendingBids ?? []).length) {
    return next;
  }

  if ((next.pendingSponsorOffers ?? []).length) {
    return next;
  }

  if (next.lastDecisionResult) return next;

  if (next.quietYear) {
    next.decisionTaken = true;
    if (!isValidDecision(next.pendingDecision)) next.pendingDecision = null;
    return next;
  }

  if (next.decisionTaken) {
    if (!isValidDecision(next.pendingDecision)) next.pendingDecision = null;
    return next;
  }

  if (isValidDecision(next.pendingDecision)) return next;

  if (!isDriverMode(next) && (!next.playerTeamId || !next.teams.some((t) => t.id === next.playerTeamId))) {
    next.decisionTaken = true;
    next.pendingDecision = null;
    return next;
  }

  try {
    const rng = new Rng(next.seed);
    next.pendingDecision = makeDecision(next, rng, next.decisionIdsThisYear);
    next.decisionTaken = false;
    next.seed = rng.state();
  } catch {
    next.decisionTaken = true;
    next.pendingDecision = null;
  }
  return next;
}

export function startSeason(w: GameWorld): GameWorld {
  if (seasonFinished(w)) return { ...w, phase: "review", playPhase: "review" };

  let next = healCareer({ ...w, autoLaunchAfterDecision: true });

  const go = (phase: GamePhase): GameWorld => ({
    ...next,
    autoLaunchAfterDecision: true,
    phase,
    playPhase: phase,
  });

  const deskPhase = (block: ReturnType<typeof launchBlock>): GamePhase | null => {
    if (block === "job") return "job";
    if (block === "renewal") return "renewal";
    if (block === "bid") return "bid";
    if (block === "sponsor") return "sponsor";
    if (block === "offer") return "driver-offer";
    return null;
  };

  let block = launchBlock(next);
  const desk = deskPhase(block);
  if (desk) return go(desk);

  if (next.lastDecisionResult) return go("decision");

  if (block === "decision") {
    if (isValidDecision(next.pendingDecision)) return go("decision");
    next = { ...next, decisionTaken: true, pendingDecision: null, autoLaunchAfterDecision: true };
    block = launchBlock(next);
    const after = deskPhase(block);
    if (after) return go(after);
  }

  next = emergencyFill(next);
  const simulated = simulateSeason({ ...next, autoLaunchAfterDecision: false });
  const phase: GamePhase = simulated.seasonLog ? "sim" : "hub";
  return { ...simulated, phase, playPhase: phase };
}

/** Spectator only. Finishes `count` seasons and leaves the career on the last review. */
export function simulateSeasons(w: GameWorld, count: number): GameWorld {
  if (!isSpectator(w) || w.retired) return w;
  const n = Math.max(1, Math.min(30, Math.round(Number(count) || 1)));
  const pace = w.seasonPace;
  let next = healCareer(w);
  for (let i = 0; i < n; i++) {
    if (seasonFinished(next)) next = advanceYear(next);
    next = {
      ...next,
      pendingDecision: null,
      lastDecisionResult: null,
      decisionTaken: true,
      quietYear: true,
      pendingJobOffers: [],
      pendingRenewals: [],
      pendingRetireTalks: [],
      pendingBids: [],
      pendingSponsorOffers: [],
      pendingDriverOffers: [],
      driverDeal: null,
    };
    let guard = 0;
    while (!seasonFinished(next) && guard < 4) {
      next = simulateSeason({ ...next, seasonPace: "season", autoLaunchAfterDecision: false });
      guard += 1;
    }
    next = { ...next, seasonPace: pace };
    if (!seasonFinished(next)) break;
  }
  if (!next.seasonLog || next.seasonLog.year !== next.year) {
    return { ...w, phase: "hub", playPhase: "hub" };
  }
  return { ...next, phase: "review", playPhase: "review", seasonPace: pace };
}

export function pickResumePhase(w: GameWorld): GamePhase {
  if (w.retired) return "retired";
  const seasonDone = seasonFinished(w);
  if (isDriverMode(w)) {
    if ((w.pendingDriverOffers ?? []).length || w.driverDeal) return "driver-offer";
    if (w.lastDecisionResult) return "decision";
    if (!w.decisionTaken && isValidDecision(w.pendingDecision) && !seasonDone) return "decision";
    if (seasonDone) return "review";
    const p = w.playPhase && isPlayPhase(w.playPhase) ? w.playPhase : w.phase;
    if (p === "market" || p === "training" || p === "hub" || p === "review" || p === "decision" || p === "sponsor-market") return p;
    return "hub";
  }
  if (isSpectator(w) || isManagerFree(w)) {
    if ((w.pendingJobOffers?.length ?? 0) > 0 && isManagerFree(w)) return "job";
    if (seasonDone) return "review";
    const p = w.playPhase && isPlayPhase(w.playPhase) ? w.playPhase : w.phase;
    if (p === "market" || p === "sponsor-market" || p === "hub" || p === "review" || p === "job") return p;
    return "hub";
  }
  if (w.pendingJobOffers?.length) return "job";
  if ((w.pendingRenewals ?? []).length) return "renewal";
  if ((w.pendingRetireTalks ?? []).length) return "retire-talk";
  if ((w.pendingBids ?? []).length) return "bid";
  if ((w.pendingSponsorOffers ?? []).length) return "sponsor";
  if (w.lastDecisionResult) return "decision";
  if (!w.decisionTaken && isValidDecision(w.pendingDecision) && !seasonDone) return "decision";
  if (seasonDone) return "review";
  const p = w.playPhase && isPlayPhase(w.playPhase) ? w.playPhase : w.phase;
  if (p === "market" || p === "sponsor-market" || p === "factory" || p === "training" || p === "hub" || p === "review") return p;
  return "hub";
}

export function applyDraftToWorld(w: GameWorld, draft: GameDatabase): GameWorld {
  const rng = new Rng(w.seed);
  const rules = worldRules({ rules: draft.rules });
  const activeIds = new Set(draft.initialTeamIds);
  let teams = applyDefaultDeals(
    draft.teams.map((t) => ({
      ...t,
      active: activeIds.has(t.id),
      car: { ...t.car },
      academy: [...(t.academy ?? [])],
      recentWcc: [...(t.recentWcc ?? [])],
      sponsors: t.sponsors?.map((d) => ({ ...d })),
    })),
    draft.sponsors,
  );
  if (w.playerTeamId && isManaging(w) && !teams.some((t) => t.id === w.playerTeamId && t.active)) {
    const kept = w.teams.find((t) => t.id === w.playerTeamId);
    if (kept) {
      teams = teams.some((t) => t.id === kept.id)
        ? teams.map((t) => (t.id === kept.id ? { ...t, active: true } : t))
        : [...teams, { ...kept, active: true }];
    }
  }
  let drivers = draft.drivers.map((d) => ({ ...d }));
  if (w.playerDriverId && isDriverMode(w) && !drivers.some((d) => d.id === w.playerDriverId)) {
    const me = w.drivers.find((d) => d.id === w.playerDriverId);
    if (me) drivers = [...drivers, { ...me }];
  }
  const trackPool = (draft.tracks.length ? draft.tracks : TRACK_POOL).map((r) => hydrateTrack(r));
  const calIds = draft.initialTrackIds.filter((id) => trackPool.some((t) => t.id === id));
  const opening = (calIds.length ? calIds : trackPool.filter((t) => t.core).map((t) => t.id))
    .map((id) => trackPool.find((t) => t.id === id))
    .filter((t): t is RaceWeekend => Boolean(t));
  const calendar = scheduleCalendar(opening.length ? opening : CALENDAR.map((r) => ({ ...r })), rng, false);
  let next: GameWorld = {
    ...w,
    teams,
    drivers,
    calendar,
    trackPool,
    rules,
    usedEditedDb: Boolean(w.usedEditedDb),
    dbName: draft.packName ?? w.dbName,
    dbVersion: draft.packVersion ?? w.dbVersion,
    stockId: draft.stockId ?? w.stockId,
    startYear: draft.startYear ?? w.startYear,
    historicalTransitions: Boolean(draft.historicalTransitions),
    scheduledChanges: scheduledFromDb(draft),
    scheduledChangesEnabled: draft.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(draft.allowExtraOnScheduled),
    sponsors: cloneSponsors(draft.sponsors),
    seed: rng.state(),
  };
  if (next.scheduledChangesEnabled !== false) {
    const from = next.startYear ?? next.year;
    const replayed = applyScheduledRange(next, from, next.year);
    if (replayed.applied) {
      next = {
        ...next,
        teams: replayed.teams,
        drivers: replayed.drivers,
        calendar: replayed.calendar,
        playerTeamId: replayed.playerTeamId,
        managerFree: replayed.managerFree,
      };
      for (const n of replayed.notes) {
        const text = (n.text ?? "").trim();
        if (!text) continue;
        next.news = keepNews([news(next.year, text, n.tone, rng, n.kind), ...next.news]);
      }
    }
  }
  if (typeof draft.liveSeatId === "string" && !isDriverMode(next) && !isSpectator(next)) {
    next = applyManagerSeat(next, draft.liveSeatId, "editor");
  }
  next = fillAiSeats(next, rng, true);
  next.news = keepNews([
    news(next.year, "El editor de partida actualizó la parrilla, el calendario y el reglamento.", "neutral", rng, "other"),
    ...next.news,
  ]);
  next.seed = rng.state();
  return next;
}

export function dismissFreshAchievements(w: GameWorld): GameWorld {
  return { ...w, freshAchievements: [] };
}

export function resolveSponsorOffer(w: GameWorld, offerId: string | null, accept: boolean): GameWorld {
  const rng = new Rng(w.seed);
  const next = resolveSponsorDesk(w, offerId, accept);
  return queueOffseason({ ...next, seed: rng.state() }, rng);
}
