import { create } from "zustand";
import { evaluateAchievements } from "./achievements";
import { seasonFinished } from "./career";
import { SAVE_VERSION } from "./data";
import { choiceMeta, parseChoiceId, resolveStartDatabase } from "./database";
import {
  advanceYear,
  afterPlayerRenewal,
  applyDevelopment,
  applyDraftToWorld,
  applyDriverTraining,
  applyStrategyChoice,
  becomeManagerFromDriver,
  returnToDriving,
  changeDriverNumber,
  changePlayerName,
  createWorld,
  declineRenewal,
  dismissDriverDeal,
  dismissFreshAchievements,
  healCareer,
  isPlayPhase,
  openDriverDeal,
  pickResumePhase,
  ackDecisionResult,
  releaseDriver,
  requestPlayerExit,
  resolveDecision,
  resolveIncomingBid,
  resolveJobOffer,
  resolveSale,
  resolveSponsorOffer,
  retireCareer,
  resignManager,
  resolveRetireTalk,
  respondDriverDeal,
  seedFrom,
  signDriver,
  startSeason,
  convinceComeback,
} from "./engine";
import { releaseSponsorDeal, signSponsorBid, type SponsorBid } from "./sponsors";
import { readPrefs } from "./prefs";
import { isBrowseOnly, isDriverMode, isManagerFree, isSpectator } from "./systems";
import { allocSlotId, attachSlot, clearSave, deleteSlot, loadSlot, persist, readSave } from "./save";
import type {
  AcceptContext,
  CustomTeamDraft,
  DevAlloc,
  DriverTrainAlloc,
  GameDatabase,
  GamePhase,
  GameWorld,
  HubTab,
  Locale,
  RaceStrategy,
  SeasonPace,
  SeatRole,
  SponsorSlot,
} from "./types";

type StartOpts = {
  dbId?: string;
  slotName?: string;
  playerManagerName?: string;
  useEditedDb?: boolean;
  customTeam?: CustomTeamDraft;
};

function startPayload(opts?: StartOpts) {
  const prefs = readPrefs();
  const dbId =
    opts?.dbId ??
    prefs.selectedDbId ??
    (opts?.useEditedDb || prefs.useEditedDb ? prefs.selectedDbId : undefined);
  const db = resolveStartDatabase(dbId);
  const meta = choiceMeta(dbId);
  const slotName = (opts?.slotName ?? prefs.slotNameDraft ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const managerName = (opts?.playerManagerName ?? opts?.customTeam?.managerName ?? "").trim();
  return {
    database: db,
    usedEditedDb: parseChoiceId(dbId).kind === "edited",
    dbId: meta.id,
    dbName: db.packName ?? meta.name,
    dbVersion: db.packVersion ?? meta.version,
    slotName: slotName.length >= 2 ? slotName : undefined,
    playerManagerName: managerName.length >= 2 ? managerName : undefined,
    difficulty: prefs.difficulty,
    seasonPace: prefs.seasonPace,
    locale: prefs.locale,
  };
}

type GameStore = GameWorld & {
  hydrated: boolean;
  savedAt: number | null;
  hydrate: () => void;
  newCareer: (teamId: string | null, opts?: StartOpts) => void;
  newDriverCareer: (teamId: string, name: string, number: number, opts?: StartOpts) => void;
  newSpectator: (opts?: StartOpts) => void;
  continueCareer: () => void;
  setPhase: (phase: GamePhase) => void;
  setHubTab: (tab: HubTab) => void;
  sign: (driverId: string, offer: AcceptContext) => string;
  develop: (alloc: DevAlloc) => void;
  train: (alloc: DriverTrainAlloc) => void;
  decide: (optionId: string) => void;
  ackDecision: () => void;
  resolveJob: (teamId: string | null) => void;
  declineRenew: (driverId: string) => void;
  talkRetire: (driverId: string, attempt: boolean) => string;
  convinceReturn: (driverId: string) => string;
  resolveBid: (bidId: string, accept: boolean) => void;
  resolveSponsor: (offerId: string | null, accept: boolean) => void;
  signSponsor: (sponsorId: string, bid: SponsorBid) => string;
  releaseSponsor: (slot: SponsorSlot) => void;
  sell: (driverId: string, accept: boolean) => void;
  release: (driverId: string) => void;
  requestExit: () => void;
  setNumber: (driverId: string, number: number) => string;
  setName: (name: string) => string;
  openDeal: (offerId: string) => void;
  respondDeal: (
    action: "accept" | "reject" | "counter" | "accept-counter",
    proposal?: { years: number; salary: number; role: SeatRole },
  ) => void;
  dismissDeal: () => void;
  launchSeason: () => void;
  finishReview: () => void;
  nextSeason: () => void;
  retire: () => void;
  resign: () => void;
  becomeManager: () => void;
  returnToCockpit: () => void;
  wipe: () => void;
  importWorld: (world: GameWorld) => void;
  flushSave: () => void;
  saveNow: () => boolean;
  deleteCurrentSave: () => boolean;
  applyLiveDraft: (draft: GameDatabase) => void;
  ackAchievements: () => void;
  goToMenu: () => void;
  openOverlay: (phase: Extract<GamePhase, "settings" | "achievements" | "db-editor" | "live-editor">) => void;
  loadCareerSlot: (id: string) => void;
  setCareerPace: (pace: SeasonPace) => void;
  setCareerLocale: (locale: Locale) => void;
  setStrategy: (kind: "driver" | "team", strategy: RaceStrategy) => void;
};

const empty: GameWorld = {
  version: SAVE_VERSION,
  year: 2026,
  playerTeamId: "",
  seed: 1,
  teams: [],
  drivers: [],
  calendar: [],
  seasonLog: null,
  archive: [],
  history: [],
  news: [],
  pendingDecision: null,
  lastDecisionResult: null,
  lastRetireTalkResult: null,
  decisionTaken: false,
  decisionIdsThisYear: [],
  quietYear: false,
  pendingJobOffers: [],
  pendingRenewals: [],
  pendingRetireTalks: [],
  pendingBids: [],
  pendingSponsorOffers: [],
  sponsors: [],
  scheduledChanges: [],
  scheduledChangesEnabled: true,
  allowExtraOnScheduled: false,
  pendingDriverOffers: [],
  driverDeal: null,
  lastChampionId: undefined,
  devSpent: false,
  driverDevSpent: false,
  titlesWcc: 0,
  titlesWdc: 0,
  retired: false,
  spectator: false,
  driverMode: false,
  managerFree: false,
  exDriver: false,
  playerDriverId: undefined,
  nextDriverSeq: 100,
  nextGridShake: 2028,
  nextCalendarShake: 2028,
  exitRequested: false,
  difficulty: "easy",
  locale: "es",
  seasonPace: "season",
  objective: null,
  missedObjectives: 0,
  seasonSim: null,
  autoLaunchAfterDecision: false,
  firedThisYear: false,
  droppedThisYear: false,
  dbId: undefined,
  dbName: undefined,
  dbVersion: undefined,
  stockId: undefined,
  startYear: undefined,
  historicalTransitions: false,
  playerName: undefined,
  phase: "boot",
  playPhase: "boot",
  overlayReturn: "title",
  hubTab: "oficina",
  trackPool: [],
  customTeam: false,
  usedEditedDb: false,
  freshAchievements: [],
};

function commit(world: GameWorld): Partial<GameStore> {
  try {
    persist(world);
  } catch {
    /* saving must never swallow a menu click */
  }
  return { ...world, savedAt: Date.now() };
}

export const useGame = create<GameStore>((set, get) => ({
  ...empty,
  hydrated: false,
  savedAt: null,

  hydrate: () => {
    try {
      const saved = readSave();
      if (saved) {
        const healed = healCareer(saved);
        const judged = evaluateAchievements(healed);
        const playPhase = judged.world.playPhase ?? pickResumePhase(judged.world);
        const stored: GameWorld = { ...judged.world, playPhase };
        try {
          persist(stored);
        } catch {
          /* keep the menu reachable even if the slot write fails */
        }
        set({
          ...stored,
          hydrated: true,
          savedAt: Date.now(),
          phase: stored.retired ? "retired" : "title",
        });
      } else set({ hydrated: true, phase: "title" });
    } catch {
      set({ hydrated: true, phase: "title" });
    }
  },

  newCareer: (teamId, opts) => {
    try {
      const startOpts = startPayload(opts);
      const world = opts?.customTeam
        ? createWorld("", seedFrom(), { ...startOpts, customTeam: opts.customTeam })
        : teamId
          ? createWorld(teamId, seedFrom(), startOpts)
          : createWorld("", seedFrom(), { ...startOpts, managerFree: true });
      set({ ...commit(attachSlot({ ...world, slotId: allocSlotId() })), hydrated: true });
    } catch (err) {
      console.error("newCareer failed", err);
    }
  },

  newDriverCareer: (teamId, name, number, opts) => {
    try {
      const startOpts = startPayload(opts);
      const world = createWorld(teamId, seedFrom(), {
        ...startOpts,
        driverMode: true,
        playerName: name,
        playerNumber: number,
      });
      set({ ...commit(attachSlot({ ...world, slotId: allocSlotId() })), hydrated: true });
    } catch (err) {
      console.error("newDriverCareer failed", err);
    }
  },

  newSpectator: (opts) => {
    try {
      const startOpts = startPayload(opts);
      const world = createWorld("", seedFrom(), {
        ...startOpts,
        spectator: true,
      });
      set({ ...commit(attachSlot({ ...world, slotId: allocSlotId() })), hydrated: true });
    } catch (err) {
      console.error("newSpectator failed", err);
    }
  },

  continueCareer: () => {
    const healed = healCareer(snapshot(get()));
    const judged = evaluateAchievements(healed).world;
    const phase = pickResumePhase(judged);
    const world: GameWorld = {
      ...judged,
      phase,
      playPhase: isPlayPhase(phase) ? phase : (judged.playPhase ?? "hub"),
    };
    set(commit(world));
  },

  setPhase: (phase) => {
    const current = snapshot(get());
    const browse = isBrowseOnly(current);
    const driver = isDriverMode(current);
    const freeMgr = isManagerFree(current);
    const overlay =
      phase === "db-editor" ||
      phase === "live-editor" ||
      phase === "achievements" ||
      phase === "settings" ||
      phase === "create-team";
    const overlayNow =
      current.phase === "db-editor" ||
      current.phase === "live-editor" ||
      current.phase === "achievements" ||
      current.phase === "settings" ||
      current.phase === "create-team";
    const overlayReturn = overlay && !overlayNow ? current.phase : current.overlayReturn;
    if (
      browse &&
      !driver &&
      !overlay &&
      (phase === "factory" ||
        phase === "decision" ||
        phase === "renewal" ||
        phase === "retire-talk" ||
        phase === "bid")
    ) {
      phase = "hub";
    }
    if ((isSpectator(current) || freeMgr) && phase === "training") phase = "hub";
    if (driver && (phase === "job" || phase === "factory")) phase = "hub";
    if (!driver && phase === "driver-offer") phase = "hub";
    const playPhase = isPlayPhase(phase) ? phase : (current.playPhase ?? current.phase);
    const w = { ...current, phase, playPhase, overlayReturn };
    set(commit(w));
  },

  setHubTab: (hubTab) => {
    const w = { ...snapshot(get()), hubTab };
    set({ hubTab });
    persist(w);
  },

  sign: (driverId, offer) => {
    const before = snapshot(get());
    const { world, result } = signDriver(before, driverId, offer);
    if (result.ok) {
      const next =
        before.phase === "renewal" || (world.pendingRenewals ?? []).length !== (before.pendingRenewals ?? []).length
          ? afterPlayerRenewal(world)
          : world;
      set(commit(before.phase === "renewal" ? afterPlayerRenewal(world) : next));
    }
    return result.reason;
  },

  develop: (alloc) => {
    set(commit(applyDevelopment(snapshot(get()), alloc)));
  },

  train: (alloc) => {
    set(commit(applyDriverTraining(snapshot(get()), alloc)));
  },

  decide: (optionId) => {
    const world = resolveDecision(snapshot(get()), optionId);
    set(commit(world));
  },

  ackDecision: () => {
    set(commit(ackDecisionResult(snapshot(get()))));
  },

  resolveJob: (teamId) => {
    const world = resolveJobOffer(snapshot(get()), teamId);
    set(commit({ ...world, playPhase: isPlayPhase(world.phase) ? world.phase : "hub" }));
  },

  declineRenew: (driverId) => {
    set(commit(declineRenewal(snapshot(get()), driverId)));
  },

  talkRetire: (driverId, attempt) => {
    const { world, result } = resolveRetireTalk(snapshot(get()), driverId, attempt);
    set(commit(world));
    return result.text;
  },

  convinceReturn: (driverId) => {
    const before = snapshot(get());
    const { world, text } = convinceComeback(before, driverId);
    if (world !== before) set(commit(world));
    return text;
  },

  resolveBid: (bidId, accept) => {
    set(commit(resolveIncomingBid(snapshot(get()), bidId, accept)));
  },

  resolveSponsor: (offerId, accept) => {
    set(commit(resolveSponsorOffer(snapshot(get()), offerId, accept)));
  },

  signSponsor: (sponsorId, bid) => {
    const before = snapshot(get());
    const { world, reason } = signSponsorBid(before, sponsorId, bid);
    if (world !== before) set(commit(world));
    return reason;
  },

  releaseSponsor: (slot) => {
    set(commit(releaseSponsorDeal(snapshot(get()), slot)));
  },

  sell: (driverId, accept) => {
    const world = resolveSale(snapshot(get()), driverId, accept);
    set(commit(world));
  },

  release: (driverId) => {
    set(commit(releaseDriver(snapshot(get()), driverId)));
  },

  requestExit: () => {
    set(commit(requestPlayerExit(snapshot(get()))));
  },

  setNumber: (driverId, number) => {
    const { world, reason } = changeDriverNumber(snapshot(get()), driverId, number);
    if (reason.startsWith("De acuerdo")) set(commit(world));
    return reason;
  },

  setName: (name) => {
    const { world, reason } = changePlayerName(snapshot(get()), name);
    if (reason.startsWith("De acuerdo")) set(commit(world));
    return reason;
  },

  openDeal: (offerId) => {
    set(commit(openDriverDeal(snapshot(get()), offerId)));
  },

  respondDeal: (action, proposal) => {
    set(commit(respondDriverDeal(snapshot(get()), action, proposal)));
  },

  dismissDeal: () => {
    set(commit(dismissDriverDeal(snapshot(get()))));
  },

  launchSeason: () => {
    let w = snapshot(get());
    if (seasonFinished(w)) {
      set(commit({ ...w, phase: "review" as const, playPhase: "review" }));
      return;
    }
    try {
      w = startSeason(w);
      set(commit(w));
    } catch {
      try {
        const latest = snapshot(get());
        const retry = startSeason({
          ...healCareer({ ...latest, decisionTaken: true, pendingDecision: null, lastDecisionResult: null }),
          autoLaunchAfterDecision: false,
        });
        set(commit(retry));
      } catch {
        const latest = snapshot(get());
        if (seasonFinished(w) || seasonFinished(latest)) {
          const ready = seasonFinished(w) ? w : latest;
          set(commit({ ...ready, phase: "review" as const, playPhase: "review" }));
          return;
        }
        set(commit({ ...latest, phase: "hub", playPhase: "hub" }));
      }
    }
  },

  finishReview: () => {
    const w = snapshot(get());
    if (seasonFinished(w)) {
      set(commit({ ...w, phase: "review" as const, playPhase: "review" as const }));
      return;
    }
    set(commit({ ...w, phase: "hub" as const, playPhase: "hub" as const }));
  },

  nextSeason: () => {
    const world = advanceYear(snapshot(get()));
    set(commit({ ...world, playPhase: world.playPhase ?? world.phase }));
  },

  retire: () => {
    set(commit(retireCareer(snapshot(get()))));
  },

  resign: () => {
    set(commit(resignManager(snapshot(get()))));
  },

  becomeManager: () => {
    set(commit(becomeManagerFromDriver(snapshot(get()))));
  },

  returnToCockpit: () => {
    set(commit(returnToDriving(snapshot(get()))));
  },

  wipe: () => {
    clearSave();
    set({ ...empty, slotId: undefined, slotName: undefined, hydrated: true, phase: "title", savedAt: null });
  },

  saveNow: () => {
    const s = get();
    if (!s.teams.length) return false;
    const w = snapshot(s);
    if (
      w.phase === "title" ||
      w.phase === "boot" ||
      w.phase === "select" ||
      w.phase === "select-driver" ||
      w.phase === "create-team" ||
      w.phase === "db-editor" ||
      w.phase === "live-editor" ||
      w.phase === "achievements" ||
      w.phase === "settings"
    ) {
      const resume = w.playPhase && isPlayPhase(w.playPhase) ? w.playPhase : pickResumePhase(w);
      persist({ ...w, phase: resume, playPhase: resume });
    } else {
      persist(w);
    }
    set({ savedAt: Date.now() });
    return true;
  },

  deleteCurrentSave: () => {
    const current = get();
    if (!current.teams.length && !current.slotId) return false;
    if (current.slotId) deleteSlot(current.slotId);
    else clearSave();
    set({ ...empty, slotId: undefined, slotName: undefined, hydrated: true, phase: "title", savedAt: null });
    return true;
  },

  importWorld: (world) => {
    const healed = healCareer(world);
    const phase = healed.retired ? ("retired" as const) : pickResumePhase(healed);
    set(commit({ ...healed, phase, playPhase: isPlayPhase(phase) ? phase : "hub" }));
  },

  applyLiveDraft: (draft) => {
    const next = applyDraftToWorld(snapshot(get()), draft);
    set(commit({ ...next, phase: "hub", playPhase: "hub" }));
  },

  ackAchievements: () => {
    set(commit(dismissFreshAchievements(snapshot(get()))));
  },

  goToMenu: () => {
    const current = snapshot(get());
    if (current.teams.length) {
      const resume = isPlayPhase(current.phase)
        ? current.phase
        : current.playPhase && isPlayPhase(current.playPhase)
          ? current.playPhase
          : pickResumePhase(current);
      persist({ ...current, phase: resume, playPhase: resume, overlayReturn: "title" });
    }
    set({ phase: "title", overlayReturn: "title" });
  },

  openOverlay: (phase) => {
    const current = snapshot(get());
    const from = current.phase;
    const overlayReturn: GamePhase =
      from === "settings" ||
      from === "achievements" ||
      from === "db-editor" ||
      from === "live-editor" ||
      from === "boot"
        ? (current.overlayReturn && current.overlayReturn !== "settings" && current.overlayReturn !== "achievements"
            ? current.overlayReturn
            : "title")
        : from;
    const playPhase = isPlayPhase(phase) ? phase : (current.playPhase ?? current.phase);
    set(commit({ ...current, phase, playPhase, overlayReturn }));
  },

  loadCareerSlot: (id) => {
    const loaded = loadSlot(id);
    if (!loaded) return;
    const healed = healCareer(loaded);
    const judged = evaluateAchievements(healed).world;
    const play = judged.retired ? ("retired" as const) : pickResumePhase(judged);
    const phase: GamePhase = judged.retired ? "retired" : play;
    set({
      ...commit({
        ...judged,
        phase,
        playPhase: isPlayPhase(phase) ? phase : judged.playPhase,
      }),
      hydrated: true,
    });
  },

  setCareerPace: (pace) => {
    const current = snapshot(get());
    if (!current.teams.length) return;
    set(commit({ ...current, seasonPace: pace }));
  },

  setCareerLocale: (locale) => {
    const current = snapshot(get());
    if (!current.teams.length) return;
    set(commit({ ...current, locale }));
  },

  setStrategy: (kind, strategy) => {
    const current = snapshot(get());
    if (!current.teams.length) return;
    set(commit(applyStrategyChoice(current, kind, strategy)));
  },

  flushSave: () => {
    const s = get();
    if (!s.teams.length) return;
    const w = snapshot(s);
    if (
      w.phase === "title" ||
      w.phase === "boot" ||
      w.phase === "select" ||
      w.phase === "select-driver" ||
      w.phase === "create-team" ||
      w.phase === "db-editor" ||
      w.phase === "live-editor" ||
      w.phase === "achievements" ||
      w.phase === "settings"
    ) {
      const resume = w.playPhase && isPlayPhase(w.playPhase) ? w.playPhase : pickResumePhase(w);
      persist({ ...w, phase: resume, playPhase: resume });
      return;
    }
    persist(w);
  },
}));

function snapshot(s: GameStore): GameWorld {
  return {
    version: s.version,
    year: s.year,
    playerTeamId: s.playerTeamId,
    seed: s.seed,
    teams: s.teams,
    drivers: s.drivers,
    calendar: s.calendar,
    trackPool: s.trackPool,
    rules: s.rules,
    customTeam: s.customTeam,
    usedEditedDb: s.usedEditedDb,
    dbId: s.dbId,
    dbName: s.dbName,
    dbVersion: s.dbVersion,
    stockId: s.stockId,
    startYear: s.startYear,
    historicalTransitions: Boolean(s.historicalTransitions),
    scheduledChanges: Array.isArray(s.scheduledChanges) ? s.scheduledChanges : [],
    scheduledChangesEnabled: s.scheduledChangesEnabled !== false,
    allowExtraOnScheduled: Boolean(s.allowExtraOnScheduled),
    sponsors: s.sponsors ?? [],
    pendingSponsorOffers: s.pendingSponsorOffers ?? [],
    playerName: s.playerName,
    seasonLog: s.seasonLog,
    archive: s.archive,
    history: s.history,
    news: s.news,
    pendingDecision: s.pendingDecision,
    lastDecisionResult: s.lastDecisionResult ?? null,
    lastRetireTalkResult: s.lastRetireTalkResult ?? null,
    decisionTaken: s.decisionTaken,
    decisionIdsThisYear: s.decisionIdsThisYear ?? [],
    quietYear: Boolean(s.quietYear),
    pendingJobOffers: s.pendingJobOffers ?? [],
    pendingRenewals: s.pendingRenewals ?? [],
    pendingRetireTalks: s.pendingRetireTalks ?? [],
    pendingBids: s.pendingBids ?? [],
    pendingDriverOffers: s.pendingDriverOffers ?? [],
    driverDeal: s.driverDeal ?? null,
    lastJobChangeYear: s.lastJobChangeYear,
    lastChampionId: s.lastChampionId,
    devSpent: s.devSpent,
    driverDevSpent: Boolean(s.driverDevSpent),
    titlesWcc: s.titlesWcc,
    titlesWdc: s.titlesWdc,
    retired: s.retired,
    retireReason: s.retireReason,
    spectator: Boolean(s.spectator),
    driverMode: Boolean(s.driverMode),
    managerFree: Boolean(s.managerFree),
    exDriver: Boolean(s.exDriver),
    exDriverId: s.exDriverId,
    managerBirthYear: s.managerBirthYear,
    playerDriverId: s.playerDriverId,
    nextDriverSeq: s.nextDriverSeq,
    nextGridShake: s.nextGridShake,
    nextCalendarShake: s.nextCalendarShake,
    freshAchievements: s.freshAchievements ?? [],
    exitRequested: Boolean(s.exitRequested),
    difficulty: s.difficulty === "normal" || s.difficulty === "hard" ? s.difficulty : "easy",
    locale: s.locale === "en" ? "en" : "es",
    seasonPace: s.seasonPace === "race" ? "race" : "season",
    objective: s.objective ?? null,
    missedObjectives: s.missedObjectives ?? 0,
    seasonSim: s.seasonSim ?? null,
    autoLaunchAfterDecision: Boolean(s.autoLaunchAfterDecision),
    firedThisYear: Boolean(s.firedThisYear),
    droppedThisYear: Boolean(s.droppedThisYear),
    slotId: s.slotId,
    slotName: s.slotName,
    phase: s.phase,
    playPhase: s.playPhase ?? s.phase,
    overlayReturn: s.overlayReturn,
    hubTab: s.hubTab,
  };
}
