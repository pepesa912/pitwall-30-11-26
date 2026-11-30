import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  evaluateOffer,
  lastChampionId,
  poachTerms,
  previewSale,
  releaseFee,
} from "@/lib/game/engine";
import { isBrowseOnly, isDriverMode, isManaging, isSpectator } from "@/lib/game/systems";
import {
  age,
  MAX_RESERVES,
  money,
  overall,
  statusLabel,
  teamById,
  teamDrivers,
  teamReserves,
} from "@/lib/game/format";
import {
  canTalkRetirement,
  comebackLabel,
  convinceComebackChance,
  interestLabel,
  isLastSeason,
  signingInterest,
  usedRaceNumbers,
  yearsRetired,
} from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import type { Driver, SeatRole } from "@/lib/game/types";
import { Avatar, DriverRow, Modal, Panel, RatingBar, SectionLabel, TeamName, useSponsorLens } from "./widgets";
import { NumberField } from "./fields";

type Filter = "roster" | "market" | "cantera" | "rivales" | "retirados";
type OwnTab = "contrato" | "dorsal" | "salida";

const RETIRED_PAGE = 8;

export function Market() {
  const world = useGame();
  const lens = useSponsorLens();
  const browse = isBrowseOnly(world);
  const [filter, setFilter] = useState<Filter>(browse ? "rivales" : "roster");
  const [picked, setPicked] = useState<Driver | null>(null);
  const [page, setPage] = useState(0);
  const [offerRetired, setOfferRetired] = useState(false);

  const mine = teamDrivers(world.drivers, world.playerTeamId);
  const reserves = teamReserves(world.drivers, world.playerTeamId);
  const roster = [...mine, ...reserves];
  const retiredSorted = useMemo(
    () =>
      world.drivers
        .filter((d) => d.status === "retired" && d.id !== "player")
        .sort((a, b) => (b.retiredYear ?? 0) - (a.retiredYear ?? 0) || overall(b) - overall(a)),
    [world.drivers],
  );
  const pageCount = Math.max(1, Math.ceil(retiredSorted.length / RETIRED_PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const list = useMemo(() => {
    if (filter === "roster") return roster;
    if (filter === "cantera")
      return world.drivers
        .filter((d) => d.status !== "retired")
        .filter((d) => d.status === "f2" || (d.status === "reserve" && d.teamId !== world.playerTeamId))
        .sort((a, b) => overall(b) - overall(a));
    if (filter === "rivales")
      return world.drivers
        .filter((d) => d.status === "f1" && d.teamId && (browse || d.teamId !== world.playerTeamId))
        .sort((a, b) => overall(b) - overall(a));
    if (filter === "retirados") {
      return retiredSorted.slice(safePage * RETIRED_PAGE, safePage * RETIRED_PAGE + RETIRED_PAGE);
    }
    return world.drivers
      .filter((d) => d.status === "free")
      .sort((a, b) => overall(b) - overall(a));
  }, [filter, roster, browse, world.drivers, world.playerTeamId, retiredSorted, safePage]);

  const tabs = browse
    ? ([
        ["rivales", "Pilotos"],
        ["market", "Libres"],
        ["cantera", "Cantera"],
        ["retirados", "Retirados"],
      ] as const)
    : ([
        ["roster", "Tus"],
        ["market", "Libres"],
        ["cantera", "Cantera"],
        ["rivales", "Rivales"],
        ["retirados", "Retirados"],
      ] as const);

  function closePicked() {
    setPicked(null);
    setOfferRetired(false);
  }

  const pitching = Boolean(picked && filter === "retirados" && !offerRetired);

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-5 pb-10">
      <button
        type="button"
        className="min-h-11 text-sm text-muted hover:text-fg"
        onClick={() => world.setPhase("hub")}
      >
        Oficina
      </button>
      <h1 className="font-display text-4xl font-semibold tracking-tight">Mercado</h1>
      <p className="mt-1 text-sm text-muted">
        {browse
          ? "Consulta la parrilla, los libres, la cantera y los retirados. El regreso no está garantizado."
          : "Libres y cantera firman barato. En Retirados podés intentar convencer a alguien de que vuelva: depende de la edad, los años fuera y su último OVR."}
      </p>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="min-h-11 rounded-md bg-bg-subtle px-3 text-sm text-muted"
          onClick={() => world.setPhase("sponsor-market")}
        >
          Mercado de sponsors
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-1 rounded-lg bg-bg-subtle p-1">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setFilter(id);
              setPage(0);
              setOfferRetired(false);
            }}
            className={`min-h-11 flex-1 basis-[30%] rounded-md px-1 text-[11px] sm:basis-0 sm:text-sm ${filter === id ? "bg-bg-elevated text-fg" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-1">
        {list.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted">Nadie en esta lista.</p>
          </Panel>
        ) : (
          list.map((d) => {
            const t = d.teamId ? teamById(world.teams, d.teamId) : d.lastTeamId ? teamById(world.teams, d.lastTeamId) : undefined;
            const out = yearsRetired(d, world.year);
            return (
              <Panel key={d.id} className="p-2">
                <DriverRow
                  driver={d}
                  team={t}
                  year={world.year}
                  onClick={() => {
                    setOfferRetired(false);
                    setPicked(d);
                  }}
                  trailing={
                    <span className="text-right text-xs text-muted">
                      {filter === "retirados" ? (
                        <>
                          OVR {overall(d)}
                          <span className="block">{out} {out === 1 ? "año" : "años"} fuera</span>
                        </>
                      ) : filter === "rivales" && t ? (
                        <>
                          <TeamName team={t} className="block max-w-24 truncate" />
                          <span className="block">{browse ? statusLabel(d.status) : money(d.salary)}</span>
                        </>
                      ) : filter === "roster" ? (
                        <>
                          #{d.number}
                          <span className="block">{statusLabel(d.status)}</span>
                        </>
                      ) : (
                        statusLabel(d.status)
                      )}
                    </span>
                  }
                />
              </Panel>
            );
          })
        )}
      </div>

      {filter === "retirados" && retiredSorted.length > RETIRED_PAGE ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button variant="secondary" disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            Anterior
          </Button>
          <p className="text-center text-xs text-muted">
            {safePage + 1} / {pageCount}
            <span className="block">{retiredSorted.length} retirados</span>
          </p>
          <Button
            variant="secondary"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
          >
            Siguiente
          </Button>
        </div>
      ) : null}

      {picked && pitching ? (
        <RetiredPitch driver={picked} onClose={closePicked} onOffer={() => setOfferRetired(true)} />
      ) : null}
      {picked && !pitching && browse ? (
        <DriverFileModal
          driver={picked}
          showContract={picked.status === "f1" || picked.status === "reserve"}
          onClose={closePicked}
        />
      ) : null}
      {picked && !pitching && !browse ? (
        <DriverOfferModal driver={picked} roster={mine} reserves={reserves} onClose={closePicked} />
      ) : null}
    </main>
  );
}

export function RetiredPitch({
  driver,
  onClose,
  onOffer,
}: {
  driver: Driver;
  onClose: () => void;
  onOffer: () => void;
}) {
  const world = useGame();
  const lens = useSponsorLens();
  const live = world.drivers.find((d) => d.id === driver.id) ?? driver;
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(live.status !== "retired");
  const years = yearsRetired(live, world.year);
  const chance = live.status === "retired" ? convinceComebackChance(live, world.year) : 0;
  const lastTeam = live.lastTeamId ? teamById(world.teams, live.lastTeamId) : undefined;
  const canCall = !isSpectator(world) && !isDriverMode(world);
  const tried = live.returnTalkedYear === world.year && !ok;

  return (
    <Modal open title={live.name} onClose={onClose}>
      <div className="flex items-center gap-3">
        <Avatar driver={live} color={lastTeam?.color ?? "#8b9098"} />
        <div>
          <p className="font-medium">{live.name}</p>
          <p className="text-xs text-muted">
            {live.nationality} · {age(live, world.year)} años · OVR {overall(live)}
            {live.retiredYear ? ` · se retiró en ${live.retiredYear}` : ""}
            {` · ${years} ${years === 1 ? "año" : "años"} fuera`}
            {lastTeam ? ` · último equipo ${lens.nameOf(lastTeam)}` : ""}
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted">
        Los atributos son los de su última temporada. Mientras más joven, menos años fuera y más alto el OVR, más probable es que acepte.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <RatingBar label="Ritmo" value={live.pace} />
        <RatingBar label="Pista" value={live.racecraft} />
        <RatingBar label="Lluvia" value={live.wet} />
        <RatingBar label="Constancia" value={live.consistency} />
      </div>
      {canCall && live.status === "retired" ? (
        <p className="mt-4 text-sm text-muted">
          Probabilidad de convencerlo: {comebackLabel(chance)} ({Math.round(chance * 100)}%). No está garantizado.
        </p>
      ) : null}
      {tried ? (
        <p className="mt-3 text-sm text-accent">Este año ya dijo que no. Podés volver a llamar el invierno que viene.</p>
      ) : null}
      {msg ? <p className="mt-3 text-sm text-fg">{msg}</p> : null}
      {canCall && live.status === "retired" ? (
        <Button
          className="mt-4 w-full"
          variant="solid"
          disabled={tried}
          onClick={() => {
            const text = world.convinceReturn(live.id);
            setMsg(text);
            const now = useGame.getState().drivers.find((d) => d.id === live.id);
            setOk(now?.status !== "retired");
          }}
        >
          Intentar que vuelva
        </Button>
      ) : null}
      {ok && isManaging(world) ? (
        <Button className="mt-3 w-full" variant="secondary" onClick={onOffer}>
          Ofrecer contrato
        </Button>
      ) : null}
      {ok && !isManaging(world) ? (
        <p className="mt-3 text-sm text-ok">Quedó libre. Cuando tengas un muro, lo vas a encontrar en Libres.</p>
      ) : null}
    </Modal>
  );
}

export function DriverFileModal({
  driver,
  showContract,
  onClose,
}: {
  driver: Driver;
  showContract: boolean;
  onClose: () => void;
}) {
  const world = useGame();
  const lens = useSponsorLens();
  const live = world.drivers.find((d) => d.id === driver.id) ?? driver;
  const team = live.teamId ? teamById(world.teams, live.teamId) : undefined;
  const last = isLastSeason(live, world.year);

  return (
    <Modal open title={live.name} onClose={onClose}>
      <div className="flex items-center gap-3">
        <Avatar driver={live} color={team?.color ?? "#8b9098"} />
        <div>
          <p className="font-medium">{live.name}</p>
          <p className="text-xs text-muted">
            {live.nationality} · {age(live, world.year)} años · #{live.number} · OVR {overall(live)} · Moral {Math.round(live.morale)}
            {live.status === "reserve" ? " · reserva" : ""}
            {team ? ` · ${lens.nameOf(team)}` : ""}
            {last ? " · última temporada" : ""}
          </p>
        </div>
      </div>

      {last ? (
        <p className="mt-3 text-sm text-accent">Ha anunciado que {world.year} será su última temporada.</p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <RatingBar label="Ritmo" value={live.pace} />
        <RatingBar label="Pista" value={live.racecraft} />
        <RatingBar label="Lluvia" value={live.wet} />
        <RatingBar label="Constancia" value={live.consistency} />
      </div>

      {showContract && team && (live.status === "f1" || live.status === "reserve") ? (
        <div className="mt-4 rounded-lg bg-bg-subtle p-3">
          <SectionLabel>Contrato actual</SectionLabel>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Escudería</dt>
              <dd>{team ? lens.nameOf(team) : "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Asiento</dt>
              <dd>{live.status === "reserve" ? "Reserva" : "Titular"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Duración</dt>
              <dd>
                {live.contractYears} {live.contractYears === 1 ? "año" : "años"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Salario</dt>
              <dd>{money(live.salary)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">
          {live.status === "free"
            ? "Agente libre. Sin contrato a la vista."
            : "Sin contrato de Fórmula 1 que consultar."}
        </p>
      )}
    </Modal>
  );
}

export function DriverOfferModal({
  driver,
  roster,
  reserves,
  onClose,
}: {
  driver: Driver;
  roster: Driver[];
  reserves: Driver[];
  onClose: () => void;
}) {
  const world = useGame();
  const lens = useSponsorLens();
  const live = world.drivers.find((d) => d.id === driver.id) ?? driver;
  const isOurF1 = live.teamId === world.playerTeamId && live.status === "f1";
  const isOurReserve = live.teamId === world.playerTeamId && live.status === "reserve";
  const isOurs = isOurF1 || isOurReserve;
  const defaultRole: SeatRole = isOurReserve || (!isOurF1 && roster.length >= 2) ? "reserve" : "f1";
  const initialTerms = poachTerms(world, live, defaultRole);
  const [ownTab, setOwnTab] = useState<OwnTab>("contrato");
  const [role, setRole] = useState<SeatRole>(defaultRole);
  const otherReserves = reserves.filter((d) => d.id !== driver.id);
  const needReplaceF1 = role === "f1" && !isOurF1 && roster.length >= 2;
  const needReplaceReserve = role === "reserve" && otherReserves.length >= MAX_RESERVES;
  const [years, setYears] = useState(isOurs ? Math.min(3, Math.max(1, driver.contractYears || 2)) : 2);
  const [salary, setSalary] = useState(() => {
    const base = isOurs ? driver.salary || driver.salaryDemand : initialTerms.demand;
    const scaled = defaultRole === "reserve" && !initialTerms.poach ? base * (isOurReserve ? 1 : 0.45) : base;
    return Math.round(scaled * 10) / 10;
  });
  const [replacing, setReplacing] = useState<string | undefined>(() => {
    if (defaultRole === "reserve" && otherReserves.length >= MAX_RESERVES) return otherReserves[otherReserves.length - 1]?.id;
    if (defaultRole === "f1" && !isOurF1 && roster.length >= 2) return roster[roster.length - 1]?.id;
    return undefined;
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [num, setNum] = useState(driver.number);
  const [numMsg, setNumMsg] = useState<string | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [askingSale, setAskingSale] = useState(false);

  const preview = evaluateOffer(world, driver.id, { years, salary, replacing, role });
  const terms = poachTerms(world, live, role);
  const team = live.teamId ? teamById(world.teams, live.teamId) : undefined;
  const interest = !isOurs ? signingInterest(world, live, role) : 0;
  const sale = isOurs && askingSale ? previewSale(world, driver.id) : null;
  const buyer = sale ? teamById(world.teams, sale.teamId) : undefined;
  const champId = lastChampionId(world);
  const isChamp = champId === driver.id;
  const used = usedRaceNumbers(world.drivers, driver.id);
  const fee = isOurs ? releaseFee(driver) : 0;

  const applyRole = (next: SeatRole) => {
    setRole(next);
    const nextTerms = poachTerms(world, driver, next);
    const base = isOurs ? driver.salary || driver.salaryDemand : nextTerms.demand;
    const scaled = next === "reserve" && !nextTerms.poach ? Math.max(0.6, base * (isOurReserve ? 1 : 0.45)) : base;
    setSalary(Math.round(scaled * 10) / 10);
    if (next === "reserve") {
      setReplacing(otherReserves.length >= MAX_RESERVES ? otherReserves[otherReserves.length - 1]?.id : undefined);
    } else {
      setReplacing(!isOurF1 && roster.length >= 2 ? roster[roster.length - 1]?.id : undefined);
    }
  };

  const title = isOurs
    ? ownTab === "dorsal"
      ? "Dorsal"
      : ownTab === "salida"
        ? "Salida"
        : "Renovar"
    : terms.poach
      ? "Fichar de rival"
      : "Firmar";

  return (
    <Modal open title={title} onClose={onClose}>
      <div className="flex items-center gap-3">
        <Avatar driver={driver} color={team?.color ?? "#8b9098"} />
        <div>
          <p className="font-medium">{driver.name}</p>
          <p className="text-xs text-muted">
            {live.nationality} · {age(live, world.year)} años · #{live.number} · OVR {overall(live)} · Moral {Math.round(live.morale)}
            {isOurReserve ? " · tu reserva" : ""}
            {terms.poach && team ? ` · ${lens.nameOf(team)}` : ""}
            {isLastSeason(live, world.year) ? " · última temporada" : ""}
          </p>
        </div>
      </div>

      {isLastSeason(live, world.year) ? (
        <p className="mt-3 text-sm text-accent">
          Ha anunciado que {world.year} será su última temporada.
          {live.retireTalked ? " Ya hablaste con él: no cambia de idea." : ""}
        </p>
      ) : null}

      {canTalkRetirement(world, live) ? (
        <div className="mt-3 flex flex-col gap-2">
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              const text = world.talkRetire(live.id, true);
              setMsg(text);
            }}
          >
            Intentar convencerlo de seguir
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              const text = world.talkRetire(live.id, false);
              setMsg(text);
            }}
          >
            Respetar su retirada
          </Button>
        </div>
      ) : null}

      {isOurs ? (
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-lg bg-bg-subtle p-1">
          {(
            [
              ["contrato", "Contrato"],
              ["dorsal", "Dorsal"],
              ["salida", "Salida"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOwnTab(id);
                setMsg(null);
                setNumMsg(null);
                setConfirmRelease(false);
                setAskingSale(false);
              }}
              className={`min-h-11 rounded-md text-sm ${ownTab === id ? "bg-bg-elevated text-fg" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {!isOurs || ownTab === "contrato" ? (
        <>
          {terms.poach && terms.seller ? (
            <p className="mt-3 text-sm text-muted">
              {terms.fromWeaker
                ? `Sale de ${lens.nameOf(terms.seller)}, un muro más débil. Pide poco más que sus ${money(driver.salary)} actuales. Cláusula ${money(terms.buyout)}.`
                : `Contrato en vigor con ${lens.nameOf(terms.seller)} (${driver.contractYears} ${driver.contractYears === 1 ? "año" : "años"}). Pide más que su salario actual de ${money(driver.salary)}. Cláusula ${money(terms.buyout)}.`}
            </p>
          ) : null}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <RatingBar label="Ritmo" value={driver.pace} />
            <RatingBar label="Pista" value={driver.racecraft} />
            <RatingBar label="Lluvia" value={driver.wet} />
            <RatingBar label="Constancia" value={driver.consistency} />
          </div>

          <SectionLabel>Asiento</SectionLabel>
          <div className="mb-4 grid grid-cols-2 gap-1">
            {(
              [
                ["f1", "Titular"],
                ["reserve", "Reserva"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyRole(id)}
                className={`min-h-11 rounded-md text-sm ${role === id ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
              >
                {label}
              </button>
            ))}
          </div>

          <SectionLabel>Años</SectionLabel>
          <div className="mb-4 grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setYears(n)}
                className={`min-h-11 rounded-md text-sm ${years === n ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
              >
                {n}
              </button>
            ))}
          </div>

          <SectionLabel>Salario anual</SectionLabel>
          <div className="mb-4 flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => setSalary(Math.max(0.4, Math.round((salary - 0.5) * 10) / 10))}
            >
              −
            </Button>
            <p className="flex-1 text-center font-display text-2xl font-semibold tabular-nums">
              {money(salary)}
            </p>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => setSalary(Math.round((salary + 0.5) * 10) / 10)}
            >
              +
            </Button>
          </div>

          {needReplaceF1 ? (
            <div className="mb-4">
              <SectionLabel>Sale del asiento titular</SectionLabel>
              <div className="flex flex-col gap-1">
                {roster.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setReplacing(d.id)}
                    className={`min-h-11 rounded-md px-3 text-left text-sm ${replacing === d.id ? "bg-fg text-bg" : "bg-bg-subtle"}`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {role === "reserve" && otherReserves.length < MAX_RESERVES ? (
            <p className="mb-3 text-xs text-muted">
              {otherReserves.length
                ? "Ya tenés una reserva. Este sería el segundo asiento (máximo dos; lo normal es una)."
                : "Hasta dos reservas. Lo normal de las escuderías es una sola."}
            </p>
          ) : null}

          {needReplaceReserve && otherReserves.length ? (
            <div className="mb-4">
              <SectionLabel>Sale de la reserva</SectionLabel>
              <div className="flex flex-col gap-1">
                {otherReserves.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setReplacing(d.id)}
                    className={`min-h-11 rounded-md px-3 text-left text-sm ${replacing === d.id ? "bg-fg text-bg" : "bg-bg-subtle"}`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <p className={`mb-3 text-sm ${preview.ok ? "text-ok" : "text-accent"}`}>{preview.reason}</p>
          {!isOurs && interest > 0 ? (
            <p className="mb-3 text-xs text-muted">
              Interés: {interestLabel(interest)} ({interest})
            </p>
          ) : null}
          {msg ? <p className="mb-3 text-sm text-muted">{msg}</p> : null}

          <Button
            className="w-full"
            variant="solid"
            onClick={() => {
              const reason = world.sign(driver.id, { years, salary, replacing, role });
              setMsg(reason);
              if (reason.includes("Firmará") || reason.includes("De acuerdo")) onClose();
            }}
          >
            {isOurs ? "Renovar" : role === "reserve" ? "Firmar como reserva" : "Ofrecer contrato"}
          </Button>
        </>
      ) : null}

      {isOurs && ownTab === "dorsal" ? (
        <div className="mt-4">
          {isChamp ? (
            <>
              <p className="text-sm text-muted">
                Es el último campeón mundial. El reglamento obliga al dorsal <span className="font-mono text-fg">1</span>.
                No se puede cambiar mientras conserve el título.
              </p>
              <p className="mt-4 text-center font-display text-5xl font-semibold tabular-nums">1</p>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                Elige un número libre entre 2 y 99. El 1 queda reservado al campeón mundial vigente.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={num <= 2}
                  onClick={() => setNum((n) => Math.max(2, n - 1))}
                >
                  −
                </Button>
                <NumberField
                  value={num}
                  min={2}
                  max={99}
                  onChange={(n) => setNum(n)}
                  className="h-12 min-w-0 flex-1 text-center font-display text-3xl font-semibold"
                />
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={num >= 99}
                  onClick={() => setNum((n) => Math.min(99, n + 1))}
                >
                  +
                </Button>
              </div>
              {used.has(num) ? (
                <p className="mt-3 text-sm text-accent">El {num} ya lo usa otro piloto en la parrilla.</p>
              ) : num === driver.number ? (
                <p className="mt-3 text-sm text-muted">Ese ya es su dorsal.</p>
              ) : (
                <p className="mt-3 text-sm text-ok">El {num} está libre.</p>
              )}
              {numMsg ? <p className="mt-2 text-sm text-muted">{numMsg}</p> : null}
              <Button
                className="mt-4 w-full"
                variant="solid"
                disabled={used.has(num) || num === driver.number}
                onClick={() => {
                  const reason = world.setNumber(driver.id, num);
                  setNumMsg(reason);
                  if (reason.startsWith("De acuerdo")) onClose();
                }}
              >
                Asignar el {num}
              </Button>
            </>
          )}
        </div>
      ) : null}

      {isOurs && ownTab === "salida" ? (
        <div className="mt-4 flex flex-col gap-4">
          <div className="rounded-lg bg-bg-subtle p-3">
            <SectionLabel>Vender</SectionLabel>
            {!askingSale ? (
              <>
                <p className="text-sm text-muted">
                  No hay una oferta encima de la mesa. Pregunta al paddock si alguien quiere llevarse el contrato.
                  Puede que nadie esté interesado.
                </p>
                <Button className="mt-3 w-full" variant="solid" onClick={() => setAskingSale(true)}>
                  Vender
                </Button>
              </>
            ) : sale && buyer ? (
              <>
                <p className="text-sm">
                  <span className="font-medium">{lens.nameOf(buyer)}</span> pone una oferta por {driver.name}.
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Interés del piloto</dt>
                    <dd className={sale.interest >= 75 ? "text-accent" : ""}>
                      {interestLabel(sale.interest)} ({sale.interest})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Cláusula que entra</dt>
                    <dd>{money(sale.fee)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Contrato allí</dt>
                    <dd>
                      {sale.years} {sale.years === 1 ? "año" : "años"} · {money(sale.salary)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Asiento</dt>
                    <dd>Titular</dd>
                  </div>
                </dl>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    variant="solid"
                    onClick={() => {
                      world.sell(driver.id, true);
                      onClose();
                    }}
                  >
                    Aceptar venta
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setAskingSale(false);
                      setMsg("Dejas la oferta. Sigue en el muro.");
                    }}
                  >
                    Rechazar
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-muted">
                  Ningún equipo está interesado en ficharlo ahora mismo.
                </p>
                <Button className="mt-3 w-full" variant="secondary" onClick={() => setAskingSale(false)}>
                  Cerrar
                </Button>
              </>
            )}
          </div>

          <div className="rounded-lg bg-bg-subtle p-3">
            <SectionLabel>Rescindir contrato</SectionLabel>
            <p className="text-sm text-muted">
              El corredor queda libre de inmediato.
              {fee ? ` Coste de la rescisión: ${money(fee)}.` : " No hay cláusula que pagar."}
            </p>
            {confirmRelease ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  variant="danger"
                  onClick={() => {
                    world.release(driver.id);
                    onClose();
                  }}
                >
                  Confirmar
                </Button>
                <Button variant="secondary" onClick={() => setConfirmRelease(false)}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button className="mt-3 w-full" variant="danger" onClick={() => setConfirmRelease(true)}>
                Rescindir y dejarlo libre
              </Button>
            )}
          </div>
          {msg ? <p className="text-sm text-muted">{msg}</p> : null}
        </div>
      ) : null}
    </Modal>
  );
}
