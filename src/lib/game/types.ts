export type ID = string;

export type DriverStatus = "f1" | "free" | "reserve" | "f2" | "retired";

export type Weather = "dry" | "wet" | "mixed";

export type TrackKind = "street" | "power" | "aero" | "balanced";

export type TeamOrigin = "grid" | "historic" | "newcomer";

export type SeatRole = "f1" | "reserve";

export type DriverOfferKind = "renewal" | "signing" | "promotion" | "exit";

export type NewsKind =
  | "signing"
  | "contract"
  | "decision"
  | "team"
  | "calendar"
  | "career"
  | "race"
  | "sponsor"
  | "other";

export type AchievementMode = "driver" | "manager" | "spectator";

export type Difficulty = "easy" | "normal" | "hard";


export type RaceStrategy = "aggressive" | "balanced" | "conservative";


export type SeasonPace = "season" | "race";

export type Locale = "es" | "en";

export type ObjectiveStatus = "pending" | "met" | "forgiven" | "missed" | "fired";

export type ObjectiveShift = "raised" | "eased" | "held";

export type StockDbId = "2026-original" | "2026-updated" | "2025";

export type SponsorSlot = "prefix" | "suffix";

export type CarStats = {
  chassis: number;
  aero: number;
  pu: number;
  reliability: number;
};

export type WorldRules = {
  minTeams: number;
  maxTeams: number;
  minRaces: number;
  maxRaces: number;
  pointsTable: number[];
  dynamicPoints: boolean;
  allowTeamChanges: boolean;
  allowCalendarChanges: boolean;
  allowFiring: boolean;
};

export type Sponsor = {
  id: ID;
  name: string;
  color: string;
  sector: string;
  typicalAnnual: number;
  prestige: number;
  recolor?: boolean;
};

export type TeamSponsorDeal = {
  sponsorId: ID;
  slot: SponsorSlot;
  years: number;
  annual: number;
  recolor?: boolean;
  originalColor?: string;
};

export type SponsorOffer = {
  id: string;
  sponsorId: ID;
  slot: SponsorSlot;
  years: number;
  annual: number;
  recolor?: boolean;
  recolorHex?: string;
  kind: "new" | "renewal";
};

export type ScheduledDriverIn = {
  name: string;
  age: number;
  nationality: string;
  potential: number;
};

export type CalendarRotation = {
  trackA: ID;
  trackB: ID;
  aOnOdd: boolean;
  fromYear: number;
  untilYear?: number;
};

export type ScheduledChange = {
  id: string;
  year: number;
  enabled: boolean;
  rebrands?: { fromId: ID; toId: ID; note: string }[];
  join?: { id: ID; note: string }[];
  leave?: { id: ID; note: string }[];
  calendarAdd?: ID[];
  calendarRemove?: ID[];
  calendarSet?: ID[];
  addDrivers?: ScheduledDriverIn[];
  rotations?: CalendarRotation[];
};

export type Team = {
  id: ID;
  name: string;
  shortName: string;
  color: string;
  engine: string;
  country: string;
  prestige: number;
  budget: number;
  factory: number;
  car: CarStats;
  morale: number;
  active: boolean;
  joinYear: number;
  academy: ID[];
  brief: string;
  challenge: 1 | 2 | 3 | 4 | 5;
  consecutiveLast: number;
  origin: TeamOrigin;
  recentWcc: number[];
  leaveYear?: number;
  returnYear?: number;
  custom?: boolean;
  strategy?: RaceStrategy;
  sponsors?: TeamSponsorDeal[];
  baseColor?: string;
  stints?: { from: number; to?: number }[];
};

export type Driver = {
  id: ID;
  name: string;
  code: string;
  number: number;
  nationality: string;
  birthYear: number;
  pace: number;
  racecraft: number;
  wet: number;
  development: number;
  consistency: number;
  potential: number;
  reputation: number;
  salaryDemand: number;
  status: DriverStatus;
  teamId: ID | null;
  contractYears: number;
  salary: number;
  morale: number;
  careerWins: number;
  championships: number;
  generated?: boolean;
  lastDealYear?: number;
  releasedByPlayerYear?: number;
  retiringYear?: number;
  retireTalked?: boolean;
  retireTalkedBy?: ID;
  /** Calendar year they left F1. Missing on ancient saves: treat as a few years out, never as "just retired". */
  retiredYear?: number;
  /** Last team before the helmet came off. */
  lastTeamId?: ID;
  /** Year the player already tried (and failed) to talk them out of retirement. */
  returnTalkedYear?: number;
  strategy?: RaceStrategy;
};

export type DecisionOption = {
  id: string;
  label: string;
  detail: string;
  hint: string;
};

export type Decision = {
  id: string;
  title: string;
  body: string;
  options: DecisionOption[];
  mandatory?: boolean;
  driverId?: ID;
};

export type DecisionResult = {
  title: string;
  text: string;
  tone: NewsItem["tone"];
};

export type JobOffer = {
  teamId: ID;
  signingBonus: number;
  pitch: string;
  pressure: "alta" | "media" | "baja";
};

export type IncomingBid = {
  id: string;
  driverId: ID;
  teamId: ID;
  years: number;
  salary: number;
  buyout: number;
  interest: number;
};

export type SellOffer = {
  driverId: ID;
  teamId: ID;
  years: number;
  salary: number;
  fee: number;
  interest: number;
};

export type DriverContractOffer = {
  id: string;
  teamId: ID;
  role: SeatRole;
  years: number;
  salary: number;
  kind: DriverOfferKind;
  pitch: string;
};

export type DriverDeal = {
  offer: DriverContractOffer;
  proposedYears: number;
  proposedSalary: number;
  proposedRole: SeatRole;
  round: number;
  teamReply: "pending" | "accept" | "reject" | "counter";
  counterYears?: number;
  counterSalary?: number;
  counterRole?: SeatRole;
  note?: string;
};

export type RaceWeekend = {
  id: string;
  name: string;
  city: string;
  country: string;
  kind: TrackKind;
  slot: number;
  core: boolean;
  month?: number;
  day?: number;
  laps?: number;
  placeName?: string;
};

export type ClassificationRow = {
  pos: number;
  driverId: ID;
  teamId: ID;
  points: number;
  dnf: boolean;
  reason?: string;
  substitute?: boolean;
  replacingId?: ID;
};

export type RaceResult = {
  raceId: string;
  weather: Weather;
  rows: ClassificationRow[];
};

export type WdcRow = {
  driverId: ID;
  teamId: ID;
  points: number;
  wins: number;
  podiums: number;
  dnfs: number;
  starts: number;
};

export type WccRow = {
  teamId: ID;
  points: number;
  wins: number;
};

export type TeamSeasonLook = {
  name: string;
  brandedName: string;
  shortName: string;
  color: string;
};

export type SeasonLog = {
  year: number;
  calendar: RaceWeekend[];
  races: RaceResult[];
  wdc: WdcRow[];
  wcc: WccRow[];
  pointsTable?: number[];
  teamLooks?: Record<ID, TeamSeasonLook>;
};

export type CareerYearDriver = {
  driverId: ID;
  pos: number;
  points: number;
  wins: number;
  role?: SeatRole;
};

export type CareerYear = {
  year: number;
  teamId: ID;
  wccPos: number;
  wdcPos: number;
  points: number;
  wins: number;
  podiums?: number;
  starts?: number;
  dnfs?: number;
  role?: SeatRole | "free" | "manager";
  drivers?: CareerYearDriver[];
  wccTarget?: number;
  driverTarget?: number;
};

export type NewsItem = {
  id: string;
  year: number;
  text: string;
  tone: "good" | "bad" | "neutral";
  kind?: NewsKind;
};

export type OfferResult = {
  ok: boolean;
  reason: string;
};

export type DevAlloc = {
  chassis: number;
  aero: number;
  pu: number;
  reliability: number;
};

export type DriverSkillKey = "pace" | "racecraft" | "wet" | "consistency";

export type DriverTrainAlloc = Record<ID, Partial<Record<DriverSkillKey, number>>>;

export type GamePhase =
  | "boot"
  | "title"
  | "select"
  | "select-driver"
  | "create-team"
  | "db-editor"
  | "live-editor"
  | "achievements"
  | "settings"
  | "hub"
  | "market"
  | "sponsor-market"
  | "factory"
  | "training"
  | "decision"
  | "renewal"
  | "retire-talk"
  | "bid"
  | "job"
  | "driver-offer"
  | "sponsor"
  | "sim"
  | "review"
  | "retired";

export type HubTab = "oficina" | "parrilla" | "tablas" | "noticias";

export type CustomDriverDraft = {
  name: string;
  number: number;
  nationality: string;
  age: number;
  pace: number;
  racecraft: number;
  wet: number;
  development: number;
  consistency: number;
  potential: number;
  role?: SeatRole;
  existingId?: string;
};

export type CustomTeamDraft = {
  name: string;
  color: string;
  engine?: string;
  country?: string;
  car: CarStats;
  drivers: CustomDriverDraft[];
  managerName?: string;
};

export type GameDatabase = {
  version: number;
  teams: Team[];
  drivers: Driver[];
  tracks: RaceWeekend[];
  initialTeamIds: string[];
  initialTrackIds: string[];
  rules: WorldRules;
  stockId?: StockDbId;
  packVersion?: string;
  packName?: string;
  startYear?: number;
  historicalTransitions?: boolean;
  supportsHistorical?: boolean;
  sponsors?: Sponsor[];
  scheduledChanges?: ScheduledChange[];
  scheduledChangesEnabled?: boolean;
  allowExtraOnScheduled?: boolean;
  /** Live editor only. "" = Team Principal libre. Omitido = no cambiar de muro. */
  liveSeatId?: string;
};

export type SeasonObjective = {
  year: number;
  teamId?: ID;
  wccTarget: number;
  driverTarget: number;
  status: ObjectiveStatus;
  wccPos?: number;
  driverPos?: number;
  note?: string;
  shift?: ObjectiveShift;
};

export type SeasonSimState = {
  absences: Record<string, number[]>;
  pointsTable: number[];
  midApplied: boolean;
};

export type GameWorld = {
  version: number;
  year: number;
  playerTeamId: ID;
  seed: number;
  teams: Team[];
  drivers: Driver[];
  calendar: RaceWeekend[];
  trackPool?: RaceWeekend[];
  rules?: WorldRules;
  customTeam?: boolean;
  usedEditedDb?: boolean;
  dbId?: string;
  dbName?: string;
  dbVersion?: string;
  stockId?: StockDbId;
  startYear?: number;
  historicalTransitions?: boolean;
  scheduledChanges?: ScheduledChange[];
  scheduledChangesEnabled?: boolean;
  allowExtraOnScheduled?: boolean;
  sponsors?: Sponsor[];
  pendingSponsorOffers?: SponsorOffer[];
  playerName?: string;
  seasonLog: SeasonLog | null;
  archive: SeasonLog[];
  history: CareerYear[];
  news: NewsItem[];
  pendingDecision: Decision | null;
  lastDecisionResult: DecisionResult | null;
  lastRetireTalkResult?: DecisionResult | null;
  decisionTaken: boolean;
  decisionIdsThisYear: string[];
  quietYear: boolean;
  pendingJobOffers: JobOffer[];
  pendingRenewals: ID[];
  pendingRetireTalks: ID[];
  pendingBids: IncomingBid[];
  pendingDriverOffers?: DriverContractOffer[];
  driverDeal?: DriverDeal | null;
  lastJobChangeYear?: number;
  lastChampionId?: ID;
  devSpent: boolean;
  driverDevSpent: boolean;
  titlesWcc: number;
  titlesWdc: number;
  retired: boolean;
  retireReason?: string;
  spectator?: boolean;
  driverMode?: boolean;
  managerFree?: boolean;
  exDriver?: boolean;
  /** Driver id kept after they hang up the helmet and take the pit wall. */
  exDriverId?: ID;
  /** Birth year of the team principal. Driver mode uses the driver's own birth year. */
  managerBirthYear?: number;
  /** Licence of the team principal. Drivers keep theirs on the driver record. */
  managerNationality?: string;
  playerDriverId?: ID;
  nextDriverSeq: number;
  nextGridShake: number;
  nextCalendarShake: number;
  freshAchievements?: string[];
  exitRequested?: boolean;
  difficulty?: Difficulty;
  locale?: Locale;
  seasonPace?: SeasonPace;
  objective?: SeasonObjective | null;
  missedObjectives?: number;
  seasonSim?: SeasonSimState | null;
  autoLaunchAfterDecision?: boolean;
  firedThisYear?: boolean;
  droppedThisYear?: boolean;
  slotId?: string;
  slotName?: string;
  phase: GamePhase;
  playPhase?: GamePhase;
  overlayReturn?: GamePhase;
  hubTab: HubTab;
};

export type AcceptContext = {
  years: number;
  salary: number;
  replacing?: ID;
  role?: SeatRole;
  swap?: boolean;
};
