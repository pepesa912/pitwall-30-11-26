import { Rng } from "./rng";
import type {
  GameWorld,
  Sponsor,
  SponsorOffer,
  SponsorSlot,
  Team,
  TeamSponsorDeal,
} from "./types";

/** About one in ten teams picks up a title-sponsor livery. */
export const SPONSOR_RECOLOR_CHANCE = 0.1;

function clamp(n: number, min = 0, max = 99) {
  return Math.max(min, Math.min(max, n));
}

function prestigeFromAnnual(annual: number) {
  return clamp(Math.round(38 + annual * 2.4), 40, 96);
}

function sp(
  id: string,
  name: string,
  color: string,
  sector: string,
  typicalAnnual: number,
  recolor?: boolean,
  prestige?: number,
): Sponsor {
  return {
    id,
    name,
    color,
    sector,
    typicalAnnual,
    prestige: prestige ?? prestigeFromAnnual(typicalAnnual),
    recolor,
  };
}

export const STOCK_SPONSORS: Sponsor[] = [
  sp("oracle", "Oracle", "#C74634", "Tecnología", 22, false, 94),
  sp("petronas", "Petronas", "#00A19C", "Energía", 18, true, 92),
  sp("hp", "HP", "#0096D6", "Tecnología", 16, false, 88),
  sp("mastercard", "Mastercard", "#EB001B", "Finanzas", 16, false, 86),
  sp("atlassian", "Atlassian", "#0052CC", "Software", 8, false, 78),
  sp("aramco", "Aramco", "#00A651", "Energía", 14, false, 90),
  sp("bwt", "BWT", "#E6007E", "Agua", 7, true, 72),
  sp("visa", "Visa", "#1A1F71", "Finanzas", 10, false, 82),
  sp("cashapp", "Cash App", "#00D632", "Fintech", 8, true, 74),
  sp("kick", "Kick", "#53FC18", "Streaming", 6, true, 68),
  sp("stake", "Stake", "#111111", "Apuestas", 6, true, 66),
  sp("moneygram", "MoneyGram", "#E31837", "Finanzas", 5, false, 64),
  sp("tgr", "TGR", "#EB0A1E", "Automoción", 8, true, 80),
  sp("revolut", "Revolut", "#0666EB", "Fintech", 12, false, 76),
  sp("pirelli", "Pirelli", "#FFD100", "Neumáticos", 4, false, 70),
  sp("rolex", "Rolex", "#A37E2C", "Lujo", 5, false, 84),
  sp("dhl", "DHL", "#FFCC00", "Logística", 4, false, 72),
  sp("aws", "AWS", "#FF9900", "Nube", 6, false, 86),
  sp("lenovo", "Lenovo", "#E2231A", "Tecnología", 5, false, 70),
  sp("msc", "MSC", "#003087", "Naviera", 4, false, 62),
  sp("crypto", "Crypto.com", "#002D74", "Cripto", 7, false, 68),
  sp("google", "Google", "#4285F4", "Tecnología", 8, false, 90),
  sp("etihad", "Etihad", "#BD8B13", "Aviación", 5, false, 74),
  sp("qatarair", "Qatar Airways", "#5C0A3C", "Aviación", 6, false, 76),
  sp("heineken", "Heineken", "#008200", "Bebidas", 5, false, 72),
  sp("santander", "Santander", "#EC0000", "Banca", 5, false, 74),
  sp("shell", "Shell", "#FBCE07", "Energía", 6, false, 80),
  sp("puma", "Puma", "#000000", "Indumentaria", 4, false, 66),
  sp("cisco", "Cisco", "#1BA0D7", "Redes", 5, false, 78),
  sp("ibm", "IBM", "#054ADA", "Tecnología", 6, false, 82),
  sp("cognizant", "Cognizant", "#0033A0", "Consultoría", 5, false, 70),
  sp("versace", "Versace", "#C5A572", "Moda", 4, false, 68),
  sp("hublot", "Hublot", "#D4AF37", "Relojería", 4, false, 72),
  sp("amex", "American Express", "#006FCF", "Finanzas", 8, false, 84),
  sp("dell", "Dell", "#007DB8", "Tecnología", 5, false, 72),
  sp("salesforce", "Salesforce", "#00A1E0", "Software", 6, false, 78),
  sp("mobil1", "Mobil 1", "#CC0000", "Lubricantes", 5, false, 76),
  sp("rayban", "Ray-Ban", "#4A2C0A", "Moda", 4, false, 70),
  sp("monster", "Monster", "#95C11F", "Bebidas", 5, true, 68),
  sp("crowdstrike", "CrowdStrike", "#E02020", "Ciberseguridad", 5, false, 74),
  sp("hilton", "Hilton", "#1A3A6B", "Hotelería", 4, false, 66),
  sp("emirates", "Emirates", "#D71921", "Aviación", 7, false, 80),
  sp("netflix", "Netflix", "#E50914", "Streaming", 6, false, 82),
  sp("tiktok", "TikTok", "#25F4EE", "Redes", 6, false, 78),
  sp("paramount", "Paramount+", "#0064FF", "Streaming", 5, false, 70),
  sp("palantir", "Palantir", "#111111", "Software", 6, false, 76),
  sp("servicenow", "ServiceNow", "#62D84E", "Software", 5, false, 72),
  sp("duracell", "Duracell", "#B8881F", "Energía", 4, true, 64),
  sp("tagheuer", "TAG Heuer", "#C4A35A", "Relojería", 5, false, 78),
  sp("richardmille", "Richard Mille", "#8B1E3F", "Relojería", 6, false, 82),
  sp("hugoboss", "Hugo Boss", "#111111", "Moda", 4, false, 70),
  sp("qualcomm", "Qualcomm", "#3253DC", "Tecnología", 5, false, 76),
  sp("adobe", "Adobe", "#FF0000", "Software", 5, false, 78),
  sp("zoom", "Zoom", "#2D8CFF", "Software", 4, false, 66),
  sp("workday", "Workday", "#0875E1", "Software", 4, false, 68),
  sp("splunk", "Splunk", "#000000", "Software", 4, false, 64),
  sp("celsius", "Celsius", "#86C440", "Bebidas", 4, true, 62),
  sp("castrol", "Castrol", "#00A651", "Lubricantes", 5, false, 72),
  sp("iveco", "Iveco", "#003399", "Automoción", 3, false, 58),
  sp("bitdefender", "Bitdefender", "#ED1C24", "Ciberseguridad", 4, false, 64),
  sp("oakley", "Oakley", "#111111", "Moda", 3, false, 62),
  sp("newera", "New Era", "#D50032", "Indumentaria", 3, false, 60),
  sp("epson", "Epson", "#003399", "Tecnología", 3, false, 60),
  sp("marriott", "Marriott", "#8B2332", "Hotelería", 4, false, 68),
  sp("ineos", "INEOS", "#00A3E0", "Química", 10, false, 80),
  sp("gulf", "Gulf", "#FF6600", "Energía", 4, true, 66),
  sp("equate", "Equate", "#0033A0", "Química", 5, false, 64),
  sp("twg", "TWG Motorsports", "#C4A35A", "Inversión", 7, false, 70),
];

type SeedDeal = { sponsorId: string; slot: SponsorSlot; years: number; annual: number; recolor?: boolean };

const TITLE_2025: Record<string, SeedDeal[]> = {
  redbull: [{ sponsorId: "oracle", slot: "prefix", years: 3, annual: 22 }],
  mercedes: [{ sponsorId: "petronas", slot: "suffix", years: 4, annual: 18, recolor: true }],
  ferrari: [{ sponsorId: "hp", slot: "suffix", years: 3, annual: 16 }],
  mclaren: [{ sponsorId: "mastercard", slot: "prefix", years: 3, annual: 16 }],
  williams: [{ sponsorId: "atlassian", slot: "prefix", years: 3, annual: 8 }],
  aston: [{ sponsorId: "aramco", slot: "suffix", years: 4, annual: 14 }],
  rb: [
    { sponsorId: "visa", slot: "prefix", years: 3, annual: 10 },
    { sponsorId: "cashapp", slot: "suffix", years: 3, annual: 8 },
  ],
  haas: [{ sponsorId: "tgr", slot: "prefix", years: 2, annual: 8 }],
  alpine: [{ sponsorId: "bwt", slot: "prefix", years: 2, annual: 7, recolor: true }],
  sauber: [{ sponsorId: "kick", slot: "prefix", years: 1, annual: 6, recolor: true }],
};

const TITLE_2026: Record<string, SeedDeal[]> = {
  redbull: [{ sponsorId: "oracle", slot: "prefix", years: 3, annual: 22 }],
  mercedes: [{ sponsorId: "petronas", slot: "suffix", years: 4, annual: 18, recolor: true }],
  ferrari: [{ sponsorId: "hp", slot: "suffix", years: 3, annual: 16 }],
  mclaren: [{ sponsorId: "mastercard", slot: "prefix", years: 3, annual: 16 }],
  williams: [{ sponsorId: "atlassian", slot: "prefix", years: 3, annual: 8 }],
  aston: [{ sponsorId: "aramco", slot: "suffix", years: 4, annual: 14 }],
  rb: [
    { sponsorId: "visa", slot: "prefix", years: 3, annual: 10 },
    { sponsorId: "cashapp", slot: "suffix", years: 3, annual: 8 },
  ],
  haas: [{ sponsorId: "tgr", slot: "prefix", years: 2, annual: 8 }],
  alpine: [{ sponsorId: "bwt", slot: "prefix", years: 2, annual: 7, recolor: true }],
  audi: [{ sponsorId: "revolut", slot: "prefix", years: 3, annual: 12 }],
};

export function defaultDealsFor(stockId?: string | null): Record<string, SeedDeal[]> {
  return stockId === "2025" ? TITLE_2025 : TITLE_2026;
}

export function hydrateSponsor(s: Partial<Sponsor> & Pick<Sponsor, "id" | "name">): Sponsor {
  const typical = Number.isFinite(s.typicalAnnual) ? Number(s.typicalAnnual) : 5;
  return {
    id: s.id,
    name: s.name,
    color: s.color || "#C41E3A",
    sector: s.sector || "Comercial",
    typicalAnnual: typical,
    prestige: clamp(Math.round(s.prestige ?? prestigeFromAnnual(typical)), 1, 99),
    recolor: Boolean(s.recolor),
  };
}

export function cloneSponsors(list: Sponsor[] | undefined | null): Sponsor[] {
  const src = list?.length ? list : STOCK_SPONSORS;
  return src.map((s) => hydrateSponsor(s));
}

export function cloneDeal(d: TeamSponsorDeal): TeamSponsorDeal {
  return { ...d };
}

export function sponsorById(catalog: Sponsor[] | undefined, id: string): Sponsor | undefined {
  return (catalog?.length ? catalog : STOCK_SPONSORS).find((s) => s.id === id);
}

export function dealForSlot(team: Team, slot: SponsorSlot): TeamSponsorDeal | undefined {
  return (team.sponsors ?? []).find((d) => d.slot === slot);
}

function alreadyBranded(base: string, brand: string) {
  const a = base.toLowerCase();
  const b = brand.toLowerCase();
  return a.startsWith(b) || a.endsWith(b) || a.includes(` ${b} `);
}

export function teamDisplayName(team: Team, catalog?: Sponsor[], show = true): string {
  if (!show) return team.name;
  const prefix = dealForSlot(team, "prefix");
  const suffix = dealForSlot(team, "suffix");
  const pre = prefix ? sponsorById(catalog, prefix.sponsorId)?.name : undefined;
  const suf = suffix ? sponsorById(catalog, suffix.sponsorId)?.name : undefined;
  const parts: string[] = [];
  if (pre && !alreadyBranded(team.name, pre)) parts.push(pre);
  parts.push(team.name);
  if (suf && !alreadyBranded(team.name, suf)) parts.push(suf);
  return parts.filter(Boolean).join(" ");
}

export function teamColor(team: Team): string {
  return team.color;
}

function originalLivery(team: Team, fallback?: string) {
  return team.baseColor ?? fallback ?? team.color;
}

export function blankSponsor(partial?: Partial<Sponsor>): Sponsor {
  const id =
    partial?.id ??
    `sp-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
  return hydrateSponsor({
    id,
    name: partial?.name ?? "Nuevo sponsor",
    color: partial?.color ?? "#C41E3A",
    sector: partial?.sector ?? "Comercial",
    typicalAnnual: partial?.typicalAnnual ?? 5,
    prestige: partial?.prestige,
    recolor: Boolean(partial?.recolor),
  });
}

export function makeDeal(
  sponsorId: string,
  slot: SponsorSlot,
  years: number,
  annual: number,
  recolor?: boolean,
  originalColor?: string,
): TeamSponsorDeal {
  return {
    sponsorId,
    slot,
    years: Math.max(1, Math.round(years)),
    annual: Math.round(annual * 10) / 10,
    recolor: Boolean(recolor),
    originalColor,
  };
}

function usedSponsorIds(teams: Team[]): Set<string> {
  const ids = new Set<string>();
  for (const t of teams) {
    for (const d of t.sponsors ?? []) ids.add(d.sponsorId);
  }
  return ids;
}

function offerValue(s: Sponsor, team: Team, rng: Rng): number {
  const prestigeMul = 0.7 + team.prestige / 180;
  const brandMul = 0.85 + (s.prestige ?? 70) / 400;
  return Math.round(s.typicalAnnual * prestigeMul * brandMul * rng.float(0.82, 1.18) * 10) / 10;
}

export function applyTeamDeal(team: Team, deal: TeamSponsorDeal, sponsor: Sponsor): Team {
  const rest = (team.sponsors ?? []).filter((d) => d.slot !== deal.slot);
  const willRecolor = Boolean(deal.recolor);
  const others = willRecolor ? rest.map((d) => ({ ...d, recolor: false })) : rest;
  const base = originalLivery(team);
  let color = team.color;
  let baseColor = team.baseColor;
  if (willRecolor) {
    baseColor = base;
    color = sponsor.color;
  } else if (!others.some((d) => d.recolor)) {
    color = base;
    baseColor = undefined;
  }
  const stored: TeamSponsorDeal = {
    ...deal,
    recolor: willRecolor,
    originalColor: willRecolor ? base : undefined,
  };
  return {
    ...team,
    color,
    baseColor,
    sponsors: [...others, stored],
  };
}

export function dropTeamDeal(team: Team, slot: SponsorSlot): Team {
  const deal = dealForSlot(team, slot);
  const sponsors = (team.sponsors ?? []).filter((d) => d.slot !== slot);
  const stillRecolor = sponsors.some((d) => d.recolor);
  if (stillRecolor) {
    return { ...team, sponsors };
  }
  return {
    ...team,
    color: originalLivery(team, deal?.originalColor),
    baseColor: undefined,
    sponsors,
  };
}

export function assignExclusiveDeal(
  teams: Team[],
  teamId: string,
  deal: TeamSponsorDeal,
  sponsor: Sponsor,
): Team[] {
  return teams.map((t) => {
    if (t.id === teamId) return applyTeamDeal(t, deal, sponsor);
    if ((t.sponsors ?? []).some((d) => d.sponsorId === deal.sponsorId)) {
      const slot = (t.sponsors ?? []).find((d) => d.sponsorId === deal.sponsorId)?.slot;
      return slot ? dropTeamDeal(t, slot) : t;
    }
    return t;
  });
}

export function sponsorIncome(team: Team): number {
  return (team.sponsors ?? []).reduce((s, d) => s + (d.annual || 0), 0);
}

export function applyDefaultDeals(teams: Team[], catalog?: Sponsor[], stockId?: string | null): Team[] {
  const cat = catalog?.length ? catalog : STOCK_SPONSORS;
  const seedsMap = defaultDealsFor(stockId);
  const taken = new Set<string>();
  return teams.map((t) => {
    if (Array.isArray(t.sponsors)) {
      let next: Team = { ...t, sponsors: t.sponsors.map(cloneDeal) };
      for (const deal of next.sponsors ?? []) {
        taken.add(deal.sponsorId);
        if (!deal.recolor) continue;
        const spn = sponsorById(cat, deal.sponsorId);
        if (spn) {
          const rest = (next.sponsors ?? []).filter((d) => d.slot !== deal.slot);
          next = applyTeamDeal({ ...next, sponsors: rest }, deal, spn);
        }
      }
      return next;
    }
    const seeds = seedsMap[t.id];
    if (!seeds) return t;
    let next = t;
    for (const seed of seeds) {
      if (taken.has(seed.sponsorId)) continue;
      const spn = sponsorById(cat, seed.sponsorId);
      if (!spn) continue;
      const deal = makeDeal(seed.sponsorId, seed.slot, seed.years, seed.annual, seed.recolor, next.color);
      next = applyTeamDeal(next, deal, spn);
      taken.add(seed.sponsorId);
    }
    return next;
  });
}

function freeSlot(team: Team): SponsorSlot | null {
  if (!dealForSlot(team, "prefix")) return "prefix";
  if (!dealForSlot(team, "suffix")) return "suffix";
  return null;
}

function freeSlots(team: Team): SponsorSlot[] {
  const slots: SponsorSlot[] = [];
  if (!dealForSlot(team, "prefix")) slots.push("prefix");
  if (!dealForSlot(team, "suffix")) slots.push("suffix");
  return slots;
}

function wantsRecolor(slot: SponsorSlot, rng: Rng) {
  return slot === "prefix" && rng.chance(SPONSOR_RECOLOR_CHANCE);
}

function buildOffer(
  team: Team,
  pick: Sponsor,
  slot: SponsorSlot,
  rng: Rng,
  year: number,
  kind: SponsorOffer["kind"],
  recolor?: boolean,
): SponsorOffer {
  const years = rng.int(1, 4);
  const annual = offerValue(pick, team, rng);
  const paint = Boolean(recolor);
  return {
    id: `${kind === "renewal" ? "ren" : "new"}-${team.id}-${slot}-${pick.id}-${year}-${rng.int(10, 99)}`,
    sponsorId: pick.id,
    slot,
    years,
    annual,
    recolor: paint,
    recolorHex: paint ? pick.color : undefined,
    kind,
  };
}

export function playerSponsorOffers(w: GameWorld, rng: Rng): SponsorOffer[] {
  if (!w.playerTeamId) return [];
  const team = w.teams.find((t) => t.id === w.playerTeamId && t.active);
  if (!team) return [];
  const catalog = cloneSponsors(w.sponsors);
  const taken = usedSponsorIds(w.teams);
  const offers: SponsorOffer[] = [];
  for (const slot of freeSlots(team)) {
    const pool = catalog.filter(
      (s) => !taken.has(s.id) && !offers.some((o) => o.sponsorId === s.id) && !(team.sponsors ?? []).some((d) => d.sponsorId === s.id),
    );
    if (!pool.length) continue;
    const pick = rng.pick(pool);
    offers.push(buildOffer(team, pick, slot, rng, w.year, "new", wantsRecolor(slot, rng)));
    taken.add(pick.id);
  }
  return offers;
}

export function tickSponsors(
  w: GameWorld,
  rng: Rng,
  managedId: string | null,
): { teams: Team[]; notes: { text: string; tone: "good" | "bad" | "neutral" }[]; offers: SponsorOffer[] } {
  const catalog = cloneSponsors(w.sponsors);
  let teams: Team[] = w.teams.map((t) => ({
    ...t,
    sponsors: (t.sponsors ?? []).map((d) => ({ ...d })),
  }));
  const notes: { text: string; tone: "good" | "bad" | "neutral" }[] = [];
  const offers: SponsorOffer[] = [];

  teams = teams.map((t) => {
    if (!t.active) return t;
    let next: Team = { ...t, sponsors: [...(t.sponsors ?? [])] };
    const kept: TeamSponsorDeal[] = [];
    for (const deal of next.sponsors ?? []) {
      const years = deal.years - 1;
      const spn = sponsorById(catalog, deal.sponsorId);
      if (!spn) continue;
      if (years <= 0) {
        if (t.id === managedId) {
          offers.push({
            id: `ren-${t.id}-${deal.slot}-${w.year}`,
            sponsorId: deal.sponsorId,
            slot: deal.slot,
            years: rng.int(1, 4),
            annual: Math.round(deal.annual * rng.float(0.92, 1.12) * 10) / 10,
            recolor: Boolean(deal.recolor),
            recolorHex: deal.recolor ? spn.color : undefined,
            kind: "renewal",
          });
          kept.push({ ...deal, years: 0 });
        } else {
          const renew = rng.chance(0.62 + t.prestige / 400);
          if (renew) {
            const ny = rng.int(1, 4);
            kept.push({ ...deal, years: ny, annual: Math.round(deal.annual * rng.float(0.94, 1.1) * 10) / 10 });
            notes.push({
              text: `${spn.name} renueva con ${t.name} (${ny} ${ny === 1 ? "año" : "años"}).`,
              tone: "neutral",
            });
          } else {
            notes.push({
              text: `${spn.name} deja de patrocinar a ${t.name}.`,
              tone: "bad",
            });
            next = dropTeamDeal({ ...next, sponsors: kept }, deal.slot);
          }
        }
      } else {
        kept.push({ ...deal, years });
      }
    }
    return { ...next, sponsors: kept };
  });

  const taken = usedSponsorIds(teams);

  for (const team of teams) {
    if (!team.active) continue;
    if (team.id === managedId) {
      const extra = playerSponsorOffers({ ...w, teams, year: w.year, playerTeamId: managedId }, rng);
      for (const offer of extra) {
        if (offers.some((o) => o.slot === offer.slot && o.kind === "renewal")) continue;
        offers.push(offer);
        taken.add(offer.sponsorId);
      }
      continue;
    }
    const slot = freeSlot(team);
    if (!slot) continue;
    const pool = catalog.filter((s) => !taken.has(s.id) && !(team.sponsors ?? []).some((d) => d.sponsorId === s.id));
    if (!pool.length) continue;
    if (!rng.chance(0.55)) continue;
    const pick = rng.pick(pool);
    const years = rng.int(1, 4);
    const annual = offerValue(pick, team, rng);
    const wantColor = wantsRecolor(slot, rng);
    const deal = makeDeal(pick.id, slot, years, annual, wantColor, originalLivery(team));
    teams = teams.map((t) => (t.id === team.id ? applyTeamDeal(t, deal, pick) : t));
    taken.add(pick.id);
    notes.push({
      text: wantColor
        ? `${pick.name} entra en ${team.name} y tiñe el coche (${years} ${years === 1 ? "año" : "años"}, ${annual.toFixed(1)} M€).`
        : `${pick.name} patrocina a ${team.name} (${years} ${years === 1 ? "año" : "años"}, ${annual.toFixed(1)} M€).`,
      tone: "good",
    });
  }

  return { teams, notes, offers };
}

export function acceptSponsorOffer(w: GameWorld, offerId: string): GameWorld {
  const offer = (w.pendingSponsorOffers ?? []).find((o) => o.id === offerId);
  if (!offer || !w.playerTeamId) {
    return { ...w, pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter((o) => o.id !== offerId) };
  }
  const catalog = cloneSponsors(w.sponsors);
  const spn = sponsorById(catalog, offer.sponsorId);
  if (!spn) {
    return { ...w, pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter((o) => o.id !== offerId) };
  }
  const teams = w.teams.map((t) => {
    if (t.id === w.playerTeamId) {
      const original = originalLivery(t);
      const deal = makeDeal(offer.sponsorId, offer.slot, offer.years, offer.annual, offer.recolor, original);
      return applyTeamDeal(t, deal, spn);
    }
    if ((t.sponsors ?? []).some((d) => d.sponsorId === offer.sponsorId)) {
      const slot = (t.sponsors ?? []).find((d) => d.sponsorId === offer.sponsorId)?.slot;
      return slot ? dropTeamDeal(t, slot) : t;
    }
    return t;
  });
  return {
    ...w,
    teams,
    pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter((o) => o.id !== offerId),
  };
}

export function rejectSponsorOffer(w: GameWorld, offerId: string): GameWorld {
  const offer = (w.pendingSponsorOffers ?? []).find((o) => o.id === offerId);
  if (!offer || offer.kind !== "renewal" || !w.playerTeamId) {
    return { ...w, pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter((o) => o.id !== offerId) };
  }
  const teams = w.teams.map((t) => (t.id === w.playerTeamId ? dropTeamDeal(t, offer.slot) : t));
  return {
    ...w,
    teams,
    pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter((o) => o.id !== offerId),
  };
}

export function resolveSponsorDesk(w: GameWorld, offerId: string | null, accept: boolean): GameWorld {
  if (!offerId) {
    return { ...w, pendingSponsorOffers: [] };
  }
  return accept ? acceptSponsorOffer(w, offerId) : rejectSponsorOffer(w, offerId);
}

export function dealsSummary(team: Team, catalog?: Sponsor[]): string {
  const bits = (team.sponsors ?? [])
    .map((d) => {
      const s = sponsorById(catalog, d.sponsorId);
      if (!s) return null;
      return `${d.slot === "prefix" ? "antes" : "después"}: ${s.name} (${d.years}a, ${d.annual.toFixed(1)} M€)`;
    })
    .filter(Boolean);
  return bits.length ? bits.join(" · ") : "Sin sponsors";
}

export function clampDealYears(n: number) {
  return clamp(Math.round(n), 1, 6);
}

export function slotLabel(slot: SponsorSlot) {
  return slot === "prefix" ? "Nombre delante" : "Nombre detrás";
}

export function freeSponsors(catalog: Sponsor[], teams: Team[], keepId?: string): Sponsor[] {
  const taken = usedSponsorIds(teams);
  if (keepId) taken.delete(keepId);
  return catalog.filter((s) => !taken.has(s.id));
}

export type SponsorBid = {
  years: number;
  annual: number;
  slot: SponsorSlot;
  recolor?: boolean;
};

export function sponsorHolder(
  teams: Team[],
  sponsorId: string,
): { team: Team; deal: TeamSponsorDeal } | null {
  for (const team of teams) {
    const deal = (team.sponsors ?? []).find((d) => d.sponsorId === sponsorId);
    if (deal) return { team, deal };
  }
  return null;
}

function roundMoney(n: number) {
  return Math.round(n * 10) / 10;
}

export function sponsorBreakFee(deal: TeamSponsorDeal) {
  if (deal.years <= 0) return 0;
  return roundMoney(deal.annual * deal.years * 0.25);
}

export function sponsorDemand(w: GameWorld, sponsorId: string) {
  const sponsor = sponsorById(w.sponsors, sponsorId);
  const player = w.teams.find((t) => t.id === w.playerTeamId);
  const holder = sponsorHolder(w.teams, sponsorId);
  if (!sponsor || !player) return { demand: 0, holder, sponsor };
  if (!holder || holder.team.id === player.id) {
    if (holder) return { demand: roundMoney(Math.max(holder.deal.annual, sponsor.typicalAnnual * 0.8)), holder, sponsor };
    const mul = 0.78 + (110 - player.prestige) / 280;
    return { demand: roundMoney(Math.max(1, sponsor.typicalAnnual * mul)), holder, sponsor };
  }
  const gap = (holder.team.prestige - player.prestige) / 90;
  const floor = holder.deal.annual * (1.08 + Math.max(0, gap) * 0.45);
  return { demand: roundMoney(Math.max(floor, sponsor.typicalAnnual * 0.85)), holder, sponsor };
}

function moneyLabel(n: number) {
  const v = roundMoney(n);
  return Math.abs(v) >= 10 ? `${Math.round(v)} M€` : `${v.toFixed(1)} M€`;
}

function yearsLabel(n: number) {
  return `${n} ${n === 1 ? "año" : "años"}`;
}

export function evaluateSponsorBid(
  w: GameWorld,
  sponsorId: string,
  bid: SponsorBid,
): { ok: boolean; reason: string } {
  const player = w.teams.find((t) => t.id === w.playerTeamId && t.active);
  const sponsor = sponsorById(w.sponsors, sponsorId);
  if (!player) return { ok: false, reason: "No diriges una escudería." };
  if (!sponsor) return { ok: false, reason: "Ese sponsor no está en el mercado." };
  if (bid.years < 1 || bid.years > 5) return { ok: false, reason: "El contrato va de 1 a 5 años." };
  if (!(bid.annual > 0)) return { ok: false, reason: "La oferta anual tiene que ser mayor que cero." };
  const { demand, holder } = sponsorDemand(w, sponsorId);
  const ours = holder?.team.id === player.id;
  const slotDeal = dealForSlot(player, bid.slot);
  if (
    ours &&
    holder &&
    holder.deal.slot === bid.slot &&
    bid.years === holder.deal.years &&
    Math.abs(bid.annual - holder.deal.annual) < 0.05
  ) {
    return { ok: false, reason: "Ese ya es el contrato vigente." };
  }
  const otherSlot: SponsorSlot = bid.slot === "prefix" ? "suffix" : "prefix";
  const other = dealForSlot(player, otherSlot);
  if (other?.sponsorId === sponsorId) {
    return { ok: false, reason: "Ese sponsor ya está del otro lado de tu nombre. Elegí ese lugar para renegociar." };
  }
  if (bid.annual + 0.049 < demand) {
    return { ok: false, reason: `No firman por menos de ${moneyLabel(demand)} al año.` };
  }
  const paint = Boolean(bid.recolor && bid.slot === "prefix" && sponsor.recolor);
  const taken = slotDeal && slotDeal.sponsorId !== sponsorId ? sponsorById(w.sponsors, slotDeal.sponsorId) : undefined;
  const leave = taken ? `${taken.name} sale de ese lado del nombre. ` : "";
  if (holder && !ours) {
    return {
      ok: true,
      reason: `${leave}${sponsor.name} deja ${holder.team.name} y pasa a tu nombre: ${yearsLabel(bid.years)}, ${moneyLabel(bid.annual)} al año${paint ? ". Tiñen el coche." : "."}`,
    };
  }
  if (ours) {
    return {
      ok: true,
      reason: `${leave}Renuevan: ${yearsLabel(bid.years)} a ${moneyLabel(bid.annual)} al año${paint ? ". Mantienen el color." : "."}`,
    };
  }
  return {
    ok: true,
    reason: `${leave}Firmarán: ${yearsLabel(bid.years)} a ${moneyLabel(bid.annual)} al año${paint ? ". Tiñen el coche." : "."}`,
  };
}

function withSponsorNews(w: GameWorld, text: string, tone: "good" | "bad" | "neutral"): GameWorld {
  const seed = (w.seed + 17) >>> 0;
  return {
    ...w,
    seed,
    news: [
      {
        id: `n-${w.year}-sp-${seed}-${w.news.length}`,
        year: w.year,
        text,
        tone,
        kind: "sponsor" as const,
      },
      ...w.news,
    ].slice(0, 400),
  };
}

export function signSponsorBid(
  w: GameWorld,
  sponsorId: string,
  bid: SponsorBid,
): { world: GameWorld; reason: string } {
  const check = evaluateSponsorBid(w, sponsorId, bid);
  if (!check.ok) return { world: w, reason: check.reason };
  const sponsor = sponsorById(w.sponsors, sponsorId);
  const player = w.teams.find((t) => t.id === w.playerTeamId);
  if (!sponsor || !player) return { world: w, reason: "No se pudo firmar." };
  const paint = Boolean(bid.recolor && bid.slot === "prefix" && sponsor.recolor);
  const deal = makeDeal(sponsorId, bid.slot, bid.years, bid.annual, paint, originalLivery(player));
  const teams = assignExclusiveDeal(w.teams, player.id, deal, sponsor);
  const world = withSponsorNews(
    {
      ...w,
      teams,
      pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter(
        (o) => o.slot !== bid.slot && o.sponsorId !== sponsorId,
      ),
    },
    check.reason,
    "good",
  );
  return { world, reason: check.reason };
}

export function releaseSponsorDeal(w: GameWorld, slot: SponsorSlot): GameWorld {
  const player = w.teams.find((t) => t.id === w.playerTeamId);
  if (!player) return w;
  const deal = dealForSlot(player, slot);
  if (!deal) return w;
  const sponsor = sponsorById(w.sponsors, deal.sponsorId);
  const fee = sponsorBreakFee(deal);
  const teams = w.teams.map((t) => {
    if (t.id !== player.id) return t;
    const dropped = dropTeamDeal(t, slot);
    return { ...dropped, budget: roundMoney(dropped.budget - fee) };
  });
  const who = sponsor?.name ?? "el sponsor";
  const text = fee
    ? `Rescindes el contrato de ${who}. Sale del nombre. Cláusula ${moneyLabel(fee)}.`
    : `Rescindes el contrato de ${who}. Sale del nombre.`;
  return withSponsorNews(
    {
      ...w,
      teams,
      pendingSponsorOffers: (w.pendingSponsorOffers ?? []).filter((o) => o.slot !== slot),
    },
    text,
    "bad",
  );
}
