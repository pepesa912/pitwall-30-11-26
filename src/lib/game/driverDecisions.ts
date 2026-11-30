import { age, clamp, overall, teamDrivers } from "./format";
import type { Rng } from "./rng";
import type { Decision, Driver, GameWorld, NewsItem } from "./types";

function news(year: number, text: string, tone: NewsItem["tone"], rng: Rng): NewsItem {
  return { id: `n-${year}-${rng.int(1000, 999999)}`, year, text, tone, kind: "decision" };
}

const NEWS_CAP = 400;

type DriverEffect = {
  pace?: number;
  racecraft?: number;
  wet?: number;
  consistency?: number;
  development?: number;
  morale?: number;
  reputation?: number;
  salaryDemand?: number;
  teammateMorale?: number;
  teamMorale?: number;
  text: string;
  tone: NewsItem["tone"];
};

function patchMe(d: Driver, e: DriverEffect): Driver {
  return {
    ...d,
    pace: clamp(d.pace + (e.pace ?? 0)),
    racecraft: clamp(d.racecraft + (e.racecraft ?? 0)),
    wet: clamp(d.wet + (e.wet ?? 0)),
    consistency: clamp(d.consistency + (e.consistency ?? 0)),
    development: clamp(d.development + (e.development ?? 0)),
    morale: clamp(d.morale + (e.morale ?? 0), 20, 99),
    reputation: clamp(d.reputation + (e.reputation ?? 0), 20, 99),
    salaryDemand: Math.max(0.3, Math.round((d.salaryDemand + (e.salaryDemand ?? 0)) * 10) / 10),
  };
}

export function applyDriverEffect(w: GameWorld, e: DriverEffect, rng: Rng): GameWorld {
  const meId = w.playerDriverId;
  if (!meId) {
    return { ...w, news: [{ ...news(w.year, e.text, e.tone, rng) }, ...w.news].slice(0, NEWS_CAP) };
  }
  const me = w.drivers.find((d) => d.id === meId);
  const teammate = me?.teamId
    ? teamDrivers(w.drivers, me.teamId).find((d) => d.id !== meId)
    : undefined;
  const drivers = w.drivers.map((d) => {
    if (d.id === meId) return patchMe(d, e);
    if (teammate && d.id === teammate.id && e.teammateMorale) {
      return { ...d, morale: clamp(d.morale + e.teammateMorale, 20, 99) };
    }
    return d;
  });
  const teams = e.teamMorale && me?.teamId
    ? w.teams.map((t) => (t.id === me.teamId ? { ...t, morale: clamp(t.morale + e.teamMorale!, 20, 99) } : t))
    : w.teams;
  return {
    ...w,
    drivers,
    teams,
    news: [news(w.year, e.text, e.tone, rng), ...w.news].slice(0, NEWS_CAP),
  };
}

const DRIVER_IDS = new Set([
  "d_media",
  "d_gym",
  "d_sim",
  "d_radio",
  "d_sponsor",
  "d_engineer",
  "d_helmet",
  "d_night",
  "d_mental",
  "d_weight",
  "d_rival",
  "d_charity",
  "d_family",
  "d_union",
  "d_social",
  "d_setup",
  "d_wet",
  "d_stream",
  "d_fitness",
  "d_teammate",
  "d_press",
  "d_coach",
]);

export function isDriverDecisionId(id: string) {
  return DRIVER_IDS.has(id);
}

export function makeDriverDecision(w: GameWorld, rng: Rng, exclude: string[] = []): Decision {
  const me = w.drivers.find((d) => d.id === w.playerDriverId);
  const team = me?.teamId ? w.teams.find((t) => t.id === me.teamId) : undefined;
  const mate = me?.teamId ? teamDrivers(w.drivers, me.teamId).find((d) => d.id !== me.id) : undefined;
  const a = me ? age(me, w.year) : 18;
  const role = me?.status === "reserve" ? "reserva" : "titular";
  const pool: Decision[] = [
    {
      id: "d_media",
      title: "Micro abierto",
      body: mate
        ? `Un periodista te pide que compares tu ritmo con el de ${mate.name}. El muro escucha. ${team?.name ?? "El equipo"} no quiere ruido.`
        : "La prensa quiere una frase sobre el coche. El muro prefiere silencio.",
      options: [
        { id: "a", label: "Elogiar al compañero", detail: "Paz en el box. Poco titular.", hint: "Moral+ / reputación leve" },
        { id: "b", label: "Decir la verdad", detail: "Si eres más rápido, se nota. El vestuario también.", hint: "Azar" },
        { id: "c", label: "Cerrar el micro", detail: "Nadie se quema. Nadie se acuerda.", hint: "Neutro" },
      ],
    },
    {
      id: "d_gym",
      title: "Gimnasio de invierno",
      body: `El preparador quiere un bloque extra de fuerza. Tienes ${a} años y el cuello ya pide vacaciones.`,
      options: [
        { id: "a", label: "Bloque completo", detail: "Cuello de hierro. Pierdes sim y descanso.", hint: "Ritmo+ / moral−" },
        { id: "b", label: "Trabajo contenido", detail: "El compromiso de siempre.", hint: "Leve+" },
        { id: "c", label: "Recuperar", detail: "Llegas entero. El gym espera.", hint: "Moral+" },
      ],
    },
    {
      id: "d_sim",
      title: "Horas de simulador",
      body: `${team?.name ?? "El muro"} te ofrece noches de sim hasta Melbourne. Los ojos ya pican.`,
      options: [
        { id: "a", label: "Dormir en el sim", detail: "Correlación de oro. El cuerpo se queja.", hint: "Pista+ / moral−" },
        { id: "b", label: "Turnos normales", detail: "Datos suficientes. Duermes.", hint: "Leve" },
        { id: "c", label: "Pista real", hint: "Ritmo+ / menos dato", detail: "Pides un test en circuito. Menos correlación, más feeling." },
      ],
    },
    {
      id: "d_radio",
      title: "Radio caliente",
      body: "En el último test soltaste una frase fea por radio. El clip ya está en todos lados.",
      options: [
        { id: "a", label: "Pedir perdón", detail: "El paddock agradece. Quedas blando para algunos.", hint: "Reputación mixta" },
        { id: "b", label: "Explicar el contexto", detail: "Mitad entiende, mitad no.", hint: "Leve" },
        { id: "c", label: "Doblar la apuesta", detail: "La afición se parte. El muro se tensa.", hint: "Azar reputación" },
      ],
    },
    {
      id: "d_sponsor",
      title: "Gira de patrocinadores",
      body: "Marketing quiere tres cenas y un karting con clientes. El preparador quiere que duermas.",
      options: [
        { id: "a", label: "Hacer la gira", detail: "El equipo cobra. Tú llegas justo.", hint: "Reputación+ / ritmo−" },
        { id: "b", label: "Solo el karting", detail: "Compromiso. Una noche, no tres.", hint: "Leve" },
        { id: "c", label: "Entrenar", detail: "El muro se queja. El cuerpo no.", hint: "Ritmo+" },
      ],
    },
    {
      id: "d_engineer",
      title: "Ingeniero de pista",
      body: "Tu ingeniero de carrera está quemado. Hay uno más joven que habla tu idioma. Cambiar duele las primeras citas.",
      options: [
        { id: "a", label: "Cambiar", detail: "Feeling nuevo. Ventana de adaptación.", hint: "Pista+ / consistencia−" },
        { id: "b", label: "Sumar un asistente", detail: "El de siempre se queda. Hay refuerzo.", hint: "Leve+" },
        { id: "c", label: "Seguir", detail: "Conoces cada silencio en radio.", hint: "Consistencia+" },
      ],
    },
    {
      id: "d_helmet",
      title: "Casco de temporada",
      body: "Un sponsor quiere su logo enorme en el casco. El diseño que te gusta no deja sitio.",
      options: [
        { id: "a", label: "Logo enorme", detail: "Cheque. El casco parece un anuncio.", hint: "Caja personal / reputación−" },
        { id: "b", label: "Diseño mixto", detail: "Se ve tu trazo. Se ve su marca.", hint: "Leve" },
        { id: "c", label: "Tu diseño", detail: "El casco es tuyo. El sponsor se enfada.", hint: "Moral+" },
      ],
    },
    {
      id: "d_night",
      title: "Noche en Mónaco",
      body: "Un amigo organiza una cena larga la víspera de un test. La prensa ya tiene mesa en el mismo restaurante.",
      options: [
        { id: "a", label: "Ir y que se note", detail: "Titular. El muro toma nota.", hint: "Reputación− / moral+" },
        { id: "b", label: "Una hora y a casa", detail: "Se cena. Se duerme.", hint: "Leve" },
        { id: "c", label: "Quedarte", detail: "El test sale limpio. La mesa, vacía.", hint: "Consistencia+" },
      ],
    },
    {
      id: "d_mental",
      title: "Coach mental",
      body: "Un excampeón te ofrece un programa de foco. Caro. El vestuario lo verá como debilidad o como oficio, según el día.",
      options: [
        { id: "a", label: "Ficharlo", detail: "Cabeza más fría. El ego del box comenta.", hint: "Consistencia+ / reputación mixta" },
        { id: "b", label: "Sesiones puntuales", detail: "Sin titular. Sin milagros.", hint: "Leve+" },
        { id: "c", label: "Tú solo", detail: "Nadie pregunta. Nadie ayuda.", hint: "Moral+" },
      ],
    },
    {
      id: "d_weight",
      title: "Kilos de más",
      body: "El coche de callejeras pide 2 kilos menos. El nutricionista tiene un plan feo.",
      options: [
        { id: "a", label: "Cortar ya", detail: "Más ligero. Más irascible.", hint: "Ritmo calle+ / moral−" },
        { id: "b", label: "Plan de seis semanas", detail: "Llegas fino a Mónaco, no mañana.", hint: "Leve+" },
        { id: "c", label: "Mantener", detail: "Fuerza y cuello. El crono en callejeras, no.", hint: "Consistencia+" },
      ],
    },
    {
      id: "d_rival",
      title: "Guerra de declaraciones",
      body: "Un rival de la parrilla te señaló en prensa. El paddock espera tu respuesta.",
      options: [
        { id: "a", label: "Devolver el golpe", detail: "La afición se enciende. El muro, también.", hint: "Reputación+ / moral rival" },
        { id: "b", label: "Sonreír y pasar", detail: "Quedas por encima. Poco clip.", hint: "Reputación leve" },
        { id: "c", label: "Hablar en pista", detail: "El crono responde. Si no, quedas mudo.", hint: "Azar ritmo" },
      ],
    },
    {
      id: "d_charity",
      title: "Karting benéfico",
      body: "Una fundación pide que corras un festival de karts. Es la misma semana del shakedown.",
      options: [
        { id: "a", label: "Correr el festival", detail: "Imagen limpia. Pierdes un día de test.", hint: "Reputación+ / ritmo−" },
        { id: "b", label: "Aparecer y firmar", detail: "Se te ve. No te gastas.", hint: "Leve+" },
        { id: "c", label: "Donar y entrenar", detail: "El cheque llega. Tú no.", hint: "Ritmo+" },
      ],
    },
    {
      id: "d_family",
      title: "Casa o fábrica",
      body: "Hay un test opcional el mismo fin de semana que una fecha familiar que no se mueve.",
      options: [
        { id: "a", label: "Ir al test", detail: "El muro aplaude. Casa, no.", hint: "Ritmo+ / moral−" },
        { id: "b", label: "Medio test", detail: "Vuelas de ida y vuelta. Nadie queda contento del todo.", hint: "Leve" },
        { id: "c", label: "Quedarte", detail: "Llegas entero de cabeza. El dato, no.", hint: "Moral+" },
      ],
    },
    {
      id: "d_union",
      title: "Voto de pilotos",
      body: "La asociación quiere un recorte de fines de semana sprint. Tu voto pesa más de lo que parece.",
      options: [
        { id: "a", label: "Recortar sprints", detail: "Menos desgaste. Menos espectáculo. El muro no cobra extra.", hint: "Moral+ / reputación mixta" },
        { id: "b", label: "Mantener el formato", detail: "Más riesgo, más minutos en tele.", hint: "Reputación+" },
        { id: "c", label: "Abstenerte", detail: "Nadie te señala. Nadie te debe nada.", hint: "Neutro" },
      ],
    },
    {
      id: "d_social",
      title: "Clip viral",
      body: "Un vídeo tuyo del gym se sale de madre. Marcas quieren subirse. El preparador prefiere que no conviertas el gym en plató.",
      options: [
        { id: "a", label: "Exprimirlo", detail: "Marca personal arriba. El box rueda los ojos.", hint: "Reputación+ / moral equipo−" },
        { id: "b", label: "Una colaboración", detail: "Un post. Se acaba.", hint: "Leve+" },
        { id: "c", label: "Borrar y entrenar", detail: "El clip muere. El cuello, no.", hint: "Ritmo+" },
      ],
    },
    {
      id: "d_setup",
      title: "El setup que quieres",
      body: "El simulador dice una cosa. Tus manos dicen otra. El ingeniero no quiere tocar el mapa de Melbourne.",
      options: [
        { id: "a", label: "Imponer tu setup", detail: "Si calza, eres un genio. Si no, el invierno se cae.", hint: "Azar ritmo" },
        { id: "b", label: "Mitad y mitad", detail: "El compromiso de siempre.", hint: "Leve+" },
        { id: "c", label: "Hacerle caso", detail: "El dato manda. Tú te adaptas.", hint: "Consistencia+" },
      ],
    },
    {
      id: "d_wet",
      title: "Campus de lluvia",
      body: "Hay un circuito cerrado y mojado una semana. Cuesta descanso y un favor al muro.",
      options: [
        { id: "a", label: "Ir a mojarte", detail: "Manos de lluvia. Pierdes seco.", hint: "Lluvia++ / ritmo−" },
        { id: "b", label: "Simulador mojado", detail: "Barato, menos real.", hint: "Lluvia leve" },
        { id: "c", label: "Seco primero", detail: "El mundial se gana en seco… casi siempre.", hint: "Ritmo+" },
      ],
    },
    {
      id: "d_stream",
      title: "Stream de sim racing",
      body: "Una plataforma te ofrece noches de sim en directo. Dinero y fans. El muro odia que se vea tu estilo.",
      options: [
        { id: "a", label: "Streamear", detail: "Marca y riesgo de copiar líneas.", hint: "Reputación+ / riesgo" },
        { id: "b", label: "Solo privados", detail: "Ruedas. Nadie mira.", hint: "Pista leve" },
        { id: "c", label: "Cerrar el sim", detail: "El estilo se queda en el camión.", hint: "Moral equipo+" },
      ],
    },
    {
      id: "d_fitness",
      title: "Campus de altura",
      body: "Hay un campamento en sierra. Tres semanas. Vuelves con pulmones o con tendinitis.",
      options: [
        { id: "a", label: "Subir a la sierra", detail: "Fondo de campeón. Riesgo de carga.", hint: "Ritmo+ / azar" },
        { id: "b", label: "Dos semanas", detail: "El compromiso.", hint: "Leve+" },
        { id: "c", label: "Mar a nivel", detail: "Sin milagros. Sin tendón quejoso.", hint: "Consistencia+" },
      ],
    },
    {
      id: "d_teammate",
      title: mate ? `Número 1 frente a ${mate.name.split(" ").slice(-1)[0]}` : "Jerarquía en el box",
      body: mate
        ? `${mate.name} rinde ${overall(mate) >= (me ? overall(me) : 80) ? "a tu altura o por encima" : "un peldaño por debajo"}. El muro pregunta si aceptas órdenes claras.`
        : "El muro quiere definir si el coche gira alrededor de ti.",
      options: [
        { id: "a", label: "Pedir el paquete", detail: "Tú primero. El otro lado del box se enfría.", hint: "Moral+ / compañero−" },
        { id: "b", label: "Igualdad", detail: "Paz. Menos filo el sábado.", hint: "Moral equipo+" },
        { id: "c", label: "Que hable el crono", detail: "Sin órdenes. Con ego.", hint: "Azar" },
      ],
    },
    {
      id: "d_press",
      title: "Crítica al coche",
      body: `Tras un shakedown flojo, un micrófono te espera. ${team?.name ?? "El equipo"} aún está a tiempo de tapar el titular.`,
      options: [
        { id: "a", label: "Decir que falta ritmo", detail: "El muro se entera. La fábrica también.", hint: "Moral equipo− / reputación+" },
        { id: "b", label: "Hablar del potencial", detail: "Mensaje de piloto de casa.", hint: "Moral+" },
        { id: "c", label: "Cerrar", detail: "Sin frases. Sin presión sobre fábrica.", hint: "Neutro" },
      ],
    },
    {
      id: "d_coach",
      title: "Piloto de referencia",
      body: me?.status === "reserve"
        ? `Eres ${role}. Un titular te ofrece vueltas de referencia en el sim a cambio de que no le discutes el asiento en prensa.`
        : "Un joven de la academia pide que le sueltes el sim. El muro mira cómo tratas a la cantera.",
      options: [
        { id: "a", label: "Abrir el sim", detail: "Cantera contenta. Pierdes horas tuyas.", hint: "Reputación+ / ritmo−" },
        { id: "b", label: "Algunas tandas", detail: "Generoso, no santo.", hint: "Leve+" },
        { id: "c", label: "Mis horas", detail: "El asiento se defiende. El vestuario lo nota.", hint: "Ritmo+ / reputación−" },
      ],
    },
  ];

  const filtered = pool.filter((d) => !exclude.includes(d.id));
  return rng.pick(filtered.length ? filtered : pool);
}

export function resolveDriverDecision(w: GameWorld, optionId: string, rng: Rng): GameWorld {
  const id = w.pendingDecision?.id ?? "";
  const me = w.drivers.find((d) => d.id === w.playerDriverId);
  const mate = me?.teamId ? teamDrivers(w.drivers, me.teamId).find((d) => d.id !== me.id) : undefined;
  const roll = rng.next();
  let effect: DriverEffect = { text: "La decisión queda registrada.", tone: "neutral" };

  if (id === "d_media") {
    if (optionId === "a")
      effect = { morale: 4, teammateMorale: 6, reputation: 2, text: "Elogias al compañero. El box respira. Poco titular.", tone: "good" };
    else if (optionId === "b")
      effect = roll > 0.5
        ? { reputation: 4, teammateMorale: -6, morale: 3, text: "Dices que eres más rápido. La prensa aplaude. El otro lado del box, no.", tone: "neutral" }
        : { reputation: -3, teammateMorale: 2, text: "La frase se tuerce. Quedas como el que habla de más.", tone: "bad" };
    else effect = { text: "Cierras el micro. Nadie se quema.", tone: "neutral" };
  } else if (id === "d_gym") {
    if (optionId === "a") effect = { pace: 2, consistency: 1, morale: -5, text: "Bloque de fuerza completo. El cuello aguanta; el ánimo, justo.", tone: "good" };
    else if (optionId === "c") effect = { morale: 6, text: "Recuperas. El gym espera a febrero.", tone: "good" };
    else effect = { pace: 1, morale: 2, text: "Trabajo contenido. El cuerpo llega entero.", tone: "good" };
  } else if (id === "d_sim") {
    if (optionId === "a") effect = { racecraft: 3, morale: -5, text: "Noches de sim. El mapa de Melbourne te lo sabes de memoria.", tone: "good" };
    else if (optionId === "c") effect = { pace: 2, racecraft: -1, text: "Pides pista real. Feeling de asfalto, menos correlación.", tone: "neutral" };
    else effect = { racecraft: 1, text: "Turnos normales de sim. Datos suficientes.", tone: "neutral" };
  } else if (id === "d_radio") {
    if (optionId === "a") effect = { reputation: 2, morale: -2, teamMorale: 3, text: "Pides perdón. El paddock agradece. Algunos te ven blando.", tone: "good" };
    else if (optionId === "c")
      effect = roll > 0.48
        ? { reputation: 5, teamMorale: -4, morale: 4, text: "Doblas la apuesta. La afición se parte; el muro se tensa.", tone: "neutral" }
        : { reputation: -6, teamMorale: -3, text: "La frase siguiente es peor. Titular global.", tone: "bad" };
    else effect = { reputation: 1, text: "Explicas el contexto. Mitad entiende.", tone: "neutral" };
  } else if (id === "d_sponsor") {
    if (optionId === "a") effect = { reputation: 4, pace: -1, morale: -3, salaryDemand: 0.2, text: "Haces la gira. Marca personal arriba, cuello justo.", tone: "neutral" };
    else if (optionId === "c") effect = { pace: 2, teamMorale: -2, text: "Entrenar primero. Marketing se queja; el crono no.", tone: "good" };
    else effect = { reputation: 2, text: "Solo el karting. Una noche, no tres.", tone: "good" };
  } else if (id === "d_engineer") {
    if (optionId === "a") effect = { racecraft: 3, consistency: -3, text: "Cambias de ingeniero. Feeling nuevo, primeras citas extrañas.", tone: "neutral" };
    else if (optionId === "c") effect = { consistency: 3, text: "Sigues con el de siempre. Cada silencio en radio ya es un dato.", tone: "good" };
    else effect = { racecraft: 1, consistency: 1, text: "Asistente nuevo, ingeniero viejo. El muro se refuerza.", tone: "good" };
  } else if (id === "d_helmet") {
    if (optionId === "a") effect = { reputation: -2, salaryDemand: 0.3, morale: -2, text: "Logo enorme. El cheque entra. El casco parece un anuncio.", tone: "neutral" };
    else if (optionId === "c") effect = { morale: 5, reputation: 2, text: "Tu diseño. El sponsor se enfada; tú te reconoces.", tone: "good" };
    else effect = { morale: 2, reputation: 1, text: "Diseño mixto. Se ve tu trazo y su marca.", tone: "good" };
  } else if (id === "d_night") {
    if (optionId === "a") effect = { morale: 5, reputation: -4, consistency: -2, teamMorale: -3, text: "Cena larga. Titular en Mónaco. El test sale justo.", tone: "bad" };
    else if (optionId === "c") effect = { consistency: 2, morale: 1, text: "Te quedas. El test sale limpio.", tone: "good" };
    else effect = { morale: 2, text: "Una hora y a casa. Se cena, se duerme.", tone: "neutral" };
  } else if (id === "d_mental") {
    if (optionId === "a") effect = { consistency: 3, reputation: roll > 0.5 ? 2 : -2, text: roll > 0.5 ? "El coach aterriza. Cabeza fría, oficio de piloto." : "El coach aterriza. El vestuario lo lee como debilidad.", tone: roll > 0.5 ? "good" : "neutral" };
    else if (optionId === "c") effect = { morale: 4, text: "Tú solo. Nadie pregunta, nadie ayuda.", tone: "good" };
    else effect = { consistency: 1, text: "Sesiones puntuales. Sin titular, sin milagros.", tone: "neutral" };
  } else if (id === "d_weight") {
    if (optionId === "a") effect = { pace: 2, morale: -5, consistency: -1, text: "Cortas kilos ya. Más ligero, más irascible.", tone: "neutral" };
    else if (optionId === "c") effect = { consistency: 2, text: "Mantienes peso. Fuerza y cuello. Las callejeras esperan.", tone: "neutral" };
    else effect = { pace: 1, morale: 1, text: "Plan de seis semanas. Fino para Mónaco.", tone: "good" };
  } else if (id === "d_rival") {
    if (optionId === "a") effect = { reputation: 4, morale: 3, teamMorale: -2, text: "Devuelves el golpe. La afición se enciende.", tone: "good" };
    else if (optionId === "c")
      effect = roll > 0.45
        ? { pace: 2, reputation: 3, text: "Hablas en pista. El crono te da la razón.", tone: "good" }
        : { reputation: -3, morale: -3, text: "El crono no responde. Quedas mudo.", tone: "bad" };
    else effect = { reputation: 3, text: "Sonríes y pasas. Quedas por encima.", tone: "good" };
  } else if (id === "d_charity") {
    if (optionId === "a") effect = { reputation: 5, pace: -1, text: "Corres el festival. Imagen limpia, un día menos de test.", tone: "good" };
    else if (optionId === "c") effect = { pace: 2, reputation: 1, text: "Donas y entrenas. El cheque llega; tú no.", tone: "good" };
    else effect = { reputation: 2, text: "Apareces, firmas, te vas. Se te ve.", tone: "neutral" };
  } else if (id === "d_family") {
    if (optionId === "a") effect = { pace: 2, racecraft: 1, morale: -6, text: "Vas al test. El muro aplaude. Casa, no.", tone: "neutral" };
    else if (optionId === "c") effect = { morale: 7, development: 1, text: "Te quedas. Llegas entero de cabeza.", tone: "good" };
    else effect = { morale: 2, pace: 1, text: "Medio test. Vuelas de ida y vuelta.", tone: "neutral" };
  } else if (id === "d_union") {
    if (optionId === "a") effect = { morale: 4, reputation: -1, consistency: 1, text: "Votas recortar sprints. Menos desgaste, menos tele.", tone: "good" };
    else if (optionId === "b") effect = { reputation: 3, morale: -2, text: "Mantienes el formato. Más minutos, más riesgo.", tone: "neutral" };
    else effect = { text: "Te abstienes. Nadie te señala.", tone: "neutral" };
  } else if (id === "d_social") {
    if (optionId === "a") effect = { reputation: 5, teamMorale: -4, salaryDemand: 0.2, text: "Exprimes el clip. Marca personal arriba; el box rueda los ojos.", tone: "neutral" };
    else if (optionId === "c") effect = { pace: 2, text: "Borras y entrenas. El clip muere; el cuello, no.", tone: "good" };
    else effect = { reputation: 2, text: "Una colaboración. Un post. Se acaba.", tone: "good" };
  } else if (id === "d_setup") {
    if (optionId === "a")
      effect = roll > 0.42
        ? { pace: 3, racecraft: 1, text: "Impones tu setup. Calza. Pareces un genio.", tone: "good" }
        : { pace: -2, consistency: -2, teamMorale: -3, text: "Impones tu setup. No calza. El invierno se tambalea.", tone: "bad" };
    else if (optionId === "c") effect = { consistency: 3, racecraft: 1, text: "Haces caso al dato. Te adaptas.", tone: "good" };
    else effect = { pace: 1, consistency: 1, text: "Mitad y mitad. El compromiso de siempre.", tone: "good" };
  } else if (id === "d_wet") {
    if (optionId === "a") effect = { wet: 5, pace: -1, text: "Campus de lluvia. Manos de agua; el seco espera.", tone: "good" };
    else if (optionId === "c") effect = { pace: 2, text: "Seco primero. El mundial se gana, casi siempre, en seco.", tone: "good" };
    else effect = { wet: 2, text: "Simulador mojado. Barato, menos real.", tone: "neutral" };
  } else if (id === "d_stream") {
    if (optionId === "a")
      effect = roll > 0.5
        ? { reputation: 4, racecraft: 1, text: "Streameas. Fans nuevos y ninguna línea copiada… de momento.", tone: "good" }
        : { reputation: 2, teamMorale: -4, text: "Streameas. Un rival te copia una trazada de Mónaco.", tone: "bad" };
    else if (optionId === "c") effect = { teamMorale: 4, text: "Cierras el sim público. El estilo se queda en el camión.", tone: "good" };
    else effect = { racecraft: 1, text: "Sim privado. Ruedas. Nadie mira.", tone: "neutral" };
  } else if (id === "d_fitness") {
    if (optionId === "a")
      effect = roll > 0.35
        ? { pace: 3, consistency: 1, morale: 2, text: "Sierra completa. Pulmones de campeón.", tone: "good" }
        : { pace: -2, morale: -4, text: "Sierra completa. La tendinitis llega antes que el VO2.", tone: "bad" };
    else if (optionId === "c") effect = { consistency: 2, morale: 2, text: "Mar a nivel. Sin milagros, sin tendón quejoso.", tone: "neutral" };
    else effect = { pace: 1, morale: 1, text: "Dos semanas de altura. El compromiso.", tone: "good" };
  } else if (id === "d_teammate") {
    if (optionId === "a")
      effect = {
        morale: 6,
        teammateMorale: -10,
        reputation: 2,
        text: mate ? `Pides el paquete. ${mate.name} se entera.` : "Pides ser el referente. El otro asiento se enfría.",
        tone: "neutral",
      };
    else if (optionId === "b")
      effect = { morale: 3, teammateMorale: 6, teamMorale: 4, text: "Igualdad oficial. Paz en el box, menos filo el sábado.", tone: "good" };
    else
      effect = roll > 0.5
        ? { morale: 4, reputation: 3, text: "Que hable el crono. El mensaje cala.", tone: "good" }
        : { teammateMorale: -4, teamMorale: -3, text: "Que hable el crono. La prensa lo convierte en crisis interna.", tone: "bad" };
  } else if (id === "d_press") {
    if (optionId === "a") effect = { reputation: 3, teamMorale: -6, morale: -2, text: "Dices que falta ritmo. El muro se entera. La fábrica también.", tone: "neutral" };
    else if (optionId === "b") effect = { teamMorale: 5, morale: 3, text: "Hablas del potencial. Mensaje de piloto de casa.", tone: "good" };
    else effect = { text: "Cierras. Sin frases, sin presión sobre fábrica.", tone: "neutral" };
  } else if (id === "d_coach") {
    if (optionId === "a") effect = { reputation: 4, pace: -1, development: 2, text: "Abres el sim a la cantera. Horas menos tuyas, nombre más grande.", tone: "good" };
    else if (optionId === "c") effect = { pace: 2, reputation: -3, teamMorale: -2, text: "Tus horas. El asiento se defiende. El vestuario lo nota.", tone: "neutral" };
    else effect = { reputation: 2, development: 1, text: "Algunas tandas. Generoso, no santo.", tone: "good" };
  }

  return applyDriverEffect(w, effect, rng);
}
