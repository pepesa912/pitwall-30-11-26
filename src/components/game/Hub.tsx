import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { ClipboardList, DoorOpen, Gauge, House, LayoutGrid, Newspaper, Pencil, Play, Settings, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  seasonFinished,
  seasonInProgress,
  seasonPaceOf,
  strategyOf,
} from "@/lib/game/career";
import {
  age,
  carOverall,
  money,
  overall,
  pageSlice,
  posLabel,
  teamDrivers,
  teamReserves,
} from "@/lib/game/format";
import { lastChampionId, playerDriver, playerTeam } from "@/lib/game/engine";
import { useT } from "@/lib/game/i18n";
import { readPrefs } from "@/lib/game/prefs";
import { exportSave } from "@/lib/game/save";
import { slotLabel, sponsorBreakFee, sponsorById, sponsorIncome } from "@/lib/game/sponsors";
import {
  NEWS_FILTERS,
  classifyNews,
  isDriverMode,
  isManagerFree,
  isSpectator,
  usedRaceNumbers,
  yearsRetired,
} from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import type { Driver, NewsKind, RaceStrategy } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { Paddock } from "./Paddock";
import { Tables } from "./Tables";
import { DriverOfferModal } from "./Market";
import { Avatar, Modal, Pager, Panel, RatingBar, SectionLabel, Stat, TeamMark, useSponsorLens } from "./widgets";
import { askConfirm } from "./Confirm";

export function Hub() {
  const world = useGame();
  const t = useT();
  const spectator = isSpectator(world);
  const driver = isDriverMode(world);
  const freeMgr = isManagerFree(world);
  const me = driver ? playerDriver(world) : undefined;
  const team = spectator || freeMgr || driver ? null : playerTeam(world);
  const drivers = team ? teamDrivers(world.drivers, team.id) : [];
  const reserves = team ? teamReserves(world.drivers, team.id) : [];
  const last = world.history[world.history.length - 1];
  const tab = world.hubTab;
  const seasonDone = seasonFinished(world);
  const racePace = seasonPaceOf(world) === "race";
  const inProgress = seasonInProgress(world);
  const pendingJob = spectator || driver ? false : (world.pendingJobOffers?.length ?? 0) > 0;
  const pendingRenewals = spectator || driver || freeMgr ? [] : (world.pendingRenewals ?? []);
  const pendingRetireTalks = spectator || driver || freeMgr ? [] : (world.pendingRetireTalks ?? []);
  const pendingBids = spectator || driver || freeMgr ? [] : (world.pendingBids ?? []);
  const pendingDriverOffers = driver ? (world.pendingDriverOffers ?? []) : [];
  const needsDecision =
    spectator || freeMgr ? false : !world.decisionTaken && !seasonDone && !world.quietYear;
  const opener = world.calendar[0];
  const activeCount = world.teams.filter((x) => x.active).length;
  const myTeam = me?.teamId ? world.teams.find((x) => x.id === me.teamId) : undefined;

  const lens = useSponsorLens();
  const bossAge =
    !driver && !spectator && typeof world.managerBirthYear === "number"
      ? world.year - world.managerBirthYear
      : null;
  const title = spectator
    ? t("mode.spectator.short")
    : driver
      ? (me?.name ?? t("mode.driver.short"))
      : freeMgr
        ? t("mode.free")
        : team
          ? lens.nameOf(team)
          : undefined;
  const subtitle = spectator
    ? `${world.year} · ${activeCount} equipos · ${world.calendar.length} GPs`
    : driver
      ? `${world.year} · ${me ? age(me, world.year) : 18} años · ${myTeam ? lens.nameOf(myTeam) : "Libre"} · ${
          me?.status === "reserve" ? "reserva" : me?.status === "f1" ? "titular" : "sin asiento"
        }`
      : freeMgr
        ? `${world.year}${bossAge != null ? ` · ${bossAge} años` : ""} · sin muro · ${world.calendar.length} GPs`
        : `${world.year}${bossAge != null ? ` · ${bossAge} años` : ""} · ${team?.engine} · ${world.calendar.length} GPs · prestigio ${Math.round(team?.prestige ?? 0)}`;

  const accent = (driver ? myTeam?.color : team?.color) ?? "var(--color-accent)";
  const launchLabel = seasonDone
    ? t("launch.review")
    : racePace
      ? inProgress
        ? t("launch.next")
        : t("launch.race")
      : t("launch.season");

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col lg:max-w-7xl">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-bg/90 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="h-10 w-1.5 rounded-full" style={{ background: accent }} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {driver && myTeam ? <TeamMark team={myTeam} /> : null}
                {!driver && team ? <TeamMark team={team} /> : null}
                <h1 className="truncate font-display text-xl font-semibold tracking-tight">{title}</h1>
              </div>
              <p className="text-xs text-muted">{subtitle}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label={t("menu")}
              onClick={() => world.goToMenu()}
              className="grid size-11 place-items-center rounded-md text-muted hover:text-fg"
            >
              <House className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t("achievements")}
              onClick={() => world.openOverlay("achievements")}
              className="grid size-11 place-items-center rounded-md text-muted hover:text-fg"
            >
              <Trophy className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t("settings")}
              onClick={() => world.openOverlay("settings")}
              className="grid size-11 place-items-center rounded-md text-muted hover:text-fg"
            >
              <Settings className="size-4" />
            </button>
            <div className="hidden text-right sm:block">
              {spectator || freeMgr ? (
                <>
                  <p className="font-mono text-sm tabular-nums text-fg">{world.calendar.length} GP</p>
                  <p className="text-xs text-muted">
                    {seasonDone ? "Cierre" : freeMgr ? "A la espera" : "Pretemporada"}
                  </p>
                </>
              ) : driver ? (
                <>
                  <p className="font-mono text-sm tabular-nums text-fg">
                    {last?.wdcPos ? `WDC ${posLabel(last.wdcPos)}` : `#${me?.number ?? "—"}`}
                  </p>
                  <p className="text-xs text-muted">{last ? `${last.points} pts` : t("budget")}</p>
                </>
              ) : (
                <>
                  <p className="font-mono text-sm tabular-nums text-fg">{money(team!.budget)}</p>
                  <p className="text-xs text-muted">
                    {last ? `WCC ${posLabel(last.wccPos)}` : t("budget")}
                  </p>
                </>
              )}
            </div>
            <Button
              size="sm"
              variant="solid"
              className="ml-1 hidden sm:inline-flex"
              onClick={() => {
                if (seasonDone) world.setPhase("review");
                else world.launchSeason();
              }}
            >
              <Play className="size-3.5" />
              {launchLabel}
            </Button>
            <button
              type="button"
              aria-label={launchLabel}
              className="grid size-11 place-items-center rounded-md bg-fg text-bg sm:hidden"
              onClick={() => {
                if (seasonDone) world.setPhase("review");
                else world.launchSeason();
              }}
            >
              <Play className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 px-4 py-4 pb-36">
        {tab === "oficina" ? (
          <Office
            seasonDone={seasonDone}
            drivers={drivers}
            reserves={reserves}
            teamColor={team?.color ?? myTeam?.color ?? "var(--color-accent)"}
            openerName={opener?.city ?? opener?.name ?? "la primera cita"}
            needsDecision={needsDecision}
            pendingJob={pendingJob}
            pendingRenewals={pendingRenewals.length}
            pendingRetireTalks={pendingRetireTalks.length}
            pendingBids={pendingBids.length}
            spectator={spectator}
          />
        ) : null}
        {tab === "parrilla" ? <Paddock /> : null}
        {tab === "tablas" ? <Tables /> : null}
        {tab === "noticias" ? <NewsFeed /> : null}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg-elevated/95 px-1 pt-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
        <div className="mx-auto grid max-w-7xl grid-cols-4">
          <NavBtn
            active={tab === "oficina"}
            label="Oficina"
            onClick={() => world.setHubTab("oficina")}
            icon={<Gauge className="size-4" />}
          />
          <NavBtn
            active={tab === "parrilla"}
            label="Parrilla"
            onClick={() => world.setHubTab("parrilla")}
            icon={<LayoutGrid className="size-4" />}
          />
          <NavBtn
            active={tab === "tablas"}
            label="Tablas"
            onClick={() => world.setHubTab("tablas")}
            icon={<ClipboardList className="size-4" />}
          />
          <NavBtn
            active={tab === "noticias"}
            label="Noticias"
            onClick={() => world.setHubTab("noticias")}
            icon={<Newspaper className="size-4" />}
          />
        </div>
      </nav>
    </div>
  );
}

function NavBtn({
  active,
  label,
  onClick,
  icon,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
        active ? "text-fg" : "text-muted",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function Office({
  seasonDone,
  drivers,
  reserves,
  teamColor,
  openerName,
  needsDecision,
  pendingJob,
  pendingRenewals,
  pendingRetireTalks,
  pendingBids,
  spectator,
}: {
  seasonDone: boolean;
  drivers: Driver[];
  reserves: Driver[];
  teamColor: string;
  openerName: string;
  needsDecision: boolean;
  pendingJob: boolean;
  pendingRenewals: number;
  pendingRetireTalks: number;
  pendingBids: number;
  spectator: boolean;
}) {
  const world = useGame();
  const t = useT();
  if (spectator) {
    return <SpectatorOffice seasonDone={seasonDone} />;
  }
  if (isDriverMode(world)) {
    return <DriverOffice seasonDone={seasonDone} needsDecision={needsDecision} />;
  }
  if (isManagerFree(world)) {
    return <FreeManagerOffice seasonDone={seasonDone} pendingJob={pendingJob} />;
  }

  const team = playerTeam(world);
  const setPhase = world.setPhase;
  const continueCareer = world.continueCareer;
  const activeCount = world.teams.filter((t) => t.active).length;
  const [manage, setManage] = useState<ReturnType<typeof teamDrivers>[number] | null>(null);

  if (!team) return null;

  return (
    <div className="stagger-in flex flex-col gap-4">
      {pendingJob ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Ofertas de muro</SectionLabel>
          <p className="font-medium">Otros equipos quieren tu nombre en el box.</p>
          <p className="mt-1 text-sm text-muted">Hasta que decidas, la temporada no sale a pista.</p>
          <Button className="mt-3 w-full" onClick={() => setPhase("job")}>
            Ver ofertas
          </Button>
        </Panel>
      ) : null}

      {pendingRenewals ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Renovaciones</SectionLabel>
          <p className="font-medium">
            {pendingRenewals} piloto{pendingRenewals === 1 ? "" : "s"} terminó contrato. Hay que renovar o dejarlo libre.
          </p>
          <Button className="mt-3 w-full" onClick={() => setPhase("renewal")}>
            Resolver renovaciones
          </Button>
        </Panel>
      ) : null}

      {pendingBids ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Ofertas por tus pilotos</SectionLabel>
          <p className="font-medium">
            {pendingBids} escudería{pendingBids === 1 ? "" : "s"} quiere llevarse a alguien de tu muro.
          </p>
          <Button className="mt-3 w-full" onClick={() => setPhase("bid")}>
            Ver ofertas
          </Button>
        </Panel>
      ) : null}

      {pendingRetireTalks ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Retirada anunciada</SectionLabel>
          <p className="font-medium">
            {pendingRetireTalks} piloto{pendingRetireTalks === 1 ? "" : "s"} de tu muro dijo que esta es su última temporada.
          </p>
          <p className="mt-1 text-sm text-muted">
            Puedes intentar convencerlo de seguir. Cuanto más mayor, menos probable que acepte — y si acepta, él decide
            cuántos años más.
          </p>
          <Button className="mt-3 w-full" onClick={() => setPhase("retire-talk")}>
            Hablar con el piloto
          </Button>
        </Panel>
      ) : null}

      {needsDecision && world.pendingDecision ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Decisión de temporada</SectionLabel>
          <p className="font-medium">{world.pendingDecision.title}</p>
          <p className="mt-1 text-sm text-muted">{world.pendingDecision.body}</p>
          <Button className="mt-3 w-full" onClick={() => setPhase("decision")}>
            Resolver ahora
          </Button>
        </Panel>
      ) : null}

      {needsDecision && !world.pendingDecision && !pendingJob && !pendingRenewals && !pendingBids ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Decisión de temporada</SectionLabel>
          <p className="font-medium">Hay un asunto pendiente en el paddock.</p>
          <p className="mt-1 text-sm text-muted">Se guardó mal la carta. La recuperamos ahora.</p>
          <Button className="mt-3 w-full" onClick={() => continueCareer()}>
            Abrir decisión
          </Button>
        </Panel>
      ) : null}

      {world.quietYear && world.decisionTaken && !seasonDone && !pendingRenewals && !pendingBids ? (
        <Panel className="p-4">
          <SectionLabel>Invierno tranquilo</SectionLabel>
          <p className="text-sm text-muted">
            Este año no hay decisiones de paddock (salvo renovaciones, si las hubiera). Puedes lanzar la temporada cuando
            el muro esté listo.
          </p>
        </Panel>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Panel className="p-3">
          <Stat label="Coche" value={carOverall(team.car)} />
        </Panel>
        <Panel className="p-3">
          <Stat label="Fábrica" value={Math.round(team.factory)} hint="/ 10" />
        </Panel>
        <Panel className="p-3 col-span-2 sm:col-span-1">
          <Stat
            label={t("morale")}
            value={
              drivers.length
                ? Math.round(drivers.reduce((s, d) => s + d.morale, 0) / drivers.length)
                : "—"
            }
            hint={drivers.length ? "media" : undefined}
          />
        </Panel>
      </div>

      {world.objective ? <ObjectiveCard /> : null}

      <ReturnToCockpit />

      <StrategyPicker kind="team" />

      <Panel>
        <SectionLabel>Asientos</SectionLabel>
        <div className="flex flex-col gap-1">
          {drivers.length ? (
            drivers.map((d) => (
              <div key={d.id} className="flex items-center gap-3 py-1.5">
                <Avatar driver={d} color={teamColor} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {d.name} <span className="font-mono text-xs text-muted">#{d.number}</span>
                  </p>
                  <p className="text-xs text-muted">
                    Titular · {age(d, world.year)} años · OVR {overall(d)} · {t("morale")}{" "}
                    {Math.round(d.morale)} · {d.contractYears}{" "}
                    {d.contractYears === 1 ? "año" : "años"} · {money(d.salary)}
                    {d.retiringYear === world.year ? " · última temporada" : ""}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setManage(d)}>
                  Gestionar
                </Button>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">Sin pilotos. Ve al mercado.</p>
          )}
          {drivers.length === 1 ? (
            <p className="mt-1 text-sm text-accent">Falta un asiento para {openerName}.</p>
          ) : null}
        </div>
        <div className="mt-3 border-t border-border/70 pt-3">
          <SectionLabel>Reservas</SectionLabel>
          <p className="mb-1 text-xs text-muted">{t("reserve.cap")}</p>
          {reserves.length ? (
            reserves.map((d) => (
              <div key={d.id} className="flex items-center gap-3 py-1.5">
                <Avatar driver={d} color={teamColor} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {d.name}
                    <span className="ml-2 text-xs text-muted">reserva</span>
                  </p>
                  <p className="text-xs text-muted">
                    {age(d, world.year)} años · OVR {overall(d)} · {t("morale")}{" "}
                    {Math.round(d.morale)} · #{d.number} · {d.contractYears}{" "}
                    {d.contractYears === 1 ? "año" : "años"} · {money(d.salary)}
                    {d.retiringYear === world.year ? " · última temporada" : ""}
                  </p>
                  <p className="text-xs text-muted">Entra si un titular falta a un GP.</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setManage(d)}>
                  Gestionar
                </Button>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">
              Sin piloto reserva. Ficha uno en el mercado para cubrir bajas y lesiones.
            </p>
          )}
        </div>
      </Panel>

      <Panel>
        <SectionLabel>Sponsors</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Hasta dos contratos: uno delante del nombre y otro detrás. Cobran en el cierre de cada temporada
          {sponsorIncome(team) > 0 ? ` · previsto ${money(sponsorIncome(team))}` : ""}.
        </p>
        {(team.sponsors ?? []).length ? (
          <ul className="flex flex-col gap-3">
            {(team.sponsors ?? []).map((deal) => {
              const sp = sponsorById(world.sponsors, deal.sponsorId);
              const fee = sponsorBreakFee(deal);
              return (
                <li key={deal.slot} className="rounded-lg bg-bg-subtle px-3 py-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: sp?.color ?? team.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{sp?.name ?? "Sponsor"}</p>
                      <p className="text-xs text-muted">
                        {slotLabel(deal.slot)} · {money(deal.annual)} al año ·{" "}
                        {deal.years <= 0
                          ? "el contrato vence ahora"
                          : `${deal.years} ${deal.years === 1 ? "año" : "años"} por delante`}
                        {fee ? ` · rescisión ${money(fee)}` : ""}
                        {deal.recolor ? " · tiñe el coche" : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2"
                    onClick={async () => {
                      const who = sp?.name ?? "este sponsor";
                      const ok = await askConfirm(
                        fee
                          ? `¿Rescindís a ${who}? Sale del nombre. La cláusula son ${money(fee)}.`
                          : `¿Rescindís a ${who}? Sale del nombre.`,
                        { danger: true },
                      );
                      if (ok) world.releaseSponsor(deal.slot);
                    }}
                  >
                    Rescindir
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">Sin sponsors en el coche. El mercado comercial tiene marcas libres y otras ya fichadas.</p>
        )}
      </Panel>

      <Panel>
        <SectionLabel>Ritmo de coche</SectionLabel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <RatingBar label="Chasis" value={team.car.chassis} />
          <RatingBar label="Aerodinámica" value={team.car.aero} />
          <RatingBar label="Unidad de potencia" value={team.car.pu} />
          <RatingBar label="Fiabilidad" value={team.car.reliability} />
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" className="w-full" onClick={() => setPhase("market")}>
          <Users className="size-4" />
          Mercado
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => setPhase("sponsor-market")}>
          Sponsors
        </Button>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => setPhase("factory")}
          disabled={world.devSpent}
        >
          Fábrica
          {world.devSpent ? " · hecho" : ""}
        </Button>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => setPhase("training")}
          disabled={world.driverDevSpent}
        >
          Entrenamiento
          {world.driverDevSpent ? " · hecho" : ""}
        </Button>
      </div>

      {seasonDone ? (
        <Button variant="solid" size="lg" className="w-full" onClick={() => world.setPhase("review")}>
          Ver cierre {world.year}
        </Button>
      ) : (
        <Button
          variant="solid"
          size="lg"
          className="w-full"
          onClick={() => world.launchSeason()}
        >
          {launchCta(world, t)}
        </Button>
      )}
      {!seasonDone ? <LiveEditorButton /> : null}
      {!world.decisionTaken && !seasonDone ? (
        <p className="text-center text-xs text-muted">
          Si hay una decisión pendiente, el botón te lleva a tomarla y después lanza la temporada.
        </p>
      ) : null}
      {pendingRenewals ? (
        <p className="text-center text-xs text-muted">Renueva o deja libres a los pilotos sin contrato.</p>
      ) : null}
      {pendingBids ? (
        <p className="text-center text-xs text-muted">Hay ofertas rivales por tus pilotos.</p>
      ) : null}
      {drivers.length < 2 ? (
        <p className="text-center text-xs text-muted">Necesitas dos pilotos. El mercado cubre emergencias al lanzar.</p>
      ) : null}
      <p className="text-center text-xs text-muted">
        {activeCount} equipos en pista · el calendario y la parrilla pueden moverse cada pocos años.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          className="min-h-11 text-sm text-muted hover:text-fg"
          onClick={() => exportSave(world)}
        >
          Exportar carrera
        </button>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="min-h-11 text-sm text-muted hover:text-fg"
            onClick={async () => {
              if (
                await askConfirm(
                  "¿Renunciás al cargo? Seguís en el paddock como Team Principal libre. No es un retiro y nadie te echa.",
                )
              ) {
                world.resign();
              }
            }}
          >
            Renunciar
          </button>
          <button
            type="button"
            className="min-h-11 text-sm text-accent hover:text-fg"
            onClick={async () => {
              if (await askConfirm("¿Cuelgas los auriculares? La carrera termina aquí.", { danger: true })) {
                world.retire();
              }
            }}
          >
            Retirarse
          </button>
        </div>
      </div>

      {manage ? (
        <DriverOfferModal
          driver={manage}
          roster={drivers}
          reserves={reserves}
          onClose={() => setManage(null)}
        />
      ) : null}
    </div>
  );
}

function SpectatorOffice({ seasonDone }: { seasonDone: boolean }) {
  const world = useGame();
  const t = useT();
  const activeCount = world.teams.filter((t) => t.active).length;
  return (
    <div className="stagger-in flex flex-col gap-4">
      <Panel>
        <SectionLabel>Paddock</SectionLabel>
        <p className="font-display text-2xl font-semibold tracking-tight">Temporada {world.year}</p>
        <p className="mt-2 text-sm text-muted">
          Miras el mundial sin dirigir un muro. Sin fábrica, sin entrenamiento y sin ofertas. El mercado es solo para
          consultar fichas y contratos.
        </p>
      </Panel>
      <div className="grid grid-cols-3 gap-3">
        <Panel className="p-3">
          <Stat label="Equipos" value={activeCount} />
        </Panel>
        <Panel className="p-3">
          <Stat label="GPs" value={world.calendar.length} />
        </Panel>
        <Panel className="p-3">
          <Stat label="Pilotos" value={world.drivers.filter((d) => d.status === "f1").length} />
        </Panel>
      </div>
      <Button variant="secondary" className="w-full" onClick={() => world.setPhase("market")}>
        <Users className="size-4" />
        Mercado
      </Button>
      {seasonDone ? (
        <Button variant="solid" size="lg" className="w-full" onClick={() => world.setPhase("review")}>
          Ver cierre {world.year}
        </Button>
      ) : (
        <Button
          variant="solid"
          size="lg"
          className="w-full"
          onClick={() => world.launchSeason()}
        >
          {launchCta(world, t)}
        </Button>
      )}
      {!seasonDone ? <LiveEditorButton /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          className="min-h-11 text-sm text-muted hover:text-fg"
          onClick={() => exportSave(world)}
        >
          Exportar seguimiento
        </button>
        <button
          type="button"
          className="min-h-11 text-sm text-accent hover:text-fg"
          onClick={async () => {
            if (await askConfirm("¿Dejas el paddock? El seguimiento termina aquí.", { danger: true })) {
              world.retire();
            }
          }}
        >
          Salir
        </button>
      </div>
    </div>
  );
}

function FreeManagerOffice({
  seasonDone,
  pendingJob,
}: {
  seasonDone: boolean;
  pendingJob: boolean;
}) {
  const world = useGame();
  const t = useT();
  const activeCount = world.teams.filter((t) => t.active).length;
  return (
    <div className="stagger-in flex flex-col gap-4">
      {pendingJob ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Ofertas de muro</SectionLabel>
          <p className="font-medium">Hay escuderías que quieren tu nombre en el box.</p>
          <p className="mt-1 text-sm text-muted">Hasta que aceptes o rechaces, la temporada espera.</p>
          <Button className="mt-3 w-full" onClick={() => world.setPhase("job")}>
            Ver ofertas
          </Button>
        </Panel>
      ) : null}
      <Panel>
        <SectionLabel>Team Principal libre</SectionLabel>
        <p className="font-display text-2xl font-semibold tracking-tight">Sin muro, {world.year}</p>
        <p className="mt-2 text-sm text-muted">
          No diriges a nadie. El paddock te ve. Si una escudería se interesa, te ofrecerán el asiento de mánager. Sin
          fábrica ni entrenamiento: eso llega con un equipo.
        </p>
      </Panel>
      <ReturnToCockpit />
      <div className="grid grid-cols-3 gap-3">
        <Panel className="p-3">
          <Stat label="Equipos" value={activeCount} />
        </Panel>
        <Panel className="p-3">
          <Stat label="GPs" value={world.calendar.length} />
        </Panel>
        <Panel className="p-3">
          <Stat label="Pilotos" value={world.drivers.filter((d) => d.status === "f1").length} />
        </Panel>
      </div>
      <Button variant="secondary" className="w-full" onClick={() => world.setPhase("market")}>
        <Users className="size-4" />
        Mercado
      </Button>
      {seasonDone ? (
        <Button variant="solid" size="lg" className="w-full" onClick={() => world.setPhase("review")}>
          Ver cierre {world.year}
        </Button>
      ) : (
        <Button
          variant="solid"
          size="lg"
          className="w-full"
          onClick={() => world.launchSeason()}
        >
          {launchCta(world, t)}
        </Button>
      )}
      {!seasonDone ? <LiveEditorButton /> : null}
      {pendingJob ? (
        <p className="text-center text-xs text-muted">Resuelve las ofertas de muro antes de lanzar.</p>
      ) : (
        <p className="text-center text-xs text-muted">
          Si nadie llama este invierno, igual puedes seguir el mundial y esperar a la próxima.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          className="min-h-11 text-sm text-muted hover:text-fg"
          onClick={() => exportSave(world)}
        >
          Exportar carrera
        </button>
        <button
          type="button"
          className="min-h-11 text-sm text-accent hover:text-fg"
          onClick={async () => {
            if (
              await askConfirm("¿Dejas el paddock? La carrera de Team Principal termina aquí.", {
                danger: true,
              })
            ) {
              world.retire();
            }
          }}
        >
          Retirarse
        </button>
      </div>
    </div>
  );
}

function ReturnToCockpit() {
  const world = useGame();
  if (!world.exDriver || isDriverMode(world) || isSpectator(world)) return null;
  const me = world.drivers.find((d) => d.id === (world.exDriverId || "player"));
  if (!me || me.status !== "retired") return null;
  const out = yearsRetired(me, world.year);
  const intact = out <= 1;
  return (
    <Panel>
      <SectionLabel>El casco</SectionLabel>
      <p className="text-sm text-muted">
        {me.name} tiene {age(me, world.year)} años
        {out <= 0 ? " y acaba de colgar el casco" : ` y lleva ${out} ${out === 1 ? "año" : "años"} fuera`}. OVR{" "}
        {overall(me)}.
        {intact
          ? " Si volvés en este primer año, los atributos son los últimos que tuviste."
          : " Cada año fuera el ritmo cayó por no correr."}{" "}
        Volvés como agente libre: pueden llegar ofertas, no están aseguradas.
      </p>
      <Button
        className="mt-3 w-full"
        variant="secondary"
        onClick={async () => {
          if (
            !(await askConfirm(
              "¿Dejás el muro y volvés a correr como agente libre? La escudería, si tenías una, sigue sin vos.",
            ))
          ) {
            return;
          }
          world.returnToCockpit();
        }}
      >
        Volver a ser piloto
      </Button>
    </Panel>
  );
}

function DriverOffice({
  seasonDone,
  needsDecision,
}: {
  seasonDone: boolean;
  needsDecision: boolean;
}) {
  const world = useGame();
  const lens = useSponsorLens();
  const t = useT();
  const me = playerDriver(world);
  const team = me?.teamId ? world.teams.find((t) => t.id === me.teamId) : undefined;
  const offers = world.pendingDriverOffers ?? [];
  const last = world.history[world.history.length - 1];
  const [retireOpen, setRetireOpen] = useState(false);

  if (!me) return null;

  const roleLabel =
    me.status === "f1" ? "Titular" : me.status === "reserve" ? "Reserva" : "Agente libre";

  return (
    <div className="stagger-in flex flex-col gap-4">
      {offers.length || world.driverDeal ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Papel sobre la mesa</SectionLabel>
          <p className="font-medium">
            {offers.length === 1
              ? "Tienes una oferta de contrato."
              : `Tienes ${offers.length} ofertas de contrato.`}
          </p>
          <p className="mt-1 text-sm text-muted">
            Puedes aceptar, rechazar o reescribir los años, el salario y el asiento. La escudería puede firmar,
            contraatacar o cortar.
          </p>
          <Button className="mt-3 w-full" onClick={() => world.setPhase("driver-offer")}>
            Ver ofertas
          </Button>
        </Panel>
      ) : null}

      {world.lastDecisionResult ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Resultado</SectionLabel>
          <p className="font-medium">{world.lastDecisionResult.title}</p>
          <p className="mt-1 text-sm text-muted">{world.lastDecisionResult.text}</p>
          <Button className="mt-3 w-full" onClick={() => world.setPhase("decision")}>
            Ver resultado
          </Button>
        </Panel>
      ) : null}

      {needsDecision && world.pendingDecision ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Decisión de piloto</SectionLabel>
          <p className="font-medium">{world.pendingDecision.title}</p>
          <p className="mt-1 text-sm text-muted">{world.pendingDecision.body}</p>
          <Button className="mt-3 w-full" onClick={() => world.setPhase("decision")}>
            Resolver ahora
          </Button>
        </Panel>
      ) : null}

      {needsDecision && !world.pendingDecision && !world.lastDecisionResult ? (
        <Panel className="p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}>
          <SectionLabel>Decisión de piloto</SectionLabel>
          <p className="font-medium">Hay un asunto pendiente en tu invierno.</p>
          <p className="mt-1 text-sm text-muted">La carta no quedó abierta. La recuperamos ahora.</p>
          <Button className="mt-3 w-full" onClick={() => world.continueCareer()}>
            Abrir decisión
          </Button>
        </Panel>
      ) : null}

      <Panel>
        <div className="flex items-center gap-3">
          <Avatar driver={me} color={team?.color ?? "var(--color-muted)"} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-2xl font-semibold tracking-tight">{me.name}</p>
            <p className="text-sm text-muted">
              #{me.number} · {age(me, world.year)} años · {roleLabel}
              {team ? ` · ${lens.nameOf(team)}` : ""}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="OVR" value={overall(me)} />
          <Stat label="Potencial" value={me.potential} />
          <Stat
            label="Moral"
            value={Math.round(me.morale)}
            hint={me.morale >= 80 ? "alta" : me.morale >= 60 ? "estable" : "baja"}
          />
          <Stat
            label="Contrato"
            value={me.status === "free" || !me.teamId ? "Libre" : `${me.contractYears}a`}
            hint={me.status === "free" || !me.teamId ? undefined : money(me.salary)}
          />
        </div>
        {last ? (
          <p className="mt-3 text-sm text-muted">
            Último mundial · WDC {posLabel(last.wdcPos)} · {last.points} pts · {last.wins}V
            {last.starts ? ` · ${last.starts} GP` : ""}
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Debut a los 18 como reserva. El paddock aún no te conoce. El potencial, sí.
          </p>
        )}
      </Panel>

      <Panel>
        <SectionLabel>Tu ritmo</SectionLabel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <RatingBar label="Ritmo" value={me.pace} />
          <RatingBar label="Pista" value={me.racecraft} />
          <RatingBar label="Lluvia" value={me.wet} />
          <RatingBar label="Constancia" value={me.consistency} />
        </div>
      </Panel>

      <IdentityPanel me={me} />

      <StrategyPicker kind="driver" />

      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" className="w-full" onClick={() => world.setPhase("market")}>
          <Users className="size-4" />
          Mercado
        </Button>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => world.setPhase("training")}
          disabled={world.driverDevSpent}
        >
          Entrenar
          {world.driverDevSpent ? " · hecho" : ""}
        </Button>
      </div>
      {me.teamId && (me.status === "f1" || me.status === "reserve") && !seasonDone ? (
        <Button
          variant="secondary"
          className="w-full"
          disabled={Boolean(world.exitRequested) || offers.length > 0 || Boolean(world.driverDeal)}
          onClick={async () => {
            if (
              !(await askConfirm(
                "¿Pedís la salida? Otras escuderías pueden llamarte. Si nadie se interesa, podés quedar libre. Tu muro actual se entera.",
              ))
            ) {
              return;
            }
            world.requestExit();
          }}
        >
          <DoorOpen className="size-4" />
          Pedir salida
        </Button>
      ) : null}
      {world.exitRequested && !offers.length && !world.driverDeal ? (
        <p className="text-center text-xs text-muted">Ya pediste la salida este invierno.</p>
      ) : null}
      <p className="text-center text-xs text-muted">
        El entrenamiento es tuyo: un tercio de puntos, más progreso. La fábrica la lleva el Team Principal.
      </p>

      {seasonDone ? (
        <Button variant="solid" size="lg" className="w-full" onClick={() => world.setPhase("review")}>
          Ver cierre {world.year}
        </Button>
      ) : (
        <Button
          variant="solid"
          size="lg"
          className="w-full"
          onClick={() => world.launchSeason()}
        >
          {launchCta(world, t)}
        </Button>
      )}
      {!seasonDone ? <LiveEditorButton /> : null}
      {offers.length ? (
        <p className="text-center text-xs text-muted">Resuelve las ofertas antes de lanzar.</p>
      ) : !world.decisionTaken && !seasonDone ? (
        <p className="text-center text-xs text-muted">
          Si hay una decisión pendiente, el botón te lleva a tomarla y después lanza la temporada.
        </p>
      ) : me.status === "free" || !me.teamId ? (
        <p className="text-center text-xs text-muted">
          Estás libre. Si nadie te ficha este invierno, igual puedes esperar ofertas más adelante.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          className="min-h-11 text-sm text-muted hover:text-fg"
          onClick={() => exportSave(world)}
        >
          Exportar carrera
        </button>
        <button
          type="button"
          className="min-h-11 text-sm text-accent hover:text-fg"
          onClick={() => setRetireOpen(true)}
        >
          Colgar el casco
        </button>
      </div>

      <Modal open={retireOpen} title="Fin como piloto" onClose={() => setRetireOpen(false)}>
        <p className="text-sm text-muted">
          Puedes retirarte del todo o pasar al muro: empiezas como Team Principal libre y las escuderías pueden llamarte.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            size="lg"
            variant="solid"
            onClick={() => {
              setRetireOpen(false);
              world.becomeManager();
            }}
          >
            Pasar a ser Team Principal
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setRetireOpen(false);
              world.retire();
            }}
          >
            Retirarse del paddock
          </Button>
          <Button variant="ghost" onClick={() => setRetireOpen(false)}>
            Seguir corriendo
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function IdentityPanel({ me }: { me: Driver }) {
  const world = useGame();
  const [name, setName] = useState(me.name);
  const [number, setNumber] = useState(me.number);
  const [nameMsg, setNameMsg] = useState<string | null>(null);
  const [numMsg, setNumMsg] = useState<string | null>(null);
  const champ = lastChampionId(world) === me.id;
  const used = usedRaceNumbers(world.drivers, me.id);
  const taken = used.has(number) && number !== me.number;

  useEffect(() => {
    setName(me.name);
    setNumber(me.number);
  }, [me.name, me.number]);

  return (
    <Panel>
      <SectionLabel>Identidad</SectionLabel>
      <p className="mb-3 text-sm text-muted">Puedes cambiar el nombre y el dorsal cuando quieras.</p>
      <label className="block text-xs font-medium uppercase tracking-[0.16em] text-muted">Nombre</label>
      <input
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setNameMsg(null);
        }}
        maxLength={40}
        className="mt-2 h-12 w-full rounded-md bg-bg-subtle px-3 text-fg"
      />
      <Button
        className="mt-2 w-full"
        variant="secondary"
        disabled={name.trim() === me.name}
        onClick={() => setNameMsg(world.setName(name))}
      >
        Guardar nombre
      </Button>
      {nameMsg ? <p className="mt-2 text-sm text-muted">{nameMsg}</p> : null}

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted">Dorsal</p>
          <p className="mt-1 text-xs text-muted">Del 2 al 99. El 1 queda para el campeón.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="secondary"
            disabled={champ}
            onClick={() => {
              setNumber((n) => Math.max(2, n - 1));
              setNumMsg(null);
            }}
          >
            −
          </Button>
          <span className="w-10 text-center font-display text-2xl font-semibold tabular-nums">{number}</span>
          <Button
            size="icon"
            variant="secondary"
            disabled={champ}
            onClick={() => {
              setNumber((n) => Math.min(99, n + 1));
              setNumMsg(null);
            }}
          >
            +
          </Button>
        </div>
      </div>
      {champ ? (
        <p className="mt-2 text-sm text-muted">El último campeón mundial lleva el 1.</p>
      ) : taken ? (
        <p className="mt-2 text-sm text-accent">El {number} ya está en la parrilla.</p>
      ) : (
        <Button
          className="mt-3 w-full"
          variant="secondary"
          disabled={number === me.number}
          onClick={() => setNumMsg(world.setNumber(me.id, number))}
        >
          Guardar dorsal
        </Button>
      )}
      {numMsg ? <p className="mt-2 text-sm text-muted">{numMsg}</p> : null}
    </Panel>
  );
}

function NewsFeed() {
  const news = useGame((s) => s.news);
  const teams = useGame((s) => s.teams);
  const yearNow = useGame((s) => s.year);
  const lens = useSponsorLens();
  const years = useMemo(() => {
    const set = new Set(news.map((n) => n.year));
    set.add(yearNow);
    return [...set].sort((a, b) => b - a);
  }, [news, yearNow]);
  const [year, setYear] = useState<number | "all">(yearNow);
  const [kind, setKind] = useState<NewsKind | "all">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [year, kind, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return news.filter((n) => {
      if (year !== "all" && n.year !== year) return false;
      const k = n.kind ?? classifyNews(n.text);
      if (kind !== "all" && k !== kind) return false;
      if (q && !lens.dress(n.text, teams).toLowerCase().includes(q) && !n.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [kind, lens, news, query, teams, year]);

  const sliced = pageSlice(filtered, page, 30);

  if (!news.length) {
    return <p className="text-sm text-muted">El paddock está en silencio.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setYear("all")}
          className={cn(
            "min-h-11 shrink-0 rounded-md px-3 text-sm",
            year === "all" ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
          )}
        >
          Todos los años
        </button>
        {years.map((y) => (
          <button
            key={y}
            type="button"
            onClick={() => setYear(y)}
            className={cn(
              "min-h-11 shrink-0 rounded-md px-3 text-sm",
              y === year ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            {y}
            {y === yearNow ? <span className="ml-1 text-[10px] uppercase tracking-wide">actual</span> : null}
          </button>
        ))}
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {NEWS_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setKind(f.id)}
            className={cn(
              "min-h-11 shrink-0 rounded-md px-3 text-sm",
              kind === f.id ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar en las noticias"
        className="h-11 w-full rounded-md bg-bg-subtle px-3 text-sm text-fg placeholder:text-muted"
      />
      {sliced.items.length ? (
        <>
          <p className="text-xs text-muted">
            {filtered.length} recorte{filtered.length === 1 ? "" : "s"} · 30 por página
          </p>
          <ol className="flex flex-col gap-2">
            {sliced.items.map((n) => (
              <li key={n.id}>
                <Panel className="p-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
                    {n.year}
                    <span className="ml-2 normal-case tracking-normal">
                      {NEWS_FILTERS.find((f) => f.id === (n.kind ?? classifyNews(n.text)))?.label ?? "Otras"}
                    </span>
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-sm",
                      n.tone === "good" && "text-ok",
                      n.tone === "bad" && "text-accent",
                    )}
                  >
                    {lens.dress(n.text, teams)}
                  </p>
                </Panel>
              </li>
            ))}
          </ol>
          <Pager page={sliced.page} pages={sliced.pages} onPage={setPage} />
        </>
      ) : (
        <p className="text-sm text-muted">Sin recortes con ese filtro.</p>
      )}
    </div>
  );
}

function ObjectiveCard() {
  const world = useGame();
  const t = useT();
  const obj = world.objective;
  if (!obj) return null;
  const missed = world.missedObjectives ?? 0;
  return (
    <Panel>
      <SectionLabel>{t("obj.title", { year: obj.year })}</SectionLabel>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">{t("obj.primary")}</p>
          <p className="font-medium">{t("obj.wcc", { pos: `P${obj.wccTarget}` })}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">{t("obj.secondary")}</p>
          <p className="font-medium">{t("obj.driver", { pos: `P${obj.driverTarget}` })}</p>
        </div>
      </div>
      {obj.note ? (
        <p
          className={cn(
            "mt-2 text-xs",
            obj.shift === "raised" ? "text-accent" : obj.shift === "eased" ? "text-ok" : "text-muted",
          )}
        >
          {obj.note}
        </p>
      ) : missed ? (
        <p className="mt-2 text-xs text-accent">
          {t("obj.misses", { n: missed, s: missed === 1 ? "" : "s" })}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted">{t("obj.board")}</p>
      )}
      {missed && obj.note ? (
        <p className="mt-1 text-xs text-accent">
          {t("obj.misses", { n: missed, s: missed === 1 ? "" : "s" })}
        </p>
      ) : null}
    </Panel>
  );
}

function launchCta(
  world: { year: number; seasonPace?: "season" | "race"; seasonLog?: { year: number; races: unknown[] } | null; calendar: unknown[] },
  t: (key: string) => string,
) {
  const race = seasonPaceOf(world) === "race";
  const inProgress = seasonInProgress(world as Parameters<typeof seasonInProgress>[0]);
  if (race) return inProgress ? `${t("launch.next")} ${world.year}` : `${t("launch.race")} ${world.year}`;
  return `${t("launch.season")} ${world.year}`;
}

function StrategyPicker({ kind }: { kind: "driver" | "team" }) {
  const world = useGame();
  const t = useT();
  const current =
    kind === "driver"
      ? strategyOf(playerDriver(world)?.strategy)
      : strategyOf(playerTeam(world)?.strategy);
  const options: { id: RaceStrategy; label: string; hint: string }[] = [
    { id: "aggressive", label: t("strategy.aggressive"), hint: t("strategy.aggressive.hint") },
    { id: "balanced", label: t("strategy.balanced"), hint: t("strategy.balanced.hint") },
    { id: "conservative", label: t("strategy.conservative"), hint: t("strategy.conservative.hint") },
  ];
  return (
    <Panel>
      <SectionLabel>{kind === "driver" ? t("strategy.driver") : t("strategy.team")}</SectionLabel>
      <p className="mt-1 text-sm text-muted">{t("strategy.change")}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => world.setStrategy(kind, o.id)}
            className={cn(
              "min-h-12 rounded-md px-2 py-2 text-center text-xs font-medium sm:text-sm",
              current === o.id ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{options.find((o) => o.id === current)?.hint}</p>
      {kind === "driver" ? <p className="mt-1 text-xs text-muted">{t("strategy.extreme")}</p> : null}
    </Panel>
  );
}

function LiveEditorButton() {
  const setPhase = useGame((s) => s.setPhase);
  const t = useT();
  if (!readPrefs().useLiveEditor) return null;
  return (
    <Button variant="secondary" className="w-full" onClick={() => setPhase("live-editor")}>
      <Pencil className="size-4" />
      {t("editor.live")}
    </Button>
  );
}
