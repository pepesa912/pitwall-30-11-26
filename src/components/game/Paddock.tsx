import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatRaceDate, scoringTable } from "@/lib/game/data";
import {
  age,
  carOverall,
  formatGridPeriods,
  gridPeriods,
  kindLabel,
  money,
  offGridTeams,
  originLabel,
  overall,
  teamDrivers,
  teamReserves,
  trackLaps,
} from "@/lib/game/format";
import { useGame } from "@/lib/game/store";
import { isBrowseOnly, isManaging } from "@/lib/game/systems";
import type { Driver, Team } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { DriverFileModal, DriverOfferModal } from "./Market";
import { Avatar, Panel, RatingBar, SectionLabel, TeamName } from "./widgets";

export function Paddock() {
  const world = useGame();
  const [open, setOpen] = useState<string | null>(null);
  const last = world.seasonLog ?? world.archive[world.archive.length - 1];

  const active = useMemo(() => {
    const list = world.teams.filter((t) => t.active);
    const board = last && Array.isArray(last.wcc) ? last.wcc : [];
    if (!last || board.length === 0) return [...list].sort((a, b) => b.prestige - a.prestige);
    return [...list].sort((a, b) => {
      const pa = board.findIndex((r) => r.teamId === a.id);
      const pb = board.findIndex((r) => r.teamId === b.id);
      return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
    });
  }, [last, world.teams]);

  const inactive = useMemo(
    () => offGridTeams(world.teams, world.archive, world.seasonLog),
    [world.archive, world.seasonLog, world.teams],
  );
  const points = world.seasonLog?.pointsTable?.length
    ? world.seasonLog.pointsTable
    : world.rules && world.rules.dynamicPoints === false && world.rules.pointsTable?.length
      ? world.rules.pointsTable
      : scoringTable(world.calendar.length, active.length, world.rules);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="font-display text-2xl font-semibold tracking-tight">Parrilla {world.year}</p>
        <p className="mt-1 text-sm text-muted">
          {active.length} escuderías · {world.calendar.length} grandes premios · {active.length * 2} asientos
        </p>
      </div>

      <Panel>
        <SectionLabel>Puntos por carrera</SectionLabel>
        <p className="mb-3 text-xs text-muted">
          Misma tabla en cada GP de {world.year}. El resto de puestos no suma.
        </p>
        <ol className="grid grid-cols-5 gap-1 sm:grid-cols-10">
          {points.map((pts, i) => (
            <li key={i} className="rounded-md bg-bg-subtle px-1 py-2 text-center">
              <p className="font-mono text-[10px] uppercase tracking-wide text-muted">P{i + 1}</p>
              <p className="font-display text-lg font-semibold tabular-nums">{pts}</p>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel>
        <SectionLabel>Calendario</SectionLabel>
        <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {world.calendar.map((r, i) => (
            <li key={r.id} className="flex items-baseline gap-2 text-sm">
              <span className="w-6 font-mono text-xs tabular-nums text-muted">{i + 1}</span>
              <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-muted">
                {formatRaceDate(r)}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {r.name}
                <span className="ml-1 text-xs text-muted">{r.city}</span>
              </span>
              <span className="text-[11px] uppercase tracking-wide text-muted">{kindLabel(r.kind)}</span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
                {trackLaps(r)} v
              </span>
            </li>
          ))}
        </ol>
      </Panel>

      {active.map((team) => (
        <TeamCard
          key={team.id}
          team={team}
          open={open === team.id}
          onToggle={() => setOpen((id) => (id === team.id ? null : team.id))}
          wccPos={last && Array.isArray(last.wcc) ? last.wcc.findIndex((r) => r.teamId === team.id) + 1 : 0}
        />
      ))}

      {inactive.length ? (
        <Panel>
          <SectionLabel>Fuera de parrilla</SectionLabel>
          <p className="mb-2 text-xs text-muted">
            Solo las que ya corrieron y dejaron la parrilla. El orden sigue la última salida y, si empatan, el
            año de entrada. Si salida y entrada coinciden, van alfabéticamente.
          </p>
          <ul className="flex flex-col gap-2">
            {inactive.map((t) => {
              const periods = formatGridPeriods(gridPeriods(t, world.archive, world.seasonLog));
              return (
                <li key={t.id} className="flex items-center gap-2 text-sm text-muted">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: t.color }} />
                  <span className="min-w-0 flex-1 truncate">
                    <TeamName team={t} />
                  </span>
                  <span className="shrink-0 text-right font-mono text-xs tabular-nums text-fg">{periods}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

function TeamCard({
  team,
  open,
  onToggle,
  wccPos,
}: {
  team: Team;
  open: boolean;
  onToggle: () => void;
  wccPos: number;
}) {
  const world = useGame();
  const browse = isBrowseOnly(world);
  const managing = isManaging(world);
  const drivers = teamDrivers(world.drivers, team.id);
  const reserves = teamReserves(world.drivers, team.id);
  const mine = managing && team.id === world.playerTeamId;
  const mineRoster = managing ? teamDrivers(world.drivers, world.playerTeamId) : [];
  const mineReserves = managing ? teamReserves(world.drivers, world.playerTeamId) : [];
  const [offer, setOffer] = useState<Driver | null>(null);

  return (
    <Panel className={cn("p-0 overflow-hidden", mine && "shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-accent)_40%,transparent)]")}>
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="size-2.5 rounded-full" style={{ background: team.color }} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            <TeamName team={team} />
            {mine ? <span className="ml-2 text-xs text-accent">tu muro</span> : null}
          </p>
          <p className="text-xs text-muted">
            {team.engine} · coche {carOverall(team.car)} · {originLabel(team.origin)}
            {wccPos ? ` · WCC P${wccPos}` : ""}
          </p>
        </div>
        <span className="text-xs text-muted">{open ? "cerrar" : "ver"}</span>
      </button>
      {open ? (
        <div className="border-t border-border px-4 py-3">
          <p className="mb-3 text-sm text-muted">{team.brief}</p>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <RatingBar label="Chasis" value={team.car.chassis} />
            <RatingBar label="Aero" value={team.car.aero} />
            <RatingBar label="PU" value={team.car.pu} />
            <RatingBar label="Fiabilidad" value={team.car.reliability} />
          </div>
          <SectionLabel>Pilotos</SectionLabel>
          {drivers.length ? (
            <ul className="flex flex-col gap-3">
              {drivers.map((d) => (
                <li key={d.id} className="flex gap-3">
                  <Avatar driver={d} color={team.color} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {d.name}{" "}
                      <span className="font-mono text-xs text-muted">#{d.number}</span>
                    </p>
                    <p className="text-xs text-muted">
                      {d.nationality} · {age(d, world.year)} años · OVR {overall(d)} · pot. {d.potential}
                    </p>
                    <p className="text-xs text-muted">
                      Ritmo {Math.round(d.pace)} · Pista {Math.round(d.racecraft)} · Lluvia {Math.round(d.wet)} ·
                      Const. {Math.round(d.consistency)} · Moral {Math.round(d.morale)}
                    </p>
                    <p className="text-xs text-muted">
                      {d.contractYears} {d.contractYears === 1 ? "año" : "años"} · {money(d.salary)} · {d.careerWins}V
                      {d.championships ? ` · ${d.championships} WDC` : ""}
                      {d.retiringYear === world.year ? " · última temporada" : ""}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      onClick={() => setOffer(d)}
                    >
                      {browse ? "Ver ficha" : mine ? "Gestionar" : "Ofertar"}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Asientos por cubrir.</p>
          )}
          <div className="mt-4">
            <SectionLabel>Reservas</SectionLabel>
            {reserves.length ? (
              <ul className="flex flex-col gap-3">
                {reserves.map((d) => (
                  <li key={d.id} className="flex gap-3">
                    <Avatar driver={d} color={team.color} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {d.name}{" "}
                        <span className="text-xs text-muted">reserva</span>
                        <span className="ml-1 font-mono text-xs text-muted">#{d.number}</span>
                      </p>
                      <p className="text-xs text-muted">
                        {d.nationality} · {age(d, world.year)} años · OVR {overall(d)} · pot. {d.potential}
                      </p>
                      <p className="text-xs text-muted">
                        {d.contractYears} {d.contractYears === 1 ? "año" : "años"} · {money(d.salary)}
                      </p>
                      <Button size="sm" variant="secondary" className="mt-2" onClick={() => setOffer(d)}>
                        {browse ? "Ver ficha" : mine ? "Gestionar" : "Ofertar"}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                {mine ? "Sin reserva. Ficha uno en el mercado. Hasta dos, lo normal es una." : "Sin piloto reserva inscrito."}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="border-t border-border px-4 py-2 text-xs text-muted">
          {drivers.length
            ? `${drivers.map((d) => `${d.name.split(" ").slice(-1)[0]} ${overall(d)}`).join(" · ")}${
                reserves.length
                  ? ` · reserva ${reserves.map((d) => `${d.name.split(" ").slice(-1)[0]} ${overall(d)}`).join(", ")}`
                  : " · sin reserva"
              }`
            : "Sin pilotos"}
        </div>
      )}
      {offer && browse ? (
        <DriverFileModal
          driver={offer}
          showContract={offer.status === "f1" || offer.status === "reserve"}
          onClose={() => setOffer(null)}
        />
      ) : null}
      {offer && !browse ? (
        <DriverOfferModal
          driver={offer}
          roster={mineRoster}
          reserves={mineReserves}
          onClose={() => setOffer(null)}
        />
      ) : null}
    </Panel>
  );
}
