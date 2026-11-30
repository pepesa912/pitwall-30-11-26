import { useSyncExternalStore } from "react";
import { readPrefs, subscribePrefs } from "./prefs";
import type { Locale } from "./types";

type Dict = Record<string, { es: string; en: string }>;

const D: Dict = {
  "game.tag": { es: "Fórmula 1 · carrera viva", en: "Formula 1 · living career" },
  "game.blurb": {
    es: "Dirige un muro, siéntate en un cockpit o mira el mundial desde el paddock. Equipos y circuitos entran y salen. Tú eliges cómo entrar.",
    en: "Run a pit wall, sit in a cockpit or watch the championship from the paddock. Teams and circuits come and go. You choose how to walk in.",
  },
  "mode.manager": { es: "Modo Team Principal", en: "Team Principal mode" },
  "mode.driver": { es: "Modo Piloto", en: "Driver mode" },
  "mode.spectator": { es: "Modo espectador", en: "Spectator mode" },
  "mode.free": { es: "Team Principal libre", en: "Free agent principal" },
  "mode.manager.short": { es: "Team Principal", en: "Team Principal" },
  "mode.driver.short": { es: "Piloto", en: "Driver" },
  "mode.spectator.short": { es: "Espectador", en: "Spectator" },
  "achievements": { es: "Logros", en: "Achievements" },
  "editor.db": { es: "Editor de base de datos", en: "Database editor" },
  "editor.live": { es: "Editor de partida", en: "Career editor" },
  "settings": { es: "Configuración", en: "Settings" },
  "back": { es: "Atrás", en: "Back" },
  "continue": { es: "Continuar", en: "Continue" },
  "load": { es: "Cargar partida", en: "Load career" },
  "saves.empty": { es: "No hay otras partidas guardadas.", en: "No other saved careers." },
  "saves.slots": { es: "Partidas guardadas", en: "Saved careers" },
  "saves.delete": { es: "Borrar esta partida", en: "Delete this career" },
  "saves.delete.confirm": {
    es: "¿Borrás esta partida? No se puede deshacer.",
    en: "Delete this career? This cannot be undone.",
  },
  "saves.new.confirm": {
    es: "¿Empiezas una partida nueva? La actual queda guardada en su ranura.",
    en: "Start a new career? The current one stays in its slot.",
  },
  "confirm.title": { es: "Confirmar", en: "Confirm" },
  "confirm.ok": { es: "Confirmar", en: "Confirm" },
  "confirm.cancel": { es: "Cancelar", en: "Cancel" },
  "saves.overwrite.confirm": {
    es: "¿Empiezas una partida nueva? Se pierde la actual.",
    en: "Start a new career? The current one will be lost.",
  },
  "menu": { es: "Menú principal", en: "Main menu" },
  "launch.season": { es: "Lanzar temporada", en: "Launch season" },
  "launch.race": { es: "Lanzar carrera", en: "Launch race" },
  "launch.next": { es: "Siguiente carrera", en: "Next race" },
  "launch.review": { es: "Ver cierre", en: "See wrap-up" },
  "lang": { es: "Idioma", en: "Language" },
  "lang.es": { es: "Español", en: "Spanish" },
  "lang.en": { es: "Inglés", en: "English" },
  "diff": { es: "Dificultad", en: "Difficulty" },
  "diff.easy": { es: "Fácil", en: "Easy" },
  "diff.normal": { es: "Normal", en: "Normal" },
  "diff.hard": { es: "Difícil", en: "Hard" },
  "diff.easy.hint": {
    es: "El ritmo de fábrica y entrenamiento actuales. Objetivos más permisivos.",
    en: "Current factory and training pace. More forgiving objectives.",
  },
  "diff.normal.hint": {
    es: "Fábrica y entrenamiento un poco más lentos. El consejo perdona menos.",
    en: "Slightly slower factory and training. The board is less forgiving.",
  },
  "diff.hard.hint": {
    es: "Progreso aún más lento. Tus pilotos rinden un poco peor y abandonan más. Objetivos estrictos.",
    en: "Even slower progress. Your drivers are a touch slower and DNF more. Strict objectives.",
  },
  "pace": { es: "Simulación", en: "Simulation" },
  "pace.season": { es: "Temporada completa", en: "Full season" },
  "pace.race": { es: "Carrera a carrera", en: "Race by race" },
  "pace.season.hint": {
    es: "Simulas todos los grandes premios de una vez y ves el recuento.",
    en: "Simulate every grand prix at once and watch the recap.",
  },
  "pace.race.hint": {
    es: "Simulas un GP, ves la clasificación y los mundiales en vivo, y sigues.",
    en: "Simulate one GP, see the classification and live standings, then continue.",
  },
  "db.edited": { es: "Base editada", en: "Edited database" },
  "db.original": { es: "Base original", en: "Original database" },
  "db.pick": { es: "Base de datos", en: "Database" },
  "db.pick.hint": {
    es: "Elegí la parrilla con la que arranca la partida. Las editadas aparecen con el nombre que les pusiste.",
    en: "Pick the grid this career starts with. Edited packs show the name you gave them.",
  },
  "db.stock": { es: "Por defecto", en: "Built-in" },
  "db.custom": { es: "Editadas", en: "Edited" },
  "db.version": { es: "Versión {v}", en: "Version {v}" },
  "db.year": { es: "Arranca en {y}", en: "Starts in {y}" },
  "db.historical": { es: "Transiciones reales", en: "Real-life transitions" },
  "db.none": { es: "Sin ediciones guardadas.", en: "No edited packs yet." },
  "slot.name": { es: "Nombre de la partida", en: "Career name" },
  "slot.name.hint": {
    es: "Opcional. Así la reconocés en la lista de partidas.",
    en: "Optional. This is how it shows up in the save list.",
  },
  "slot.name.ph": { es: "Ej. Mercedes 2026, Cantera, etc.", en: "e.g. Mercedes 2026, Academy, etc." },
  "tp.name": { es: "Tu nombre", en: "Your name" },
  "tp.name.hint": {
    es: "Opcional. El paddock te conocerá por este nombre.",
    en: "Optional. The paddock will know you by this name.",
  },
  "tp.name.ph": { es: "Nombre y apellido", en: "First and last name" },
  "grid.top8": { es: "Top 8", en: "Top 8" },
  "grid.full": { es: "Ver parrilla", en: "Full grid" },
  "grid.close": { es: "Cerrar parrilla", en: "Collapse grid" },
  "obj.fired": { es: "Despedido", en: "Sacked" },
  "obj.fired.note": {
    es: "El consejo te echa del muro. Al cierre de temporada quedás libre.",
    en: "The board sacks you. You are a free agent when the season closes.",
  },
  "settings.hint": {
    es: "Idioma, dificultad, ritmo, guardado de la partida en curso e importar un archivo.",
    en: "Language, difficulty, pace, saving the current career and importing a file.",
  },
  "save.now": { es: "Guardar partida", en: "Save career" },
  "save.now.hint": {
    es: "La partida se guarda sola. Este botón escribe una copia ahora mismo.",
    en: "The career saves itself. This button writes a copy right now.",
  },
  "save.now.ok": { es: "Partida guardada.", en: "Career saved." },
  "save.now.none": { es: "No hay una partida en curso para guardar.", en: "There is no career to save." },
  "save.delete.current": { es: "Borrar la última partida", en: "Delete the latest career" },
  "save.delete.current.hint": {
    es: "Borra la partida en curso. Las anteriores se borran desde el menú principal.",
    en: "Deletes the career you're in. Older ones are deleted from the main menu.",
  },
  "save.delete.current.confirm": {
    es: "¿Borrar la última partida guardada? No se puede deshacer.",
    en: "Delete the latest saved career? This cannot be undone.",
  },
  "save.delete.current.none": { es: "No hay una partida en curso para borrar.", en: "There is no current career to delete." },
  "live.use": { es: "Usar editor de partida", en: "Use career editor" },
  "live.skip": { es: "No usar", en: "Don't use" },
  "live.hint": {
    es: "Si lo activás, durante la carrera podés abrir el editor y cambiar parrilla, calendario y reglamento sobre la marcha.",
    en: "If enabled, you can open the editor mid-career and change the grid, calendar and rules on the fly.",
  },
  "import": { es: "Importar partida", en: "Import career" },
  "import.ok": { es: "Partida importada.", en: "Career imported." },
  "import.bad": { es: "No se pudo leer ese archivo.", en: "Could not read that file." },
  "export": { es: "Exportar carrera", en: "Export career" },
  "office": { es: "Oficina", en: "Office" },
  "grid": { es: "Parrilla", en: "Grid" },
  "tables": { es: "Tablas", en: "Standings" },
  "news": { es: "Noticias", en: "News" },
  "budget": { es: "Presupuesto", en: "Budget" },
  "morale": { es: "Moral", en: "Morale" },
  "laps": { es: "Vueltas", en: "Laps" },
  "laps.short": { es: "v", en: "L" },
  "obj.primary": { es: "Objetivo principal", en: "Primary objective" },
  "obj.secondary": { es: "Objetivo secundario", en: "Secondary objective" },
  "obj.wcc": { es: "Constructores: {pos} o mejor", en: "Constructors: {pos} or better" },
  "obj.driver": { es: "Mejor piloto: {pos} o mejor", en: "Best driver: {pos} or better" },
  "obj.met": { es: "Cumplido", en: "Met" },
  "obj.forgiven": { es: "Perdonado", en: "Forgiven" },
  "obj.missed": { es: "Fallido", en: "Missed" },
  "obj.board": { es: "El consejo", en: "The board" },
  "obj.misses": { es: "{n} fallo{s} seguido{s}", en: "{n} consecutive miss{s}" },
  "obj.shift.raised": { es: "El consejo sube el listón", en: "The board raises the bar" },
  "obj.shift.eased": { es: "El consejo afloja el objetivo", en: "The board eases the target" },
  "obj.shift.held": { es: "El consejo mantiene el listón", en: "The board holds the line" },
  "reserve.cap": { es: "Hasta dos reservas. Lo normal es una.", en: "Up to two reserves. One is the norm." },
  "skip.end": { es: "Saltar al final", en: "Skip to the end" },
  "next.hub": { es: "Volver al muro", en: "Back to the wall" },
  "next.review": { es: "Cerrar temporada", en: "Close the season" },
  "wdc.live": { es: "Mundial de pilotos en vivo", en: "Live drivers' championship" },
  "wcc.live": { es: "Mundial de constructores en vivo", en: "Live constructors' championship" },
  "race.class": { es: "Clasificación", en: "Classification" },
  "podium": { es: "Podio", en: "Podium" },
  "rules.teams": { es: "Permitir cambios de escuderías", en: "Allow team changes" },
  "rules.cal": { es: "Permitir cambios de circuitos", en: "Allow calendar changes" },
  "rules.teams.hint": {
    es: "Si no está tildado, la parrilla se mantiene como en el año actual.",
    en: "If unchecked, the grid stays as it is this year.",
  },
  "rules.cal.hint": {
    es: "Si no está tildado, el calendario se mantiene como en el año actual.",
    en: "If unchecked, the calendar stays as it is this year.",
  },
  "select.manager.blurb": {
    es: "Toma el muro de una escudería, funda la tuya o empieza libre y espera a que te llamen.",
    en: "Take over a team's wall, found your own, or start free and wait for a call.",
  },
  "create.team": { es: "Crear tu escudería", en: "Create your team" },
  "start.free": { es: "Empezar como libre", en: "Start as a free agent" },
  "take.wall": { es: "Tomar el muro", en: "Take the wall" },
  "start.free.cta": { es: "Empezar libre", en: "Start free" },
  "start.over": { es: "Empezar de cero", en: "Start from scratch" },
  "retired.prev": { es: "Ver carrera anterior", en: "View previous career" },
  "diff.locked": {
    es: "La dificultad de esta carrera ya está fijada. El cambio vale para la próxima partida.",
    en: "This career's difficulty is locked. The change applies to the next one.",
  },
  "saves.continue": { es: "Continuar", en: "Continue" },
  "saves.other": { es: "Otras partidas", en: "Other careers" },
  "saves.load": { es: "Cargar", en: "Load" },
  "saves.active": { es: "En curso", en: "Active" },
  "saves.none": { es: "No hay partidas guardadas.", en: "No saved careers." },
  "menu.home": { es: "Menú", en: "Menu" },
  "obj.title": { es: "Objetivos {year}", en: "{year} objectives" },
  "obj.none": { es: "Sin objetivos este año.", en: "No objectives this year." },
  "obj.streak": { es: "{n} fallo{s} seguido{s}. El consejo pierde paciencia.", en: "{n} consecutive miss{es}. The board is running out of patience." },
  "hero.verstappen": { es: "Verstappen", en: "Verstappen" },
  "hero.norris": { es: "Norris", en: "Norris" },
  "hero.antonelli": { es: "Antonelli", en: "Antonelli" },
  "hero.colapinto": { es: "Colapinto", en: "Colapinto" },
  "pace.locked.season": {
    es: "Esta partida simula la temporada completa.",
    en: "This career simulates the full season.",
  },
  "pace.apply": {
    es: "El ritmo de simulación se aplica a la partida en curso y a las nuevas.",
    en: "Simulation pace applies to the current career and to new ones.",
  },
  "diff.apply": {
    es: "La dificultad se fija al empezar una partida nueva.",
    en: "Difficulty is locked when a new career starts.",
  },
  "seats.morale": { es: "Moral {n}", en: "Morale {n}" },
  "rules.grid": { es: "Parrilla viva", en: "Living grid" },
  "import.pick": { es: "Elegir archivo JSON", en: "Choose JSON file" },
  "saves.count": { es: "{n} partida{s}", en: "{n} career{s}" },
  "mode.free.continue": { es: "Continuar · Team Principal libre {year}", en: "Continue · Free agent principal {year}" },
  "launch.blocked.decision": { es: "Primero la decisión del paddock.", en: "Resolve the paddock call first." },
  "launch.blocked.seats": { es: "Faltan asientos. El mercado cubre emergencias al lanzar.", en: "Seats are empty. The market covers emergencies on launch." },
  "wdc.focus": { es: "Tu mundial", en: "Your championship" },
  "race.focus": { es: "Tu gran premio", en: "Your grand prix" },
  "next.hub.race": { es: "Volver al muro", en: "Back to the wall" },
  "next.race": { es: "Siguiente gran premio", en: "Next grand prix" },
  "sim.live": { es: "En vivo", en: "Live" },
  "factory.decay": {
    es: "Si no programas el invierno, el coche se deteriora. En difícil, el desgaste es mayor.",
    en: "Skip the winter programme and the car decays. Hard mode wears it down more.",
  },
  "factory.skip": { es: "Cerrar sin gastar", en: "Close without spending" },
  "strategy": { es: "Estrategia", en: "Strategy" },
  "strategy.driver": { es: "Tu estilo de piloto", en: "Your driving style" },
  "strategy.team": { es: "Estrategia de muro", en: "Pit-wall strategy" },
  "strategy.aggressive": { es: "Agresivo", en: "Aggressive" },
  "strategy.balanced": { es: "Equilibrado", en: "Balanced" },
  "strategy.conservative": { es: "Conservador", en: "Conservative" },
  "strategy.aggressive.hint": {
    es: "Más potencial de punta. Más abandonos.",
    en: "More pace at the front. More DNFs.",
  },
  "strategy.balanced.hint": {
    es: "La forma actual, balanceada.",
    en: "The current, balanced approach.",
  },
  "strategy.conservative.hint": {
    es: "Menos punta, más consistencia y menos DNF.",
    en: "Less peak pace, more consistency and fewer DNFs.",
  },
  "strategy.extreme": {
    es: "Pasar de un extremo al otro baja un poco ritmo, pista y constancia.",
    en: "Jumping from one extreme to the other nicks pace, racecraft and consistency.",
  },
  "strategy.change": { es: "Podés cambiarla cuando quieras.", en: "You can change it at any time." },
  "lap": { es: "Vuelta", en: "Lap" },
  "skip.race": { es: "Saltar al final de la carrera", en: "Skip to the end of the race" },
  "rules.preset": { es: "Presets de reglamento", en: "Regulation presets" },
  "rules.preset.hint": {
    es: "Atajos para mínimos y máximos. Después podés editar las cantidades a mano.",
    en: "Shortcuts for min and max sizes. You can still edit the numbers by hand.",
  },
  "rules.preset.unlimited": { es: "Ilimitado", en: "Unlimited" },
  "rules.preset.unlimited.hint": {
    es: "Mínimo 1 escudería y 1 circuito. Máximo: todas las del pozo.",
    en: "Minimum 1 team and 1 circuit. Maximum: everything in the pool.",
  },
  "rules.preset.fluid": { es: "Fluido", en: "Fluid" },
  "rules.preset.fluid.hint": {
    es: "6–22 escuderías y 8–36 circuitos.",
    en: "6–22 teams and 8–36 circuits.",
  },
  "rules.preset.flexible": { es: "Flexible", en: "Flexible" },
  "rules.preset.flexible.hint": {
    es: "De 9 a 12 escuderías y 20 a 26 circuitos.",
    en: "9 to 12 teams and 20 to 26 circuits.",
  },
  "rules.preset.strict": { es: "Estricto", en: "Strict" },
  "rules.preset.strict.hint": {
    es: "Por defecto. 10 a 11 escuderías y 22 a 24 circuitos. Tabla de puntos de F1.",
    en: "Default. 10 to 11 teams and 22 to 24 circuits. Standard F1 points.",
  },
  "editor.retire": { es: "Se retira al terminar esta temporada", en: "Retires after this season" },
  "champs.tab": { es: "Campeones", en: "Champions" },
  "champs.wdc": { es: "Campeón de pilotos", en: "Drivers' champion" },
  "champs.wcc": { es: "Campeón de constructores", en: "Constructors' champion" },
  "history.driver": { es: "Como piloto", en: "As a driver" },
  "history.manager": { es: "Como TP", en: "As principal" },
  "skip.sim": { es: "Saltar simulación", en: "Skip simulation" },
  "skip.sim.on": { es: "Saltar", en: "Skip" },
  "skip.sim.off": { es: "Ver animación", en: "Watch recap" },
  "skip.sim.hint": {
    es: "Temporada completa: al simular vas directo al cierre. Carrera a carrera: vas directo al resultado de cada GP, sin vueltas.",
    en: "Full season: simulating jumps to the wrap-up. Race by race: jump to each GP result, no lap ticker.",
  },
  "names.sponsors": { es: "Sponsors en los nombres", en: "Sponsors in team names" },
  "names.sponsors.on": { es: "Mostrar", en: "Show" },
  "names.sponsors.off": { es: "Ocultar", en: "Hide" },
  "names.sponsors.hint": {
    es: "Oracle Red Bull Racing, Mercedes-AMG Petronas, Ferrari HP. Se ve en parrilla, mercado, noticias y tablas.",
    en: "Oracle Red Bull Racing, Mercedes-AMG Petronas, Ferrari HP. Shows on the grid, market, news and tables.",
  },
  "sponsor.offers": { es: "Ofertas de patrocinio", en: "Sponsorship offers" },
  "sponsor.new": { es: "Nuevo acuerdo", en: "New deal" },
  "sponsor.renewal": { es: "Renovación", en: "Renewal" },
  "sponsor.accept": { es: "Aceptar", en: "Accept" },
  "sponsor.reject": { es: "Rechazar", en: "Decline" },
  "sponsor.prefix": { es: "Antes del nombre", en: "Before the name" },
  "sponsor.suffix": { es: "Después del nombre", en: "After the name" },
  "sponsor.recolor": { es: "Quiere pintar el coche de su color", en: "Wants to paint the car in their colour" },
  "sponsor.empty": { es: "No hay ofertas pendientes.", en: "No pending offers." },
  "sponsor.later": { es: "Resolver después", en: "Decide later" },
  "fired.banner": {
    es: "El consejo te echó. Al cierre de temporada quedás libre.",
    en: "The board sacked you. You will be a free agent when the season closes.",
  },
  "dropped.banner": {
    es: "Tu escudería sale de la parrilla. Quedás como agente libre.",
    en: "Your team is off the grid. You are a free agent.",
  },
  "editor.tab.sponsors": { es: "Sponsors", en: "Sponsors" },
  "editor.tab.schedule": { es: "Cambios programados", en: "Scheduled changes" },
  "editor.source": { es: "Base a editar", en: "Database to edit" },
  "editor.name": { es: "Nombre de la edición", en: "Edited pack name" },
  "editor.saveas": { es: "Guardar como nueva", en: "Save as new" },
  "editor.startYear": { es: "Año inicial", en: "Start year" },
  "editor.ages": { es: "Ajustar edades al año", en: "Shift ages to the year" },
  "editor.ages.hint": {
    es: "Si está tildado, los pilotos envejecen o rejuvenecen con el año inicial. Si no, mantienen la edad que ves ahora.",
    en: "If checked, drivers age with the start year. If not, the ages you see stay the same.",
  },
  "schedule.enabled": { es: "Habilitar cambios programados", en: "Enable scheduled changes" },
  "schedule.extra": { es: "Permitir cambios extra en esos años", en: "Allow extra changes in those years" },
  "schedule.extra.hint": {
    es: "Si está tildado, además de lo programado pueden entrar o salir equipos y circuitos al azar. Los programados ocurren igual aunque el reglamento no permita cambios.",
    en: "If checked, random grid and calendar moves can still happen on scripted years. Scheduled events fire even if regulations freeze the grid.",
  },
};

export function localeOf(raw?: string | null): Locale {
  return raw === "en" ? "en" : "es";
}

export function t(key: string, vars?: Record<string, string | number>, locale?: Locale): string {
  const loc = locale ?? localeOf(readPrefs().locale);
  const entry = D[key];
  let s = entry ? entry[loc] : key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.replaceAll(`{${k}}`, String(v));
    }
  }
  return s;
}

export function useLocale(): Locale {
  return useSyncExternalStore(
    subscribePrefs,
    () => localeOf(readPrefs().locale),
    () => "es" as Locale,
  );
}

export function useT() {
  const locale = useLocale();
  return (key: string, vars?: Record<string, string | number>) => t(key, vars, locale);
}

export function posWord(n: number, locale: Locale = "es"): string {
  if (locale === "en") {
    const v = n % 100;
    if (v >= 11 && v <= 13) return `${n}th`;
    if (n % 10 === 1) return `${n}st`;
    if (n % 10 === 2) return `${n}nd`;
    if (n % 10 === 3) return `${n}rd`;
    return `${n}th`;
  }
  return `${n}º`;
}
