import { carOverall, overall } from "./format";
import { isDriverMode, isManaging, isSpectator } from "./systems";
import type { AchievementMode, GameWorld, SeasonLog } from "./types";

const KEY = "pitwall-achievements-v1";

export type AchievementDef = {
  id: string;
  mode: AchievementMode;
  title: string;
  hint: string;
  target: number;
  hard?: boolean;
  veryHard?: boolean;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  // —— Piloto
  { id: "d-start", mode: "driver", title: "Luz verde", hint: "Completa tu primer Gran Premio.", target: 1 },
  { id: "d-points", mode: "driver", title: "En la zona", hint: "Suma puntos en un Gran Premio.", target: 1 },
  { id: "d-podium", mode: "driver", title: "El cajón", hint: "Sube al podio.", target: 1 },
  { id: "d-win", mode: "driver", title: "Primera victoria", hint: "Gana un Gran Premio.", target: 1 },
  { id: "d-wins5", mode: "driver", title: "Habitué", hint: "Gana 5 Grandes Premios en tu carrera.", target: 5 },
  { id: "d-wins15", mode: "driver", title: "Cazador", hint: "Gana 15 Grandes Premios.", target: 15 },
  { id: "d-wins40", mode: "driver", title: "Leyenda de domingo", hint: "Gana 40 Grandes Premios.", target: 40, hard: true },
  { id: "d-wins80", mode: "driver", title: "Inmortal", hint: "Gana 80 Grandes Premios.", target: 80, veryHard: true },
  { id: "d-wet", mode: "driver", title: "Hombre de lluvia", hint: "Gana un Gran Premio en mojado.", target: 1 },
  { id: "d-wet3", mode: "driver", title: "Monzón", hint: "Gana 3 Grandes Premios en mojado.", target: 3, hard: true },
  { id: "d-reserve-win", mode: "driver", title: "Desde el muro", hint: "Gana un GP entrando como reserva.", target: 1, hard: true },
  { id: "d-double", mode: "driver", title: "Dos de dos", hint: "Gana dos Grandes Premios seguidos.", target: 2 },
  { id: "d-hat", mode: "driver", title: "Racha sagrada", hint: "Gana tres Grandes Premios seguidos.", target: 3, hard: true },
  { id: "d-streak5", mode: "driver", title: "Cinco de oro", hint: "Gana cinco Grandes Premios seguidos.", target: 5, veryHard: true },
  { id: "d-seat", mode: "driver", title: "El asiento", hint: "Pasa de reserva a titular.", target: 1 },
  { id: "d-wdc", mode: "driver", title: "Campeón del mundo", hint: "Gana el mundial de pilotos.", target: 1 },
  { id: "d-wdc3", mode: "driver", title: "Tres coronas", hint: "Gana 3 mundiales de pilotos.", target: 3, hard: true },
  { id: "d-wdc5", mode: "driver", title: "Pentacampeón", hint: "Gana 5 mundiales de pilotos.", target: 5, veryHard: true },
  { id: "d-wdc7", mode: "driver", title: "Siete cielos", hint: "Gana 7 mundiales de pilotos.", target: 7, veryHard: true },
  { id: "d-young", mode: "driver", title: "Prodigio", hint: "Gana el mundial con 22 años o menos.", target: 1, hard: true },
  { id: "d-old", mode: "driver", title: "Veterano de oro", hint: "Gana el mundial con 35 años o más.", target: 1, hard: true },
  { id: "d-season8", mode: "driver", title: "Dominio", hint: "Gana 8 o más GPs en una misma temporada.", target: 8, hard: true },
  { id: "d-season15", mode: "driver", title: "Aplanadora", hint: "Gana 15 o más GPs en una misma temporada.", target: 15, veryHard: true },
  { id: "d-perfect", mode: "driver", title: "Temporada perfecta", hint: "Gana todos los GPs de una temporada de 16 o más.", target: 1, veryHard: true },
  { id: "d-underdog", mode: "driver", title: "Coche prestado", hint: "Gana un GP con un coche de ritmo menor a 75.", target: 1, hard: true },
  { id: "d-underdog-wdc", mode: "driver", title: "Milagro", hint: "Gana el WDC con un equipo 5º o peor en constructores.", target: 1, veryHard: true },
  { id: "d-seasons10", mode: "driver", title: "Una década", hint: "Completa 10 temporadas como piloto.", target: 10 },
  { id: "d-seasons20", mode: "driver", title: "Veinte inviernos al volante", hint: "Completa 20 temporadas como piloto.", target: 20, hard: true },
  { id: "d-podiums20", mode: "driver", title: "Fiel al cajón", hint: "Suma 20 podios en tu carrera.", target: 20 },
  { id: "d-podiums50", mode: "driver", title: "El cajón es casa", hint: "Suma 50 podios en tu carrera.", target: 50, hard: true },
  { id: "d-free", mode: "driver", title: "Agente", hint: "Termina una temporada como agente libre.", target: 1 },
  { id: "d-points-season", mode: "driver", title: "Cosecha", hint: "Suma 200 puntos en una temporada.", target: 200 },
  { id: "d-points400", mode: "driver", title: "Cosecha histórica", hint: "Suma 400 puntos en una temporada.", target: 400, hard: true },
  { id: "d-clean-driver", mode: "driver", title: "Sin una raya", hint: "Termina una temporada de 16+ GP sin un DNF.", target: 1, hard: true },
  { id: "d-two-decades", mode: "driver", title: "Dos décadas", hint: "Gana un mundial en dos décadas distintas.", target: 2, veryHard: true },
  { id: "d-comeback", mode: "driver", title: "Renacimiento", hint: "Gana el WDC un año después de terminar 10º o peor.", target: 1, hard: true },

  // —— Mánager
  { id: "m-wcc", mode: "manager", title: "Constructores", hint: "Gana el mundial de constructores.", target: 1 },
  { id: "m-wcc3", mode: "manager", title: "Dinastía", hint: "Gana 3 mundiales de constructores.", target: 3 },
  { id: "m-wcc5", mode: "manager", title: "Imperio", hint: "Gana 5 mundiales de constructores.", target: 5, hard: true },
  { id: "m-wcc8", mode: "manager", title: "Hegemonía", hint: "Gana 8 mundiales de constructores.", target: 8, veryHard: true },
  { id: "m-wdc", mode: "manager", title: "Tu campeón", hint: "Un piloto de tu muro gana el mundial.", target: 1 },
  { id: "m-double", mode: "manager", title: "Doblete", hint: "Gana constructores y pilotos el mismo año.", target: 1 },
  { id: "m-double3", mode: "manager", title: "Tres dobletes", hint: "Gana el doblete WCC+WDC en 3 temporadas.", target: 3, hard: true },
  { id: "m-custom", mode: "manager", title: "De la nada", hint: "Gana el WCC con una escudería creada por ti.", target: 1, hard: true },
  { id: "m-custom-wdc", mode: "manager", title: "Corona propia", hint: "Gana el WDC con una escudería creada por ti.", target: 1, hard: true },
  { id: "m-last-first", mode: "manager", title: "Del fondo al oro", hint: "Gana el WCC un año después de terminar último.", target: 1, hard: true },
  { id: "m-budget", mode: "manager", title: "Caja fuerte", hint: "Termina un año con más de 200 M€ en caja.", target: 200 },
  { id: "m-budget400", mode: "manager", title: "Fortuna", hint: "Termina un año con más de 400 M€ en caja.", target: 400, hard: true },
  { id: "m-car92", mode: "manager", title: "Cohete", hint: "Lleva el coche a un ritmo de 92 o más.", target: 92 },
  { id: "m-car98", mode: "manager", title: "Misil", hint: "Lleva el coche a un ritmo de 98 o más.", target: 98, veryHard: true },
  { id: "m-factory", mode: "manager", title: "Obra maestra", hint: "Sube la fábrica a 10.", target: 10 },
  { id: "m-star", mode: "manager", title: "Galáctico", hint: "Ten en plantilla a un piloto de 92 OVR o más.", target: 92 },
  { id: "m-star96", mode: "manager", title: "Fenómeno", hint: "Ten en plantilla a un piloto de 96 OVR o más.", target: 96, hard: true },
  { id: "m-1-2", mode: "manager", title: "Uno-dos", hint: "Termina un GP con tus dos asientos en 1º y 2º.", target: 1 },
  { id: "m-12-season", mode: "manager", title: "Domingos gemelos", hint: "Logra 5 uno-dos en una misma temporada.", target: 5, veryHard: true },
  { id: "m-perfect-12", mode: "manager", title: "Pared roja", hint: "Uno-dos en todos los GPs de una temporada de 16 o más.", target: 1, veryHard: true },
  { id: "m-streak4", mode: "manager", title: "Racha de muro", hint: "Gana 4 Grandes Premios seguidos como equipo.", target: 4, hard: true },
  { id: "m-streak8", mode: "manager", title: "Racha imposible", hint: "Gana 8 Grandes Premios seguidos como equipo.", target: 8, veryHard: true },
  { id: "m-midfield", mode: "manager", title: "Bala perdida", hint: "Gana un GP con un coche de ritmo menor a 80.", target: 1 },
  { id: "m-seasons10", mode: "manager", title: "Diez inviernos", hint: "Dirige 10 temporadas (con muro).", target: 10 },
  { id: "m-seasons20", mode: "manager", title: "Hombre de paddock", hint: "Dirige 20 temporadas.", target: 20, hard: true },
  { id: "m-seasons30", mode: "manager", title: "Patriarca", hint: "Dirige 30 temporadas.", target: 30, hard: true },
  { id: "m-titles8", mode: "manager", title: "Armero", hint: "Suma 8 títulos combinados (WCC + WDC de tus pilotos).", target: 8, hard: true },
  { id: "m-titles15", mode: "manager", title: "Arsenal", hint: "Suma 15 títulos combinados (WCC + WDC).", target: 15, veryHard: true },
  { id: "m-challenge", mode: "manager", title: "Proyecto difícil", hint: "Dirige 5 años una escudería de reto 5.", target: 5 },
  { id: "m-challenge-wcc", mode: "manager", title: "Del barro al oro", hint: "Gana el WCC con una escudería de reto 5.", target: 1, veryHard: true },
  { id: "m-free", mode: "manager", title: "Te llamaron", hint: "Acepta un muro partiendo como mánager libre.", target: 1 },
  { id: "m-clean", mode: "manager", title: "Domingo entero", hint: "Una temporada sin DNF de tus dos titulares.", target: 1 },
  { id: "m-clean3", mode: "manager", title: "Tres domingos enteros", hint: "Tres temporadas sin DNF de tus titulares.", target: 3, hard: true },
  { id: "m-wins-season", mode: "manager", title: "Aplastamiento", hint: "Gana 10 GPs en una misma temporada como equipo.", target: 10, hard: true },
  { id: "m-wins18", mode: "manager", title: "Barrida", hint: "Gana 18 GPs en una misma temporada como equipo.", target: 18, veryHard: true },

  // —— Espectador
  { id: "s-1", mode: "spectator", title: "Primera butaca", hint: "Simula 1 temporada.", target: 1 },
  { id: "s-3", mode: "spectator", title: "Tres mundiales", hint: "Simula 3 temporadas.", target: 3 },
  { id: "s-5", mode: "spectator", title: "Cinco años de paddock", hint: "Simula 5 temporadas.", target: 5 },
  { id: "s-10", mode: "spectator", title: "Una década de grada", hint: "Simula 10 temporadas.", target: 10 },
  { id: "s-15", mode: "spectator", title: "Quince citas", hint: "Simula 15 temporadas.", target: 15 },
  { id: "s-20", mode: "spectator", title: "Veinte inviernos", hint: "Simula 20 temporadas.", target: 20 },
  { id: "s-30", mode: "spectator", title: "Treinta mundiales", hint: "Simula 30 temporadas.", target: 30, hard: true },
  { id: "s-40", mode: "spectator", title: "Cuarenta", hint: "Simula 40 temporadas.", target: 40, hard: true },
  { id: "s-50", mode: "spectator", title: "Medio siglo", hint: "Simula 50 temporadas.", target: 50, hard: true },
  { id: "s-80", mode: "spectator", title: "Crónica viva", hint: "Simula 80 temporadas.", target: 80, hard: true },
  { id: "s-100", mode: "spectator", title: "Siglo de crónica", hint: "Simula 100 temporadas.", target: 100, veryHard: true },
  { id: "s-200", mode: "spectator", title: "Archivo vivo", hint: "Simula 200 temporadas.", target: 200, veryHard: true },
  { id: "s-dynasty4", mode: "spectator", title: "Tetracampeón seguido", hint: "Presencia 4 mundiales de pilotos seguidos del mismo piloto.", target: 4, hard: true },
  { id: "s-wcc-dynasty", mode: "spectator", title: "Fábrica eterna", hint: "Presencia 4 mundiales de constructores seguidos del mismo equipo.", target: 4, hard: true },
  { id: "s-underdog-champ", mode: "spectator", title: "Desde el fondo", hint: "Un equipo último un año gana el WDC al siguiente.", target: 1, hard: true },
  { id: "s-newcomer-wcc", mode: "spectator", title: "El recién llegado", hint: "Una escudería que no era de la parrilla original gana el WCC.", target: 1, hard: true },
  { id: "s-close", mode: "spectator", title: "Foto finish", hint: "Un mundial de pilotos se decide por 5 puntos o menos.", target: 1, hard: true },
  { id: "s-deadheat", mode: "spectator", title: "Un punto", hint: "Un mundial de pilotos se decide por 1 punto o menos.", target: 1, veryHard: true },
  { id: "s-wet8", mode: "spectator", title: "Año anfibio", hint: "Una temporada con 8 o más GPs en mojado.", target: 8, hard: true },
  { id: "s-champs10", mode: "spectator", title: "Diez reyes", hint: "Presencia 10 campeones de pilotos distintos.", target: 10, hard: true },
  { id: "s-wcc10", mode: "spectator", title: "Diez coronas", hint: "Presencia 10 campeones de constructores distintos.", target: 10, hard: true },
  { id: "s-winners15", mode: "spectator", title: "Parrilla abierta", hint: "15 escuderías distintas ganan al menos un GP.", target: 15, hard: true },
  { id: "s-rookie", mode: "spectator", title: "Debut de leyenda", hint: "Un piloto generado gana el WDC en su primera temporada.", target: 1, veryHard: true },
];

export type UnlockRecord = {
  id: string;
  at: number;
  year?: number;
};

type UnlockStore = {
  unlocked: UnlockRecord[];
};

function readStore(): UnlockStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { unlocked: [] };
    const parsed = JSON.parse(raw) as UnlockStore;
    if (!parsed || !Array.isArray(parsed.unlocked)) return { unlocked: [] };
    return parsed;
  } catch {
    return { unlocked: [] };
  }
}

function writeStore(store: UnlockStore) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

export function loadUnlocked(): UnlockRecord[] {
  return readStore().unlocked;
}

export function isUnlocked(id: string, unlocked = loadUnlocked()) {
  return unlocked.some((u) => u.id === id);
}

function sanitizeLog(l: SeasonLog | null | undefined): SeasonLog | null {
  if (!l || typeof l !== "object") return null;
  const races = Array.isArray(l.races) ? l.races : [];
  return {
    ...l,
    year: Number(l.year) || 0,
    calendar: Array.isArray(l.calendar) ? l.calendar : [],
    races: races
      .filter((r) => r && typeof r === "object")
      .map((r) => ({ ...r, rows: Array.isArray(r.rows) ? r.rows : [] })),
    wdc: Array.isArray(l.wdc) ? l.wdc : [],
    wcc: Array.isArray(l.wcc) ? l.wcc : [],
  };
}

function logsOf(w: GameWorld): SeasonLog[] {
  const out = [...(w.archive ?? [])];
  if (w.seasonLog && !out.some((a) => a && a.year === w.seasonLog!.year)) out.push(w.seasonLog);
  return out
    .map((l) => sanitizeLog(l))
    .filter((l): l is SeasonLog => l != null && Number.isFinite(l.year));
}

function currentMode(w: GameWorld): AchievementMode | null {
  if (isDriverMode(w)) return "driver";
  if (isSpectator(w)) return "spectator";
  if (isManaging(w) || w.managerFree) return "manager";
  return null;
}

export type AchievementProgress = {
  def: AchievementDef;
  value: number;
  unlocked: boolean;
  unlockedAt?: number;
  unlockedYear?: number;
};

function maxStreak(flags: boolean[]) {
  let best = 0;
  let cur = 0;
  for (const f of flags) {
    if (f) {
      cur += 1;
      if (cur > best) best = cur;
    } else cur = 0;
  }
  return best;
}

function maxSameIdStreak(ids: (string | undefined)[]) {
  let best = 0;
  let cur = 0;
  let last = "";
  for (const id of ids) {
    if (id && id === last) {
      cur += 1;
    } else {
      last = id ?? "";
      cur = id ? 1 : 0;
    }
    if (cur > best) best = cur;
  }
  return best;
}

export function progressFor(w: GameWorld): Record<string, number> {
  const logs = logsOf(w);
  const seasons = logs.length;
  const meId = w.playerDriverId;
  const teamId = w.playerTeamId;
  const hist = w.history ?? [];
  const team = w.teams.find((t) => t.id === teamId);
  const chrono = [...logs].sort((a, b) => a.year - b.year);

  const driverRows = logs.flatMap((l) =>
    l.races.flatMap((r) => r.rows.map((row) => ({ year: l.year, race: r, row, cal: l.calendar }))),
  );
  const mine = meId ? driverRows.filter((x) => x.row.driverId === meId) : [];
  const myWins = mine.filter((x) => !x.row.dnf && x.row.pos === 1);
  const wetWins = myWins.filter((x) => x.race.weather === "wet").length;
  const reserveWins = myWins.filter((x) => x.row.substitute).length;
  const myPoints = mine.reduce((s, x) => s + x.row.points, 0);
  const myPodiums = mine.filter((x) => !x.row.dnf && x.row.pos <= 3).length;
  const myStarts = mine.length;
  const streakFlags = mine.map((x) => !x.row.dnf && x.row.pos === 1);
  const winStreak = maxStreak(streakFlags);
  const driverHist = hist.filter((h) => h.role !== "manager");
  const wdcYears = driverHist.filter((h) => h.wdcPos === 1 && h.role !== "free").length;
  const wdcYoung = hist.some((h) => {
    if (h.wdcPos !== 1 || !meId) return false;
    const d = w.drivers.find((x) => x.id === meId);
    return d ? h.year - d.birthYear <= 22 : false;
  });
  const wdcOld = hist.some((h) => {
    if (h.wdcPos !== 1 || !meId) return false;
    const d = w.drivers.find((x) => x.id === meId);
    return d ? h.year - d.birthYear >= 35 : false;
  });
  const season8 = hist.some((h) => (h.wins ?? 0) >= 8);
  const season15 = hist.some((h) => (h.wins ?? 0) >= 15);
  const perfectSeason = driverHist.some((h) => (h.starts ?? 0) >= 16 && h.wins === h.starts);
  const wasReserveThenF1 = hist.some((h) => h.role === "f1") && hist.some((h) => h.role === "reserve");
  const endedFree = hist.some((h) => h.role === "free");
  const underdogWin = myWins.some((x) => {
    const tm = w.teams.find((t) => t.id === x.row.teamId);
    return tm ? carOverall(tm.car) < 75 : false;
  });
  const underdogWdc = driverHist.some((h) => h.wdcPos === 1 && h.wccPos >= 5);
  const cleanDriver = driverHist.some((h) => (h.starts ?? 0) >= 16 && (h.dnfs ?? 0) === 0);
  const wdcDecades = new Set(
    driverHist.filter((h) => h.wdcPos === 1 && h.role !== "free").map((h) => Math.floor(h.year / 10)),
  );
  const comeback = driverHist.some((h, i) => {
    if (h.wdcPos !== 1 || i === 0) return false;
    const prev = driverHist[i - 1];
    return Boolean(prev && (prev.wdcPos ?? 99) >= 10);
  });

  const managingYears = hist.filter((h) => h.role === "manager" || (h.wccPos && h.teamId)).length;
  const wccTitles = hist.filter((h) => h.wccPos === 1).length;
  const teamWdc = hist.filter((h) => h.wdcPos === 1 && h.role === "manager").length;
  const double = hist.some((h) => h.wccPos === 1 && h.wdcPos === 1);
  const doubleCount = hist.filter((h) => h.wccPos === 1 && h.wdcPos === 1).length;
  const lastFirst = hist.some((h, i) => {
    if (h.wccPos !== 1 || i === 0) return false;
    const prev = hist[i - 1]!;
    const n = logs.find((l) => l.year === prev.year)?.wcc.length ?? 0;
    return prev.wccPos >= Math.max(2, n);
  });
  const teamWinsSeason = hist.some((h) => h.wins >= 10);
  const teamWins18 = hist.some((h) => h.wins >= 18);
  const teamRows = teamId ? driverRows.filter((x) => x.row.teamId === teamId) : [];
  const oneTwo = logs.some((l) =>
    l.races.some((r) => {
      const ours = r.rows.filter((row) => row.teamId === teamId && !row.dnf);
      return ours.some((a) => a.pos === 1) && ours.some((a) => a.pos === 2);
    }),
  );
  const oneTwoSeason = teamId
    ? Math.max(
        0,
        ...logs.map((l) =>
          l.races.filter((r) => {
            const ours = r.rows.filter((row) => row.teamId === teamId && !row.dnf);
            return ours.some((a) => a.pos === 1) && ours.some((a) => a.pos === 2);
          }).length,
        ),
        0,
      )
    : 0;
  const perfect12 = teamId
    ? logs.some((l) => {
        if (l.races.length < 16) return false;
        return l.races.every((r) => {
          const ours = r.rows.filter((row) => row.teamId === teamId && !row.dnf);
          return ours.some((a) => a.pos === 1) && ours.some((a) => a.pos === 2);
        });
      })
    : false;
  const teamStreakFlags = logs.flatMap((l) =>
    l.races.map((r) => r.rows.some((row) => row.teamId === teamId && row.pos === 1 && !row.dnf)),
  );
  const teamStreak = maxStreak(teamStreakFlags);
  const midfieldWin = teamId
    ? logs.some((l) =>
        l.races.some((r) => {
          const win = r.rows.find((row) => row.pos === 1 && row.teamId === teamId && !row.dnf);
          if (!win) return false;
          const tm = w.teams.find((t) => t.id === teamId);
          return tm ? carOverall(tm.car) < 80 : false;
        }),
      )
    : false;
  const cleanSeasons = teamId
    ? logs.filter((l) => {
        const ours = l.races.flatMap((r) => r.rows.filter((row) => row.teamId === teamId));
        const titularDnfs = ours.filter((row) => row.dnf && !row.substitute);
        return ours.length > 0 && titularDnfs.length === 0;
      }).length
    : 0;
  const starScore = teamId
    ? Math.max(
        0,
        ...w.drivers
          .filter((d) => d.teamId === teamId && (d.status === "f1" || d.status === "reserve"))
          .map((d) => overall(d)),
        0,
      )
    : 0;
  const challengeYears = team ? hist.filter((h) => h.teamId === team.id && team.challenge === 5).length : 0;
  const challengeWcc = Boolean(team && team.challenge === 5 && hist.some((h) => h.wccPos === 1 && h.teamId === team.id));
  const titles = w.titlesWcc + w.titlesWdc;
  const car = team ? carOverall(team.car) : 0;
  const factory = team ? team.factory : 0;
  const budget = team ? team.budget : 0;
  const customWcc = Boolean(w.customTeam && hist.some((h) => h.wccPos === 1 && h.teamId === teamId));
  const customWdc = Boolean(w.customTeam && hist.some((h) => h.wdcPos === 1 && h.role === "manager"));
  const fromFree = Boolean(
    w.exDriver || (w.lastJobChangeYear && !w.managerFree && hist.some((h) => !h.teamId || h.role === "free")),
  );

  const wdcStreak = maxSameIdStreak(chrono.map((l) => l.wdc[0]?.driverId));
  const wccStreak = maxSameIdStreak(chrono.map((l) => l.wcc[0]?.teamId));
  const underdogChamp = chrono.some((l, i) => {
    if (i === 0) return false;
    const prev = chrono[i - 1]!;
    const lastTeam = prev.wcc[prev.wcc.length - 1]?.teamId;
    return Boolean(lastTeam && l.wdc[0]?.teamId === lastTeam);
  });
  const newcomerWcc = logs.some((l) => {
    const id = l.wcc[0]?.teamId;
    const t = w.teams.find((x) => x.id === id);
    return Boolean(t && t.origin !== "grid");
  });
  const closeWdc = logs.some((l) => l.wdc.length >= 2 && l.wdc[0]!.points - l.wdc[1]!.points <= 5);
  const deadHeat = logs.some((l) => l.wdc.length >= 2 && l.wdc[0]!.points - l.wdc[1]!.points <= 1);
  const wetSeason = Math.max(0, ...logs.map((l) => l.races.filter((r) => r.weather === "wet").length), 0);
  const uniqueWdc = new Set(logs.map((l) => l.wdc[0]?.driverId).filter((id): id is string => Boolean(id))).size;
  const uniqueWcc = new Set(logs.map((l) => l.wcc[0]?.teamId).filter((id): id is string => Boolean(id))).size;
  const uniqueWinners = new Set(
    logs.flatMap((l) =>
      l.races
        .map((r) => r.rows.find((row) => row.pos === 1 && !row.dnf)?.teamId)
        .filter((id): id is string => Boolean(id)),
    ),
  ).size;
  const rookieChamp = chrono.some((l) => {
    const id = l.wdc[0]?.driverId;
    if (!id) return false;
    const d = w.drivers.find((x) => x.id === id);
    if (!d?.generated) return false;
    const prevStarts = chrono
      .filter((x) => x.year < l.year)
      .reduce((s, x) => s + (x.wdc.find((r) => r.driverId === id)?.starts ?? 0), 0);
    return prevStarts === 0;
  });

  const values: Record<string, number> = {
    "d-start": myStarts,
    "d-points": myPoints,
    "d-podium": myPodiums,
    "d-win": myWins.length,
    "d-wins5": myWins.length,
    "d-wins15": myWins.length,
    "d-wins40": myWins.length,
    "d-wins80": myWins.length,
    "d-wet": wetWins,
    "d-wet3": wetWins,
    "d-reserve-win": reserveWins,
    "d-double": winStreak,
    "d-hat": winStreak,
    "d-streak5": winStreak,
    "d-seat": wasReserveThenF1 ? 1 : 0,
    "d-wdc": wdcYears,
    "d-wdc3": wdcYears,
    "d-wdc5": wdcYears,
    "d-wdc7": wdcYears,
    "d-young": wdcYoung ? 1 : 0,
    "d-old": wdcOld ? 1 : 0,
    "d-season8": season8 ? 8 : Math.max(0, ...hist.map((h) => h.wins ?? 0), 0),
    "d-season15": season15 ? 15 : Math.max(0, ...hist.map((h) => h.wins ?? 0), 0),
    "d-perfect": perfectSeason ? 1 : 0,
    "d-underdog": underdogWin ? 1 : 0,
    "d-underdog-wdc": underdogWdc ? 1 : 0,
    "d-seasons10": driverHist.length,
    "d-seasons20": driverHist.length,
    "d-podiums20": myPodiums,
    "d-podiums50": myPodiums,
    "d-free": endedFree ? 1 : 0,
    "d-points-season": Math.max(0, ...hist.map((h) => h.points), 0),
    "d-points400": Math.max(0, ...hist.map((h) => h.points), 0),
    "d-clean-driver": cleanDriver ? 1 : 0,
    "d-two-decades": wdcDecades.size,
    "d-comeback": comeback ? 1 : 0,

    "m-wcc": wccTitles,
    "m-wcc3": wccTitles,
    "m-wcc5": wccTitles,
    "m-wcc8": wccTitles,
    "m-wdc": teamWdc,
    "m-double": double ? 1 : 0,
    "m-double3": doubleCount,
    "m-custom": customWcc ? 1 : 0,
    "m-custom-wdc": customWdc ? 1 : 0,
    "m-last-first": lastFirst ? 1 : 0,
    "m-budget": budget,
    "m-budget400": budget,
    "m-car92": car,
    "m-car98": car,
    "m-factory": factory,
    "m-star": starScore,
    "m-star96": starScore,
    "m-1-2": oneTwo ? 1 : 0,
    "m-12-season": oneTwoSeason,
    "m-perfect-12": perfect12 ? 1 : 0,
    "m-streak4": teamStreak,
    "m-streak8": teamStreak,
    "m-midfield": midfieldWin ? 1 : 0,
    "m-seasons10": managingYears,
    "m-seasons20": managingYears,
    "m-seasons30": managingYears,
    "m-titles8": titles,
    "m-titles15": titles,
    "m-challenge": challengeYears,
    "m-challenge-wcc": challengeWcc ? 1 : 0,
    "m-free": fromFree || (Boolean(w.lastJobChangeYear) && isManaging(w)) ? 1 : 0,
    "m-clean": cleanSeasons > 0 ? 1 : 0,
    "m-clean3": cleanSeasons,
    "m-wins-season": teamWinsSeason ? 10 : Math.max(0, ...hist.map((h) => h.wins), 0),
    "m-wins18": teamWins18 ? 18 : Math.max(0, ...hist.map((h) => h.wins), 0),

    "s-1": seasons,
    "s-3": seasons,
    "s-5": seasons,
    "s-10": seasons,
    "s-15": seasons,
    "s-20": seasons,
    "s-30": seasons,
    "s-40": seasons,
    "s-50": seasons,
    "s-80": seasons,
    "s-100": seasons,
    "s-200": seasons,
    "s-dynasty4": wdcStreak,
    "s-wcc-dynasty": wccStreak,
    "s-underdog-champ": underdogChamp ? 1 : 0,
    "s-newcomer-wcc": newcomerWcc ? 1 : 0,
    "s-close": closeWdc ? 1 : 0,
    "s-deadheat": deadHeat ? 1 : 0,
    "s-wet8": wetSeason,
    "s-champs10": uniqueWdc,
    "s-wcc10": uniqueWcc,
    "s-winners15": uniqueWinners,
    "s-rookie": rookieChamp ? 1 : 0,
  };

  if (teamId) {
    const wdcCount = logs.filter((l) => {
      const champ = l.wdc[0];
      if (!champ) return false;
      return w.drivers.find((d) => d.id === champ.driverId)?.teamId === teamId || champ.teamId === teamId;
    }).length;
    values["m-wdc"] = wdcCount;
    const dbl = logs.filter((l) => l.wcc[0]?.teamId === teamId && l.wdc[0]?.teamId === teamId).length;
    if (dbl) {
      values["m-double"] = 1;
      values["m-double3"] = Math.max(values["m-double3"] ?? 0, dbl);
    }
  }

  void teamRows;
  return values;
}

export function evaluateAchievements(w: GameWorld): { world: GameWorld; unlocked: AchievementDef[] } {
  const mode = currentMode(w);
  let values: Record<string, number> = {};
  try {
    values = progressFor(w);
  } catch {
    values = {};
  }
  const store = readStore();
  const have = new Set(store.unlocked.map((u) => u.id));
  const fresh: AchievementDef[] = [];
  for (const def of ACHIEVEMENTS) {
    if (mode && def.mode !== mode) continue;
    if (have.has(def.id)) continue;
    const v = values[def.id] ?? 0;
    if (v >= def.target) {
      store.unlocked.push({ id: def.id, at: Date.now(), year: w.year });
      have.add(def.id);
      fresh.push(def);
    }
  }
  if (fresh.length) writeStore(store);
  if (!fresh.length) return { world: w, unlocked: [] };
  return {
    world: {
      ...w,
      freshAchievements: [...(w.freshAchievements ?? []), ...fresh.map((f) => f.id)],
    },
    unlocked: fresh,
  };
}

export function clearFreshAchievements(w: GameWorld): GameWorld {
  return { ...w, freshAchievements: [] };
}

export function catalog(mode?: AchievementMode | "all"): AchievementProgress[] {
  const unlocked = loadUnlocked();
  const map = new Map(unlocked.map((u) => [u.id, u]));
  return ACHIEVEMENTS.filter((d) => !mode || mode === "all" || d.mode === mode).map((def) => {
    const rec = map.get(def.id);
    return {
      def,
      value: rec ? def.target : 0,
      unlocked: Boolean(rec),
      unlockedAt: rec?.at,
      unlockedYear: rec?.year,
    };
  });
}

export function careerCatalog(w: GameWorld, mode?: AchievementMode | "all"): AchievementProgress[] {
  const values = progressFor(w);
  const unlocked = loadUnlocked();
  const map = new Map(unlocked.map((u) => [u.id, u]));
  const filter = mode ?? currentMode(w) ?? "all";
  const now = currentMode(w);
  return ACHIEVEMENTS.filter((d) => filter === "all" || d.mode === filter).map((def) => {
    const rec = map.get(def.id);
    const v = values[def.id] ?? 0;
    const earnedHere = now === def.mode && v >= def.target;
    return {
      def,
      value: v,
      unlocked: Boolean(rec) || earnedHere,
      unlockedAt: rec?.at,
      unlockedYear: rec?.year,
    };
  });
}

export const MODE_LABEL: Record<AchievementMode, string> = {
  driver: "Piloto",
  manager: "Mánager",
  spectator: "Espectador",
};
