import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { seasonFinished, seasonPaceOf } from "@/lib/game/career";
import { trackById } from "@/lib/game/data";
import { playerDriver, playerTeam } from "@/lib/game/engine";
import { money, posLabel, sliceLogToRace, teamSeasonLineup, trackLaps, weatherLabel, liveRaceView } from "@/lib/game/format";
import { useT } from "@/lib/game/i18n";
import { readPrefs } from "@/lib/game/prefs";
import { isDriverMode, isManagerFree, isManaging, isSpectator } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";
import {
  ChampionRaces,
  RaceClassification,
  RaceList,
  TeamGpTable,
  WccTable,
  WdcTable,
} from "./Results";
import { Lights, Modal, Panel, SectionLabel, Stat, useSponsorLens } from "./widgets";
import { askConfirm } from "./Confirm";

class SimErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

function SimFallback() {
  const finish = useGame((s) => s.finishReview);
  useEffect(() => {
    finish();
  }, [finish]);
  return <SeasonReview />;
}

export function SeasonSimGate() {
  return (
    <SimErrorBoundary fallback={<SimFallback />}>
      <SeasonSim />
    </SimErrorBoundary>
  );
}

export function SeasonSim() {
  const world = useGame();
  const t = useT();
  const log = world.seasonLog;
  const drivers = world.drivers;
  const teams = world.teams;
  const playerTeamId = world.playerTeamId;
  const driver = isDriverMode(world);
  const browse = isSpectator(world) || isManagerFree(world);
  const me = driver ? playerDriver(world) : undefined;
  const racePace = seasonPaceOf(world) === "race";
  const skipPref = readPrefs().skipSim;
  const [idx, setIdx] = useState(() => (racePace ? Math.max(0, (log?.races.length ?? 1) - 1) : 0));
  const [skip, setSkip] = useState(() => skipPref && !racePace);
  const [fullGrid, setFullGrid] = useState(false);
  const [lap, setLap] = useState(1);
  const [skipLaps, setSkipLaps] = useState(() => skipPref);

  const races = log?.races ?? [];
  const total = races.length;
  const calendarTotal = log?.calendar.length || world.calendar.length || total;
  const done = !racePace && (skip || idx >= total || total === 0);

  const finishReview = useGame((s) => s.finishReview);
  const phase = useGame((s) => s.phase);

  useEffect(() => {
    if (racePace) return;
    if (done && phase === "sim" && log) finishReview();
  }, [done, phase, finishReview, log, racePace]);

  useEffect(() => {
    if (racePace) return;
    if (!log || skip || !races.length) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setSkip(true);
      return;
    }
    if (idx >= races.length - 1) {
      const hold = window.setTimeout(() => setSkip(true), 1800);
      return () => window.clearTimeout(hold);
    }
    const timer = window.setTimeout(() => setIdx((i) => i + 1), 520);
    return () => window.clearTimeout(timer);
  }, [idx, log, racePace, races.length, skip]);

  const shownIdx = racePace
    ? Math.max(0, races.length - 1)
    : skip
      ? Math.max(0, races.length - 1)
      : Math.min(idx, Math.max(0, races.length - 1));
  const upto = shownIdx + 1;
  const shownRace = races[shownIdx];
  const shownMeta = log && shownRace ? trackById(shownRace.raceId, log.calendar) : undefined;
  const totalLaps = shownMeta ? trackLaps(shownMeta) : 56;

  useEffect(() => {
    setLap(1);
    setSkipLaps(false);
  }, [shownRace?.raceId]);

  useEffect(() => {
    if (!racePace || skipLaps || !shownRace) return;
    if (lap >= totalLaps) return;
    const reduced =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setSkipLaps(true);
      setLap(totalLaps);
      return;
    }
    const timer = window.setTimeout(() => setLap((n) => Math.min(totalLaps, n + 1)), 260);
    return () => window.clearTimeout(timer);
  }, [lap, racePace, shownRace, skipLaps, totalLaps]);

  const liveLog = useMemo(() => (log ? sliceLogToRace(log, upto) : null), [log, upto]);

  const livePts = useMemo(() => {
    if (!liveLog) return 0;
    let pts = 0;
    for (const race of liveLog.races) {
      for (const row of race.rows) {
        if (driver && me) {
          if (row.driverId === me.id) pts += row.points;
        } else if (row.teamId === playerTeamId) {
          pts += row.points;
        }
      }
    }
    return pts;
  }, [driver, liveLog, me, playerTeamId]);

  if (!log) {
    return (
      <main className="grid min-h-dvh place-items-center px-5">
        <p className="text-muted">No hay temporada simulada.</p>
      </main>
    );
  }

  if (!races.length || done) {
    return <SeasonReview />;
  }

  const race = races[shownIdx];
  if (!race || !liveLog) {
    return <SeasonReview />;
  }
  const meta = trackById(race.raceId, log.calendar);
  const racingLaps = racePace && !skipLaps && lap < totalLaps;
  const displayRows = racingLaps ? liveRaceView(race, totalLaps, Math.max(1, lap)) : race.rows;
  const displayRace = { ...race, rows: displayRows };
  const tablesLog = racingLaps ? sliceLogToRace(log, Math.max(0, upto - 1)) : liveLog;
  const podium = [1, 2, 3].map(
    (pos) => displayRows.find((r) => r.pos === pos && !r.dnf) ?? displayRows.find((r) => r.pos === pos),
  );
  const mine = driver
    ? displayRows.filter((r) => r.driverId === me?.id)
    : browse
      ? podium.filter((r): r is NonNullable<typeof r> => Boolean(r))
      : displayRows.filter((r) => r.teamId === playerTeamId);
  const laps = totalLaps;
  const seasonOver = seasonFinished(world);
  const progressLabel = racePace
    ? racingLaps
      ? `${t("lap")} ${Math.max(1, lap)} / ${totalLaps}`
      : `${upto} / ${calendarTotal}`
    : `${upto} / ${total}`;
  const barWidth = racePace
    ? racingLaps
      ? (Math.max(1, lap) / Math.max(1, totalLaps)) * 100
      : (upto / Math.max(1, calendarTotal)) * 100
    : (upto / Math.max(1, total)) * 100;

  return (
    <main className="page-sim flex flex-col py-6 sm:py-8">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        {t("sim.live")} · {log.year}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        {meta?.name ?? race.raceId}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {meta?.city}
        {laps ? ` · ${laps} ${t("laps").toLowerCase()}` : ""} · {weatherLabel(race.weather)} · {progressLabel}
      </p>
      {racingLaps ? (
        <p className="mt-3 font-display text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
          {t("lap")} {Math.max(1, lap)}
          <span className="text-muted"> / {totalLaps}</span>
        </p>
      ) : null}
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-bg-subtle">
        <div
          className="h-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div
            className={cn(
              "grid gap-3",
              browse || mine.length >= 3 ? "grid-cols-3" : mine.length > 1 ? "grid-cols-2" : "grid-cols-1",
            )}
          >
            {mine.length ? (
              mine.map((row) => {
                const d = drivers.find((x) => x.id === row.driverId);
                return (
                  <Panel key={row.driverId} className="p-4 text-center">
                    <p className="font-display text-xs uppercase tracking-[0.16em] text-muted">
                      {browse ? posLabel(row.pos) : (d?.code ?? "—")}
                      {row.substitute ? " · reserva *" : ""}
                    </p>
                    <p className="mt-2 font-display text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
                      {browse ? (d?.code ?? "—") : row.dnf ? "DNF" : posLabel(row.pos)}
                      {row.substitute ? <span className="text-2xl text-accent">*</span> : null}
                    </p>
                    <p className="mt-2 truncate text-sm text-muted">
                      {browse ? d?.name : row.dnf ? row.reason : `${row.points} pts`}
                    </p>
                  </Panel>
                );
              })
            ) : (
              <Panel className="p-4 text-center">
                <p className="font-display text-xs uppercase tracking-[0.16em] text-muted">{t("race.focus")}</p>
                <p className="mt-2 font-display text-4xl font-semibold tracking-tight">Sin asiento</p>
                <p className="mt-2 text-sm text-muted">No corres este gran premio.</p>
              </Panel>
            )}
          </div>

          <Panel className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <SectionLabel>
                {racingLaps
                  ? `${t("race.class")} · ${t("lap")} ${Math.max(1, lap)}/${totalLaps}`
                  : driver
                    ? t("race.focus")
                    : t("race.class")}
              </SectionLabel>
              {driver ? null : (
                <button
                  type="button"
                  className="min-h-11 text-xs text-muted hover:text-fg"
                  onClick={() => setFullGrid((v) => !v)}
                >
                  {fullGrid ? "Cerrar parrilla" : "Ver parrilla"}
                </button>
              )}
            </div>
            <RaceClassification
              race={displayRace}
              log={liveLog}
              drivers={drivers}
              teams={teams}
              playerTeamId={playerTeamId}
              compact={!driver && !fullGrid}
              focusDriverId={driver && !racingLaps ? me?.id : undefined}
              hidePoints={racingLaps}
            />
          </Panel>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <WdcTable
            log={tablesLog}
            drivers={drivers}
            teams={teams}
            playerTeamId={playerTeamId}
            focusDriverId={driver ? me?.id : undefined}
            compact
          />
          {driver ? null : (
            <WccTable
              log={tablesLog}
              teams={teams}
              drivers={drivers}
              playerTeamId={playerTeamId}
              compact
            />
          )}
        </div>
      </div>

      <p className="mt-4 text-center text-sm text-muted">
        {driver ? t("wdc.focus") : browse ? t("wdc.live") : t("wcc.live")}
        {" · "}
        <span className="font-mono tabular-nums text-fg">
          {driver || !browse ? `${livePts} pts` : progressLabel}
        </span>
      </p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        {racePace ? (
          racingLaps ? (
            <Button
              className="w-full"
              size="lg"
              variant="secondary"
              onClick={() => {
                setSkipLaps(true);
                setLap(totalLaps);
              }}
            >
              {t("skip.race")}
            </Button>
          ) : (
            <Button className="w-full" size="lg" variant="solid" onClick={() => finishReview()}>
              {seasonOver ? t("next.review") : t("next.hub.race")}
            </Button>
          )
        ) : (
          <Button className="w-full" variant="secondary" onClick={() => setSkip(true)}>
            {t("skip.end")}
          </Button>
        )}
      </div>
    </main>
  );
}

export function SeasonReview() {
  const world = useGame();
  const t = useT();
  const log = world.seasonLog;
  const driver = isDriverMode(world);
  const browse = isSpectator(world) || isManagerFree(world);
  const managing = isManaging(world);
  const me = driver ? playerDriver(world) : undefined;
  const team = managing ? playerTeam(world) : me?.teamId ? world.teams.find((t) => t.id === me.teamId) : undefined;
  const [slice, setSlice] = useState<"resumen" | "carreras" | "campeones" | "pilotos" | "constructores">("resumen");
  const [retireOpen, setRetireOpen] = useState(false);
  const lens = useSponsorLens();
  if (!log) return null;

  const wccPos = team ? log.wcc.findIndex((r) => r.teamId === team.id) + 1 : 0;
  const wcc = team ? log.wcc.find((r) => r.teamId === team.id) : undefined;
  const lineup = team ? teamSeasonLineup(log, team.id, world.drivers) : null;
  const champ = wccPos === 1;
  const last = world.history[world.history.length - 1];
  const myWdc = me ? log.wdc.find((r) => r.driverId === me.id) : undefined;
  const myWdcPos = me ? log.wdc.findIndex((r) => r.driverId === me.id) + 1 : 0;
  const wdcChamp = world.drivers.find((d) => d.id === log.wdc[0]?.driverId);
  const wccChamp = world.teams.find((t) => t.id === log.wcc[0]?.teamId);

  const title = driver
    ? myWdcPos
      ? `${me?.name ?? "Piloto"} · ${posLabel(myWdcPos)}`
      : `${me?.name ?? "Piloto"} · sin puntos`
    : browse
      ? `Mundial ${log.year}`
      : champ
        ? "Campeones del mundo"
        : `${team?.name ?? "Paddock"} · ${posLabel(wccPos)}`;

  const subtitle = driver
    ? `${myWdc?.points ?? 0} puntos · ${myWdc?.wins ?? 0} victorias · ${myWdc?.starts ?? 0} GP`
    : browse
      ? `${wdcChamp?.name ?? "—"} campeón · ${wccChamp?.name ?? "—"} constructores`
      : `${wcc?.points ?? 0} puntos · ${wcc?.wins ?? 0} victorias · ${log.races.length} grandes premios`;

  return (
    <main className="page-wide py-6 pb-10">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Cierre {log.year}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
      <p className="mt-2 text-muted">{subtitle}</p>
      {world.firedThisYear && managing ? (
        <Panel className="mt-4 p-4" style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 55%, transparent)" }}>
          <SectionLabel>{t("obj.fired")}</SectionLabel>
          <p className="font-medium">{t("fired.banner")}</p>
          {world.objective?.note ? <p className="mt-1 text-sm text-muted">{world.objective.note}</p> : null}
        </Panel>
      ) : null}

      <div className="mt-6 grid grid-cols-4 gap-1 rounded-lg bg-bg-subtle p-1">
        {(browse
          ? ([
              ["resumen", "Resumen"],
              ["campeones", "Campeones"],
              ["pilotos", "WDC"],
              ["constructores", "WCC"],
            ] as const)
          : ([
              ["resumen", "Tus GPs"],
              ["carreras", "Parrilla"],
              ["pilotos", "WDC"],
              ["constructores", "WCC"],
            ] as const)
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSlice(id)}
            className={cn(
              "min-h-11 rounded-md text-xs sm:text-sm",
              slice === id ? "bg-bg-elevated text-fg" : "text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {slice === "resumen" ? (
        <>
          <div className="mt-6 grid grid-cols-3 gap-3">
            <Panel className="p-3">
              <Stat
                label={driver ? "WDC" : browse ? "Campeón" : "WCC"}
                value={
                  driver
                    ? myWdcPos
                      ? posLabel(myWdcPos)
                      : "—"
                    : browse
                      ? (wdcChamp?.code ?? "—")
                      : posLabel(wccPos)
                }
              />
            </Panel>
            <Panel className="p-3">
              <Stat
                label={driver ? "Victorias" : browse ? "WCC" : "Mejor WDC"}
                value={
                  driver
                    ? (myWdc?.wins ?? 0)
                    : browse
                      ? (wccChamp ? (lens.lookOf(log, wccChamp.id, world.teams)?.name ?? "—") : "—")
                      : last
                        ? posLabel(last.wdcPos)
                        : "—"
                }
              />
            </Panel>
            <Panel className="p-3">
              <Stat
                label={driver ? "GP" : browse ? "GPs" : "Caja"}
                value={driver ? (myWdc?.starts ?? 0) : browse ? log.races.length : money(team?.budget ?? 0)}
              />
            </Panel>
          </div>

          {driver && me ? (
            <div className="mt-4">
              <RaceList
                log={log}
                drivers={world.drivers}
                teams={world.teams}
                playerTeamId={me.teamId ?? undefined}
                highlightIds={[me.id]}
              />
            </div>
          ) : browse ? (
            <div className="mt-4">
              <RaceList log={log} drivers={world.drivers} teams={world.teams} />
            </div>
          ) : team && lineup ? (
            <Panel className="mt-4 overflow-hidden p-4">
              <SectionLabel>Tus GPs, carrera a carrera</SectionLabel>
              <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {lineup.seats.map((d) => {
                  const row = log.wdc.find((r) => r.driverId === d.id);
                  const pos = row ? log.wdc.findIndex((r) => r.driverId === d.id) + 1 : 0;
                  return (
                    <div key={d.id} className="rounded-lg bg-bg-subtle px-3 py-2">
                      <p className="truncate text-sm font-medium">{d.name}</p>
                      <p className="text-[11px] text-muted">
                        Titular{pos ? ` · ${posLabel(pos)}` : ""}
                      </p>
                      {row ? (
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
                          {row.points} pts · {row.wins}V · {row.podiums}P · {row.dnfs}D
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                {lineup.reserves.length ? (
                  lineup.reserves.map((d) => {
                    const row = log.wdc.find((r) => r.driverId === d.id);
                    return (
                      <div key={d.id} className="rounded-lg bg-bg-subtle px-3 py-2">
                        <p className="truncate text-sm font-medium">{d.name}</p>
                        <p className="text-[11px] text-muted">Reserva</p>
                        {row ? (
                          <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
                            {row.starts} GP{row.starts === 1 ? "" : "s"} · {row.points} pts
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-muted">No sustituyó este año.</p>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-lg bg-bg-subtle px-3 py-2">
                    <p className="text-sm font-medium text-muted">Sin reserva</p>
                    <p className="text-[11px] text-muted">Nadie cubrió bajas.</p>
                  </div>
                )}
              </div>
              <TeamGpTable log={log} team={team} drivers={world.drivers} />
            </Panel>
          ) : null}
        </>
      ) : null}

      {slice === "campeones" && browse ? (
        <ChampionRaces log={log} drivers={world.drivers} teams={world.teams} />
      ) : null}

      {slice === "carreras" && !browse ? (
        <div className="mt-4">
          <RaceList
            log={log}
            drivers={world.drivers}
            teams={world.teams}
            playerTeamId={world.playerTeamId}
            highlightIds={driver && me ? [me.id] : undefined}
          />
        </div>
      ) : null}

      {slice === "pilotos" ? (
        <div className="mt-4">
          <WdcTable
            log={log}
            drivers={world.drivers}
            teams={world.teams}
            playerTeamId={world.playerTeamId}
          />
        </div>
      ) : null}

      {slice === "constructores" ? (
        <div className="mt-4">
          <WccTable
            log={log}
            teams={world.teams}
            drivers={world.drivers}
            playerTeamId={world.playerTeamId}
          />
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-3">
        <Button size="lg" variant="solid" onClick={() => world.nextSeason()}>
          Siguiente temporada
        </Button>
        {driver ? (
          <Button variant="ghost" onClick={() => setRetireOpen(true)}>
            Colgar el casco
          </Button>
        ) : (
          <Button
            variant="ghost"
            onClick={async () => {
              if (await askConfirm("¿Cuelgas los auriculares al cierre de este año?", { danger: true })) {
                world.retire();
              }
            }}
          >
            Retirarse ahora
          </Button>
        )}
      </div>

      <Modal open={retireOpen} title="Fin como piloto" onClose={() => setRetireOpen(false)}>
        <p className="text-sm text-muted">
          Puedes retirarte del paddock o pasar a ser mánager libre. Las escuderías podrán llamarte al muro.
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
    </main>
  );
}
