import { useEffect, useMemo, useState } from "react";
import { TRACK_POOL, formatRaceDate, trackById } from "@/lib/game/data";
import { focusedWindow } from "@/lib/game/career";
import {
  archiveYears,
  constructorAllTime,
  constructorCareer,
  constructorYearStats,
  driverAllTime,
  driverCareer,
  kindLabel,
  pageSlice,
  posLabel,
  racePosLabel,
  teamById,
  teamRaceSlots,
  teamSeasonLineup,
  weatherLabel,
} from "@/lib/game/format";
import type { ClassificationRow, Driver, RaceResult, SeasonLog, Team } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { sortRows, useSort } from "./sort";
import { Modal, Pager, Panel, SectionLabel, SortTh, useSponsorLens, YearMark } from "./widgets";

const DRIVERS_PER_PAGE = 22;

function PosMark({
  row,
  star,
  guestCode,
}: {
  row: ClassificationRow | null | undefined;
  star?: boolean;
  guestCode?: string;
}) {
  if (!row) {
    return <span className="font-mono text-xs tabular-nums text-muted">—</span>;
  }
  const mark = Boolean(star);
  return (
    <span className="inline-flex flex-col items-center leading-none">
      <span
        className={cn(
          "font-display text-sm font-semibold tabular-nums",
          row.dnf && "text-accent",
          !row.dnf && row.pos === 1 && "text-ok",
        )}
      >
        {racePosLabel(row.pos, row.dnf)}
        {mark ? <span className="text-accent">*</span> : null}
      </span>
      {guestCode ? (
        <span className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">{guestCode}</span>
      ) : null}
    </span>
  );
}

export function WccTable({
  log,
  teams,
  drivers,
  playerTeamId,
  compact,
}: {
  log: SeasonLog;
  teams: Team[];
  drivers: Driver[];
  playerTeamId?: string;
  compact?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const lens = useSponsorLens();
  const { spec, toggle } = useSort();
  const all = useMemo(() => {
    const raw = log.wcc.map((row, i) => ({ ...row, rank: i + 1 }));
    return sortRows(raw, spec, (row, key) => {
      const t = teams.find((x) => x.id === row.teamId);
      const look = lens.lookOf(log, row.teamId, teams);
      if (key === "pos") return row.rank;
      if (key === "name") return look?.name ?? t?.name ?? "";
      if (key === "points") return row.points;
      if (key === "wins") return row.wins;
      return 0;
    });
  }, [lens, log, spec, teams]);
  const rows = compact && !expanded ? all.slice(0, 8) : all;
  const clipped = Boolean(compact && !expanded && all.length > 8);

  return (
    <Panel className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <SectionLabel>Constructores {log.year}</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          Toca una columna para ordenar. Toca una escudería para ver quién corrió.
        </p>
      </div>
      <div className="flex items-center gap-2 px-2 text-[10px] font-medium uppercase tracking-wide text-muted">
        <div className="w-10">
          <SortTh label="P" active={spec?.key === "pos"} dir={spec?.dir} onClick={() => toggle("pos")} />
        </div>
        <div className="min-w-0 flex-1">
          <SortTh label="Equipo" active={spec?.key === "name"} dir={spec?.dir} onClick={() => toggle("name")} />
        </div>
        <div className="w-10">
          <SortTh label="V" active={spec?.key === "wins"} dir={spec?.dir} onClick={() => toggle("wins")} align="right" />
        </div>
        <div className="w-14">
          <SortTh
            label="Pts"
            active={spec?.key === "points"}
            dir={spec?.dir}
            onClick={() => toggle("points")}
            align="right"
          />
        </div>
      </div>
      <ol>
        {rows.map((row) => {
          const t = teams.find((x) => x.id === row.teamId);
          if (!t) return null;
          const look = lens.lookOf(log, t.id, teams);
          const mine = t.id === playerTeamId;
          const open = openId === t.id;
          return (
            <li key={t.id} className={cn(mine && "bg-accent/10")}>
              <button
                type="button"
                onClick={() => setOpenId((id) => (id === t.id ? null : t.id))}
                className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-sm"
              >
                <span className="w-6 font-mono text-xs tabular-nums text-muted">{row.rank}</span>
                <span className="size-2 rounded-full" style={{ background: look?.color ?? t.color }} />
                <span className="min-w-0 flex-1 truncate">{look?.name ?? lens.nameOf(t)}</span>
                <span className="w-10 text-right text-xs text-muted">{row.wins}V</span>
                <span className="w-14 text-right font-mono tabular-nums">{row.points}</span>
              </button>
              {open ? (
                <div className="border-t border-border/70 px-4 pb-3">
                  <ConstructorSeasonDetail log={log} team={t} drivers={drivers} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {clipped ? (
        <button
          type="button"
          className="min-h-11 w-full px-4 py-2 text-xs text-muted hover:text-fg"
          onClick={() => setExpanded(true)}
        >
          Ver parrilla
        </button>
      ) : compact && expanded && all.length > 8 ? (
        <button
          type="button"
          className="min-h-11 w-full px-4 py-2 text-xs text-muted hover:text-fg"
          onClick={() => setExpanded(false)}
        >
          Cerrar parrilla
        </button>
      ) : null}
    </Panel>
  );
}

export function WdcTable({
  log,
  drivers,
  teams,
  playerTeamId,
  focusDriverId,
  compact,
}: {
  log: SeasonLog;
  drivers: Driver[];
  teams: Team[];
  playerTeamId?: string;
  focusDriverId?: string;
  compact?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const lens = useSponsorLens();
  const { spec, toggle } = useSort();
  const ranked = useMemo(() => log.wdc.map((row, i) => ({ ...row, rank: i + 1 })), [log.wdc]);
  const rows = useMemo(() => {
    if (focusDriverId) {
      const idx = ranked.findIndex((r) => r.driverId === focusDriverId);
      const win = focusedWindow(ranked, idx < 0 ? 0 : idx, 6);
      return ranked.slice(win.start, win.end);
    }
    const sorted = sortRows(ranked, spec, (row, key) => {
      const d = drivers.find((x) => x.id === row.driverId);
      const look = lens.lookOf(log, row.teamId, teams);
      if (key === "pos") return row.rank;
      if (key === "name") return d?.name ?? "";
      if (key === "team") return look?.name ?? "";
      if (key === "points") return row.points;
      if (key === "wins") return row.wins;
      if (key === "podiums") return row.podiums;
      if (key === "dnfs") return row.dnfs;
      return 0;
    });
    if (compact && !expanded) return sorted.slice(0, 8);
    return sorted;
  }, [compact, drivers, expanded, focusDriverId, lens, log, ranked, spec, teams]);
  const sliced = Boolean(focusDriverId && ranked.length > rows.length);
  const clipped = Boolean(compact && !expanded && !focusDriverId && ranked.length > 8);

  return (
    <Panel className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <SectionLabel>{focusDriverId ? `Pilotos ${log.year} · tu zona` : `Pilotos ${log.year}`}</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          {focusDriverId
            ? sliced
              ? "Tres arriba y tres abajo de tu puesto (o el recorte que quepa al borde de la tabla)."
              : "Mundial de pilotos, centrado en tu puesto."
            : "Toca una columna para ordenar (tercera vez anula). Toca un piloto para ver cada GP."}
        </p>
      </div>
      <div className="flex items-center gap-1 px-2 text-[10px] font-medium uppercase tracking-wide text-muted">
        <div className="w-10">
          <SortTh label="P" active={spec?.key === "pos"} dir={spec?.dir} onClick={() => toggle("pos")} />
        </div>
        <div className="min-w-0 flex-1">
          <SortTh label="Piloto" active={spec?.key === "name"} dir={spec?.dir} onClick={() => toggle("name")} />
        </div>
        <div className="w-12">
          <SortTh
            label="Pts"
            active={spec?.key === "points"}
            dir={spec?.dir}
            onClick={() => toggle("points")}
            align="right"
          />
        </div>
        <div className="w-9">
          <SortTh label="V" active={spec?.key === "wins"} dir={spec?.dir} onClick={() => toggle("wins")} align="right" />
        </div>
        <div className="w-9">
          <SortTh
            label="P"
            active={spec?.key === "podiums"}
            dir={spec?.dir}
            onClick={() => toggle("podiums")}
            align="right"
          />
        </div>
        <div className="w-11">
          <SortTh
            label="DNF"
            active={spec?.key === "dnfs"}
            dir={spec?.dir}
            onClick={() => toggle("dnfs")}
            align="right"
          />
        </div>
      </div>
      <ol>
        {rows.map((row) => {
          const d = drivers.find((x) => x.id === row.driverId);
          const t = teams.find((x) => x.id === row.teamId);
          if (!d) return null;
          const mine = row.teamId === playerTeamId || d.id === focusDriverId;
          const focus = d.id === focusDriverId;
          const open = openId === d.id;
          return (
            <li key={d.id} className={cn(mine && "bg-accent/10", focus && "bg-accent/16")}>
              <button
                type="button"
                onClick={() => setOpenId((id) => (id === d.id ? null : d.id))}
                className="flex min-h-12 w-full items-center gap-1 px-4 py-2.5 text-left text-sm"
              >
                <span className="w-6 font-mono text-xs tabular-nums text-muted">{row.rank}</span>
                <span className="min-w-0 flex-1 truncate">
                  {d.name}
                  <span className="ml-2 text-xs text-muted">{lens.lookOf(log, row.teamId, teams)?.name}</span>
                </span>
                <span className="w-12 text-right font-mono text-sm tabular-nums">{row.points}</span>
                <span className="w-9 text-right font-mono text-xs tabular-nums text-muted">{row.wins}</span>
                <span className="w-9 text-right font-mono text-xs tabular-nums text-muted">{row.podiums}</span>
                <span className="w-11 text-right font-mono text-xs tabular-nums text-muted">{row.dnfs}</span>
              </button>
              {open ? (
                <div className="border-t border-border/70 px-4 pb-3">
                  <DriverRaceStrip
                    log={log}
                    driverId={d.id}
                    name={`${d.name} · cada GP de ${log.year}`}
                    layout="vertical"
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {!rows.length ? (
        <p className="px-4 pb-4 text-sm text-muted">Todavía no hay puntos en el mundial.</p>
      ) : null}
      {clipped ? (
        <button
          type="button"
          className="min-h-11 w-full px-4 py-2 text-xs text-muted hover:text-fg"
          onClick={() => setExpanded(true)}
        >
          Ver parrilla
        </button>
      ) : compact && expanded && ranked.length > 8 && !focusDriverId ? (
        <button
          type="button"
          className="min-h-11 w-full px-4 py-2 text-xs text-muted hover:text-fg"
          onClick={() => setExpanded(false)}
        >
          Cerrar parrilla
        </button>
      ) : null}
    </Panel>
  );
}

export function RaceClassification({
  race,
  log,
  drivers,
  teams,
  playerTeamId,
  compact,
  focusDriverId,
  hidePoints,
}: {
  race: RaceResult;
  log: SeasonLog;
  drivers: Driver[];
  teams: Team[];
  playerTeamId?: string;
  compact?: boolean;
  focusDriverId?: string;
  hidePoints?: boolean;
}) {
  const meta = trackById(race.raceId, log.calendar);
  const lens = useSponsorLens();
  const { spec, toggle } = useSort();
  const all = useMemo(
    () =>
      sortRows(race.rows, spec, (row, key) => {
        const d = drivers.find((x) => x.id === row.driverId);
        const look = lens.lookOf(log, row.teamId, teams);
        if (key === "pos") return row.dnf ? 99 : row.pos;
        if (key === "name") return d?.name ?? "";
        if (key === "team") return look?.name ?? "";
        if (key === "points") return row.points;
        return 0;
      }),
    [drivers, lens, log, race.rows, spec, teams],
  );
  const ordered = useMemo(() => {
    if (!focusDriverId) return compact ? all.slice(0, 8) : all;
    const ranked = [...race.rows].sort((a, b) => a.pos - b.pos);
    const idx = ranked.findIndex((r) => r.driverId === focusDriverId);
    const win = focusedWindow(ranked, idx < 0 ? 0 : idx, 6);
    return ranked.slice(win.start, win.end);
  }, [all, compact, focusDriverId, race.rows]);
  const rows = ordered;
  return (
    <div>
      {meta ? (
        <p className="mb-2 text-xs text-muted">
          {meta.city} · {formatRaceDate(meta)} · {kindLabel(meta.kind)} · {weatherLabel(race.weather)}
        </p>
      ) : null}
      <div className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-muted">
        <div className="w-12">
          <SortTh label="P" active={spec?.key === "pos"} dir={spec?.dir} onClick={() => toggle("pos")} />
        </div>
        <div className="min-w-0 flex-1">
          <SortTh label="Piloto" active={spec?.key === "name"} dir={spec?.dir} onClick={() => toggle("name")} />
        </div>
        <div className="w-14">
          <SortTh
            label="Pts"
            active={spec?.key === "points"}
            dir={spec?.dir}
            onClick={() => toggle("points")}
            align="right"
          />
        </div>
      </div>
      <ol>
        {rows.map((row) => {
          const d = drivers.find((x) => x.id === row.driverId);
          const look = lens.lookOf(log, row.teamId, teams);
          if (!d) return null;
          const mine = row.teamId === playerTeamId || d.id === focusDriverId;
          const focus = d.id === focusDriverId;
          return (
            <li
              key={row.driverId}
              className={cn(
                "flex items-center gap-3 rounded-md px-1 py-1.5 text-sm",
                mine && "text-fg",
                focus && "bg-accent/12",
              )}
            >
              <span className="w-10 font-mono text-xs tabular-nums text-muted">
                {row.dnf ? "DNF" : posLabel(row.pos)}
                {row.substitute ? <span className="text-accent">*</span> : null}
              </span>
              <span className="size-2 rounded-full" style={{ background: look?.color ?? "#8b9098" }} />
              <span className="min-w-0 flex-1 truncate">
                {d.name}
                <span className="ml-2 text-xs text-muted">{look?.name}</span>
                {focus ? <span className="ml-1 text-xs text-accent">tú</span> : mine ? <span className="ml-1 text-xs text-accent">tú</span> : null}
                {row.substitute ? <span className="ml-1 text-xs text-muted">reserva</span> : null}
              </span>
              <span className="font-mono text-xs tabular-nums text-muted">
                {row.dnf ? row.reason : hidePoints ? "—" : row.points}
              </span>
            </li>
          );
        })}
      </ol>
      {compact && !focusDriverId && all.length > 8 ? (
        <p className="mt-1 text-xs text-muted">+{all.length - 8} más</p>
      ) : null}
      {focusDriverId && race.rows.length > rows.length ? (
        <p className="mt-1 text-xs text-muted">
          Recorte alrededor de tu puesto · {race.rows.length - rows.length} fuera de cuadro
        </p>
      ) : null}
      {race.rows.some((r) => r.substitute) ? (
        <p className="mt-2 text-[11px] text-muted">* corrió el piloto reserva</p>
      ) : null}
    </div>
  );
}

export function RaceList({
  log,
  drivers,
  teams,
  playerTeamId,
  highlightIds,
}: {
  log: SeasonLog;
  drivers: Driver[];
  teams: Team[];
  playerTeamId?: string;
  highlightIds?: string[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const selected = log.races.find((r) => r.raceId === open);
  const selectedMeta = selected ? trackById(selected.raceId, log.calendar) : undefined;
  const teamId = playerTeamId;
  const lineup = useMemo(
    () => (teamId ? teamSeasonLineup(log, teamId, drivers) : null),
    [drivers, log, teamId],
  );
  const hadReserveStart = Boolean(
    teamId && log.races.some((race) => race.rows.some((r) => r.teamId === teamId && r.substitute)),
  );
  const showPodium = !teamId && !highlightIds?.length;

  return (
    <>
      <Panel className="overflow-hidden p-0">
        <div className="p-4 pb-2">
          <SectionLabel>Carreras {log.year}</SectionLabel>
          <p className="mb-2 text-xs text-muted">
            {log.races.length} grandes premios. Toca una para ver la parrilla.
            {showPodium ? " A la derecha, el top 3 de cada GP." : ""}
            {hadReserveStart ? " El asterisco marca al reserva." : ""}
          </p>
        </div>
        {lineup && !showPodium ? (
          <div className="flex items-center gap-2 px-4 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted">
            <span className="w-6" />
            <span className="min-w-0 flex-1">GP</span>
            {([lineup.seats[0], lineup.seats[1]] as const).map((d, i) => (
              <span key={d?.id ?? `seat-${i}`} className="w-11 text-center">
                {d?.code ?? "—"}
              </span>
            ))}
            <span className="w-11 text-center">{lineup.reserve?.code ?? "Res"}*</span>
          </div>
        ) : null}
        {showPodium ? (
          <div className="flex items-center gap-2 px-4 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted">
            <span className="w-6" />
            <span className="min-w-0 flex-1">GP</span>
            <span className="w-14 text-center">P1</span>
            <span className="w-14 text-center">P2</span>
            <span className="w-14 text-center">P3</span>
          </div>
        ) : null}
        <ol>
          {log.races.map((race, i) => {
            const meta = trackById(race.raceId, log.calendar);
            const slots = teamId && lineup && !highlightIds?.length ? teamRaceSlots(race, teamId, lineup) : null;
            const fallback = race.rows.filter((r) =>
              highlightIds?.length
                ? highlightIds.includes(r.driverId)
                : playerTeamId
                  ? r.teamId === playerTeamId
                  : r.pos <= 3,
            );
            const podium = showPodium
              ? [1, 2, 3].map((pos) => race.rows.find((r) => r.pos === pos && !r.dnf) ?? race.rows.find((r) => r.pos === pos))
              : null;
            const guest =
              slots?.reserve && lineup?.reserve && slots.reserve.driverId !== lineup.reserve.id
                ? drivers.find((d) => d.id === slots.reserve!.driverId)?.code
                : undefined;
            return (
              <li key={race.raceId}>
                <button
                  type="button"
                  onClick={() => setOpen(race.raceId)}
                  className="flex min-h-12 w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-bg-subtle"
                >
                  <span className="w-6 font-mono text-xs tabular-nums text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {meta?.name ?? race.raceId}
                    <span className="ml-2 text-xs text-muted">
                      {meta ? formatRaceDate(meta) : ""}
                      {meta?.city ? ` · ${meta.city}` : ""}
                    </span>
                  </span>
                  {podium ? (
                    <span className="flex items-center gap-0">
                      {podium.map((row, idx) => {
                        const code = row ? drivers.find((d) => d.id === row.driverId)?.code ?? "—" : "—";
                        return (
                          <span
                            key={idx}
                            className={cn(
                              "flex w-14 flex-col items-center leading-none",
                              idx === 0 && "text-ok",
                            )}
                          >
                            <span className="font-display text-lg font-semibold uppercase tracking-wide">
                              {code}
                            </span>
                            <span className="mt-0.5 font-mono text-[10px] tabular-nums text-muted">
                              {row ? racePosLabel(row.pos, row.dnf) : "—"}
                            </span>
                          </span>
                        );
                      })}
                    </span>
                  ) : slots ? (
                    <span className="flex items-center gap-0">
                      {slots.seats.map((row, idx) => (
                        <span key={lineup!.seats[idx]?.id ?? idx} className="flex w-11 justify-center">
                          <PosMark row={row} star={Boolean(row?.substitute)} />
                        </span>
                      ))}
                      <span className="flex w-11 justify-center">
                        <PosMark row={slots.reserve} star={Boolean(slots.reserve)} guestCode={guest} />
                      </span>
                    </span>
                  ) : (
                    <span className="flex gap-1.5 font-mono text-xs tabular-nums">
                      {fallback.map((r) => (
                        <span
                          key={r.driverId}
                          className={cn(r.dnf ? "text-accent" : r.pos <= 3 ? "text-ok" : "text-muted")}
                        >
                          {racePosLabel(r.pos, r.dnf)}
                          {r.substitute ? "*" : ""}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </Panel>
      <Modal
        open={Boolean(selected)}
        title={selectedMeta ? selectedMeta.name : "Carrera"}
        onClose={() => setOpen(null)}
        wide
      >
        {selected ? (
          <RaceClassification
            race={selected}
            log={log}
            drivers={drivers}
            teams={teams}
            playerTeamId={playerTeamId}
          />
        ) : null}
      </Modal>
    </>
  );
}

export function TeamGpTable({
  log,
  team,
  drivers,
}: {
  log: SeasonLog;
  team: Team;
  drivers: Driver[];
}) {
  const lineup = useMemo(() => teamSeasonLineup(log, team.id, drivers), [drivers, log, team.id]);
  const seatCols = [lineup.seats[0] ?? null, lineup.seats[1] ?? null];
  const reserveCols = lineup.reserves.length ? lineup.reserves : [null];

  return (
    <div className="pt-1">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] table-fixed text-left text-sm">
          <thead>
            <tr className="border-b border-border text-[10px] font-medium uppercase tracking-wide text-muted">
              <th className="w-[38%] py-2 pr-2 font-medium">GP</th>
              {seatCols.map((d, i) => (
                <th key={d?.id ?? `seat-${i}`} className="w-[18%] px-1 py-2 text-center font-medium">
                  <span className="block truncate">{d?.code ?? "—"}</span>
                  {d ? (
                    <span className="mt-0.5 block truncate font-normal normal-case tracking-normal text-muted">
                      {d.name.split(" ").slice(-1)[0]}
                    </span>
                  ) : null}
                </th>
              ))}
              {reserveCols.map((d, i) => (
                <th key={d?.id ?? `res-${i}`} className="w-[13%] px-1 py-2 text-center font-medium">
                  <span className="block truncate">{d?.code ?? "Res"}</span>
                  <span className="mt-0.5 block truncate font-normal normal-case tracking-normal text-muted">
                    {reserveCols.length > 1 ? `res. ${i + 1}` : "reserva"}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {log.races.map((race) => {
              const meta = trackById(race.raceId, log.calendar);
              const slots = teamRaceSlots(race, team.id, lineup);
              const place =
                meta && meta.city && meta.name && meta.city !== meta.name
                  ? `${meta.name} · ${meta.city}`
                  : (meta?.name ?? meta?.city ?? race.raceId);
              return (
                <tr key={race.raceId} className="border-b border-border/50 last:border-b-0">
                  <td className="py-2 pr-2 align-middle">
                    <p className="truncate font-medium leading-tight">{meta?.name ?? race.raceId}</p>
                    <p className="truncate text-xs leading-tight text-muted">
                      {meta?.city ?? ""}
                      {meta?.country ? ` · ${meta.country}` : ""}
                    </p>
                    <span className="sr-only">{place}</span>
                  </td>
                  {slots.seats.map((row, idx) => {
                    const titular = seatCols[idx];
                    const standIn =
                      row && titular && row.driverId !== titular.id
                        ? drivers.find((d) => d.id === row.driverId)?.code
                        : undefined;
                    return (
                      <td key={titular?.id ?? idx} className="px-1 py-2 text-center align-middle">
                        <PosMark row={row} star={Boolean(row?.substitute)} guestCode={standIn} />
                      </td>
                    );
                  })}
                  {reserveCols.map((expected, i) => {
                    const row = slots.reserves[i] ?? (i === 0 ? slots.reserve : null);
                    const guest =
                      row && expected && row.driverId !== expected.id
                        ? drivers.find((d) => d.id === row.driverId)
                        : undefined;
                    return (
                      <td key={expected?.id ?? `res-cell-${i}`} className="px-1 py-2 text-center align-middle">
                        <PosMark row={row} guestCode={guest?.code} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-muted">
        Filas = grandes premios. Las reservas solo aparecen si sustituyeron en ese GP.
      </p>
    </div>
  );
}

export function DriverRaceStrip({
  log,
  driverId,
  name,
  layout = "horizontal",
}: {
  log: SeasonLog;
  driverId: string;
  name?: string;
  layout?: "horizontal" | "vertical";
}) {
  if (layout === "vertical") {
    return (
      <div className="py-2">
        {name ? <p className="mb-2 text-sm font-medium">{name}</p> : null}
        <ol className="flex flex-col">
          {log.races.map((race, i) => {
            const row = race.rows.find((r) => r.driverId === driverId);
            const meta = trackById(race.raceId, log.calendar);
            return (
              <li
                key={race.raceId}
                className="flex min-h-10 items-center gap-3 border-b border-border/50 py-1.5 last:border-b-0"
              >
                <span className="w-6 font-mono text-[11px] tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  {meta?.name ?? race.raceId}
                  <span className="ml-1.5 text-xs text-muted">
                    {meta ? formatRaceDate(meta) : ""}
                    {meta?.country ? ` · ${meta.country}` : ""}
                  </span>
                </span>
                <span
                  className={cn(
                    "w-12 text-right font-display text-sm font-semibold tabular-nums",
                    row?.dnf && "text-accent",
                    row && !row.dnf && row.pos === 1 && "text-ok",
                    !row && "text-muted",
                  )}
                >
                  {row ? racePosLabel(row.pos, row.dnf) : "—"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className="py-2">
      {name ? <p className="mb-2 text-sm font-medium">{name}</p> : null}
      <div className="flex gap-1 overflow-x-auto pb-1">
        {log.races.map((race) => {
          const row = race.rows.find((r) => r.driverId === driverId);
          const meta = trackById(race.raceId, log.calendar);
          return (
            <div
              key={race.raceId}
              className="min-w-12 rounded-md bg-bg-subtle px-1.5 py-1.5 text-center"
              title={meta ? `${meta.name} · ${meta.city}` : race.raceId}
            >
              <p className="font-mono text-[10px] uppercase tracking-wide text-muted">
                {meta?.country ?? race.raceId.slice(0, 3)}
              </p>
              <p
                className={cn(
                  "font-display text-sm font-semibold tabular-nums",
                  row?.dnf && "text-accent",
                  row && !row.dnf && row.pos === 1 && "text-ok",
                )}
              >
                {row ? racePosLabel(row.pos, row.dnf) : "—"}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DriverSeasonChip({
  log,
  driver,
  role,
}: {
  log: SeasonLog;
  driver: Driver;
  role: "titular" | "reserva";
}) {
  const wdc = log.wdc.find((r) => r.driverId === driver.id);
  const pos = wdc ? log.wdc.findIndex((r) => r.driverId === driver.id) + 1 : 0;
  const starts = wdc?.starts ?? log.races.filter((r) => r.rows.some((row) => row.driverId === driver.id)).length;
  return (
    <div className="min-w-0 rounded-lg bg-bg-subtle px-3 py-2">
      <p className="truncate text-sm font-medium">{driver.name}</p>
      <p className="text-[11px] text-muted">
        {role === "reserva" ? "Reserva" : "Titular"}
        {pos ? ` · ${posLabel(pos)}` : ""}
        {starts ? ` · ${starts} GP${starts === 1 ? "" : "s"}` : " · no corrió"}
      </p>
      {wdc ? (
        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
          {wdc.points} pts · {wdc.wins}V · {wdc.podiums}P · {wdc.dnfs}DNF
        </p>
      ) : null}
    </div>
  );
}

export function ConstructorSeasonDetail({
  log,
  team,
  drivers,
}: {
  log: SeasonLog;
  team: Team;
  drivers: Driver[];
}) {
  const lineup = useMemo(() => teamSeasonLineup(log, team.id, drivers), [drivers, log, team.id]);
  const lens = useSponsorLens();
  if (!lineup.seats.length && !lineup.reserves.length) {
    return (
      <p className="py-2 text-sm text-muted">
        Nadie corrió con {lens.lookOf(log, team.id, [team])?.name ?? team.name} este año.
      </p>
    );
  }
  return (
    <div className="pt-2">
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {lineup.seats.map((d) => (
          <DriverSeasonChip key={d.id} log={log} driver={d} role="titular" />
        ))}
        {lineup.reserves.length ? (
          lineup.reserves.map((d) => <DriverSeasonChip key={d.id} log={log} driver={d} role="reserva" />)
        ) : (
          <div className="min-w-0 rounded-lg bg-bg-subtle px-3 py-2">
            <p className="text-sm font-medium text-muted">Sin reserva</p>
            <p className="text-[11px] text-muted">Nadie cubrió bajas este año.</p>
          </div>
        )}
      </div>
      <TeamGpTable log={log} team={team} drivers={drivers} />
    </div>
  );
}

export function ConstructorHistory({
  archive,
  teams,
  drivers,
  playerTeamId,
}: {
  archive: SeasonLog[];
  teams: Team[];
  drivers: Driver[];
  playerTeamId?: string;
}) {
  const years = archiveYears(archive);
  const lens = useSponsorLens();
  const [openId, setOpenId] = useState<string | null>(null);
  const [openYear, setOpenYear] = useState<number | null>(null);
  if (!years.length) return null;

  const ids = new Set<string>();
  for (const a of years) for (const r of a.wcc) ids.add(r.teamId);
  for (const t of teams) if (t.active || ids.has(t.id)) ids.add(t.id);
  const rows = [...ids]
    .map((id) => teams.find((t) => t.id === id))
    .filter((t): t is Team => Boolean(t))
    .sort((a, b) => {
      const pa = constructorCareer(years, a.id).reduce((s, r) => s + r.points, 0);
      const pb = constructorCareer(years, b.id).reduce((s, r) => s + r.points, 0);
      return pb - pa;
    });
  const openTeam = openId ? teams.find((t) => t.id === openId) : undefined;
  const career = openTeam ? constructorCareer(years, openTeam.id) : [];
  const season = openTeam && openYear ? years.find((y) => y.year === openYear) : undefined;
  const seasonStats = season && openTeam ? constructorYearStats(season, openTeam.id) : null;

  const selectTeam = (id: string) => {
    setOpenId((cur) => {
      if (cur === id) {
        setOpenYear(null);
        return null;
      }
      setOpenYear(null);
      return id;
    });
  };

  return (
    <Panel className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <SectionLabel>Puntos de constructores</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          Toca una escudería para el año a año. Toca un año para ver quién corrió y las carreras.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="sticky left-0 z-10 bg-bg-elevated px-4 py-2 font-medium">Equipo</th>
              {years.map((y) => (
                <th key={y.year} className="px-2 py-2 text-center font-mono font-medium">
                  {y.year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr
                key={t.id}
                className={cn(
                  "border-b border-border/60",
                  t.id === playerTeamId && "bg-accent/10",
                  openId === t.id && "bg-bg-subtle",
                )}
              >
                <td className="sticky left-0 z-10 bg-bg-elevated px-0">
                  <button
                    type="button"
                    onClick={() => selectTeam(t.id)}
                    className="flex min-h-11 w-full items-center px-4 py-2 text-left"
                  >
                    <span className="mr-2 inline-block size-2 rounded-full" style={{ background: t.color }} />
                    <span className="truncate">{lens.nameOf(t)}</span>
                  </button>
                </td>
                {years.map((y) => {
                  const stats = constructorYearStats(y, t.id);
                  return (
                    <td key={y.year} className="px-1 py-1 text-center">
                      {stats ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenId(t.id);
                            setOpenYear(y.year);
                          }}
                          className="min-h-11 min-w-12 rounded-md px-1 hover:bg-bg-subtle"
                        >
                          <span className="block font-mono text-sm tabular-nums text-fg">{stats.points}</span>
                          <span className="block font-mono text-[10px] text-muted">{posLabel(stats.pos)}</span>
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-muted">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {openTeam ? (
        <div className="border-t border-border px-4 pb-4">
          <p className="pt-3 font-medium">{lens.nameOf(openTeam)}</p>
          <p className="text-xs text-muted">Temporadas en el mundial. Toca un año para el desglose de GPs.</p>
          <ol className="mt-2 flex flex-col">
            {[...career].reverse().map((row) => (
              <li key={row.year}>
                <button
                  type="button"
                  onClick={() => setOpenYear((y) => (y === row.year ? null : row.year))}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 py-2 text-left text-sm",
                    openYear === row.year && "text-fg",
                  )}
                >
                  <span className="w-12 font-mono text-xs text-muted">{row.year}</span>
                  <span className="w-10 font-mono text-xs tabular-nums">{posLabel(row.pos)}</span>
                  <span className="flex-1 font-mono text-sm tabular-nums">{row.points} pts</span>
                  <span className="text-xs text-muted">
                    {row.wins}V · {row.podiums}P · {row.dnfs}DNF
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {season && seasonStats ? (
            <div className="mt-2 border-t border-border/70 pt-3">
              <p className="mb-1 flex items-center gap-2 text-sm font-medium">
                <YearMark log={season} teamId={openTeam.id} teams={teams} />
                <span>
                  · {season.year} · {posLabel(seasonStats.pos)} · {seasonStats.points} pts
                </span>
              </p>
              <ConstructorSeasonDetail log={season} team={openTeam} drivers={drivers} />
            </div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

export function DriverHistory({
  archive,
  drivers,
  teams,
  playerTeamId,
}: {
  archive: SeasonLog[];
  drivers: Driver[];
  teams: Team[];
  playerTeamId?: string;
}) {
  const years = archiveYears(archive);
  const lens = useSponsorLens();
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [openYear, setOpenYear] = useState<number | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [query]);

  if (!years.length) return null;

  const ids = new Set<string>();
  for (const a of years) for (const r of a.wdc) ids.add(r.driverId);
  const rows = [...ids]
    .map((id) => drivers.find((d) => d.id === id))
    .filter((d): d is Driver => Boolean(d))
    .map((d) => {
      const career = driverCareer(years, d.id);
      const points = career.reduce((s, r) => s + r.points, 0);
      const wins = career.reduce((s, r) => s + r.wins, 0);
      const titles = career.filter((r) => r.pos === 1).length;
      return { d, career, points, wins, titles };
    })
    .sort((a, b) => b.titles - a.titles || b.points - a.points || b.wins - a.wins);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? rows.filter((r) => r.d.name.toLowerCase().includes(q) || r.d.code.toLowerCase().includes(q))
    : rows;
  const sliced = pageSlice(filtered, page, DRIVERS_PER_PAGE);
  const shown = sliced.items;
  const open = rows.find((r) => r.d.id === openId);
  const season = open && openYear ? years.find((y) => y.year === openYear) : undefined;

  return (
    <Panel className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <SectionLabel>Pilotos, temporada a temporada</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          Posición mundial por año. Toca un piloto para el desglose; un año para sus puestos en cada GP.
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar piloto"
          className="mb-2 h-11 w-full rounded-md bg-bg-subtle px-3 text-sm text-fg placeholder:text-muted"
        />
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="sticky left-0 z-10 bg-bg-elevated px-4 py-2 font-medium">Piloto</th>
              {years.map((y) => (
                <th key={y.year} className="px-2 py-2 text-center font-mono font-medium">
                  {y.year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ d, career, titles }) => {
              const mine = career.some((c) => c.teamId === playerTeamId);
              const byYear = new Map(career.map((c) => [c.year, c]));
              return (
                <tr
                  key={d.id}
                  className={cn("border-b border-border/60", mine && "bg-accent/10", openId === d.id && "bg-bg-subtle")}
                >
                  <td className="sticky left-0 z-10 bg-bg-elevated px-0">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenId((id) => (id === d.id ? null : d.id));
                        setOpenYear(null);
                      }}
                      className="flex min-h-11 w-full min-w-32 items-center px-4 py-2 text-left"
                    >
                      <span className="truncate">{d.name}</span>
                      {titles ? <span className="ml-1 font-mono text-[10px] text-ok">{titles}★</span> : null}
                    </button>
                  </td>
                  {years.map((y) => {
                    const stats = byYear.get(y.year);
                    return (
                      <td key={y.year} className="px-1 py-1 text-center">
                        {stats ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenId(d.id);
                              setOpenYear(y.year);
                            }}
                            className="min-h-11 min-w-10 rounded-md px-1 font-mono text-xs tabular-nums hover:bg-bg-subtle"
                          >
                            {posLabel(stats.pos)}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-muted">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="px-4 pt-2 text-xs text-muted">
        {filtered.length} piloto{filtered.length === 1 ? "" : "s"} · {DRIVERS_PER_PAGE} por página
      </p>
      <Pager page={sliced.page} pages={sliced.pages} onPage={setPage} />
      {open ? (
        <div className="border-t border-border px-4 pb-4">
          <p className="pt-3 font-medium">{open.d.name}</p>
          <p className="text-xs text-muted">
            {open.titles} títulos · {open.wins} victorias · {open.points} pts de carrera
          </p>
          <ol className="mt-2 flex flex-col">
            {[...open.career].reverse().map((row) => {
              return (
                <li key={row.year}>
                  <button
                    type="button"
                    onClick={() => setOpenYear((y) => (y === row.year ? null : row.year))}
                    className="flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left text-sm"
                  >
                    <span className="w-12 font-mono text-xs text-muted">{row.year}</span>
                    <span className="flex min-w-28 items-center gap-1.5">
                      <YearMark log={years.find((y) => y.year === row.year)} teamId={row.teamId} teams={teams} />
                    </span>
                    <span className="w-10 font-mono text-xs">{posLabel(row.pos)}</span>
                    <span className="flex-1 font-mono text-sm tabular-nums">{row.points} pts</span>
                    <span className="text-xs text-muted">
                      {row.wins}V · {row.podiums}P · {row.dnfs}DNF · {row.starts} GP
                      {row.best ? ` · mejor ${posLabel(row.best)}` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {season ? (
            <div className="mt-1 border-t border-border/70">
              <DriverRaceStrip log={season} driverId={open.d.id} name={`${open.d.name} · ${season.year}`} layout="vertical" />
            </div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

export function VenueHistory({
  archive,
  drivers,
  teams,
  playerTeamId,
}: {
  archive: SeasonLog[];
  drivers: Driver[];
  teams: Team[];
  playerTeamId?: string;
}) {
  const years = archiveYears(archive);
  const [onlyHosted, setOnlyHosted] = useState(false);
  const [picked, setPicked] = useState<{ trackId: string; year: number } | null>(null);
  if (!years.length) return null;

  const hostedIds = new Set<string>();
  for (const y of years) {
    for (const r of y.calendar) hostedIds.add(r.id);
    for (const r of y.races) hostedIds.add(r.raceId);
  }

  const tracks = [...TRACK_POOL].sort((a, b) => a.slot - b.slot || a.name.localeCompare(b.name, "es"));
  const visible = onlyHosted ? tracks.filter((t) => hostedIds.has(t.id)) : tracks;
  const never = tracks.filter((t) => !hostedIds.has(t.id));

  const selectedLog = picked ? years.find((y) => y.year === picked.year) : undefined;
  const selectedRace = selectedLog?.races.find((r) => r.raceId === picked?.trackId);
  const selectedMeta = picked ? trackById(picked.trackId, selectedLog?.calendar) : undefined;

  const cellFor = (trackId: string, log: SeasonLog) => {
    const race = log.races.find((r) => r.raceId === trackId);
    const onCal = log.calendar.some((r) => r.id === trackId);
    return { race, onCal };
  };

  return (
    <>
      <Panel className="overflow-hidden p-0">
        <div className="p-4 pb-2">
          <SectionLabel>Circuitos año a año</SectionLabel>
          <p className="mb-2 text-xs text-muted">
            Cada celda muestra el día/mes en que se corrió. Toca una fecha para ver la clasificación de ese lugar y año.
          </p>
          <div className="mb-2 grid grid-cols-2 gap-1 rounded-md bg-bg-subtle p-1">
            <button
              type="button"
              onClick={() => setOnlyHosted(false)}
              className={cn("min-h-11 rounded-md text-sm", !onlyHosted ? "bg-bg-elevated text-fg" : "text-muted")}
            >
              Todos ({tracks.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyHosted(true)}
              className={cn("min-h-11 rounded-md text-sm", onlyHosted ? "bg-bg-elevated text-fg" : "text-muted")}
            >
              Con GP ({hostedIds.size})
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th className="sticky left-0 z-10 bg-bg-elevated px-4 py-2 font-medium">Lugar</th>
                {years.map((y) => (
                  <th key={y.year} className="px-2 py-2 text-center font-mono font-medium">
                    {y.year}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr key={t.id} className={cn("border-b border-border/60", !hostedIds.has(t.id) && "opacity-60")}>
                  <td className="sticky left-0 z-10 bg-bg-elevated px-4 py-2">
                    <p className="truncate font-medium">{t.name}</p>
                    <p className="truncate text-[11px] text-muted">
                      {t.city} · {t.country}
                    </p>
                  </td>
                  {years.map((y) => {
                    const { race, onCal } = cellFor(t.id, y);
                    const hosted = Boolean(race) || onCal;
                    const cal = y.calendar.find((r) => r.id === t.id) ?? (race ? trackById(race.raceId, y.calendar) : undefined);
                    return (
                      <td key={y.year} className="px-1 py-1 text-center">
                        {hosted ? (
                          <button
                            type="button"
                            disabled={!race}
                            onClick={() => race && setPicked({ trackId: t.id, year: y.year })}
                            className={cn(
                              "grid min-h-11 min-w-12 place-items-center rounded-md font-mono text-[11px] tabular-nums",
                              race ? "bg-ok/15 text-ok hover:bg-ok/25" : "text-muted",
                            )}
                            title={
                              cal
                                ? `${t.name} ${y.year} · ${formatRaceDate(cal)}`
                                : `${t.name} ${y.year}`
                            }
                          >
                            {cal ? formatRaceDate(cal) : "—"}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-muted">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!onlyHosted && never.length ? (
          <p className="px-4 py-3 text-xs text-muted">
            {never.length} sedes del banco mundial aún no han albergado un GP en esta carrera.
          </p>
        ) : null}
      </Panel>
      <Modal
        open={Boolean(selectedRace)}
        title={selectedMeta && picked ? `${selectedMeta.name} · ${picked.year}` : "Carrera"}
        onClose={() => setPicked(null)}
        wide
      >
        {selectedRace && selectedLog ? (
          <RaceClassification
            race={selectedRace}
            log={selectedLog}
            drivers={drivers}
            teams={teams}
            playerTeamId={playerTeamId}
          />
        ) : null}
      </Modal>
    </>
  );
}

export function ConstructorAllTime({
  archive,
  teams,
  playerTeamId,
}: {
  archive: SeasonLog[];
  teams: Team[];
  playerTeamId?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const lens = useSponsorLens();
  const { spec, toggle } = useSort();
  const raw = useMemo(() => constructorAllTime(archive), [archive]);
  const years = archiveYears(archive);
  const ranked = useMemo(
    () =>
      sortRows(
        raw.map((row, i) => ({ ...row, rank: i + 1 })),
        spec,
        (row, key) => {
          const t = teams.find((x) => x.id === row.teamId);
          if (key === "pos") return row.rank;
          if (key === "name") return lens.nameOf(t) || t?.name || "";
          if (key === "points") return row.points;
          if (key === "titles") return row.titles;
          if (key === "wins") return row.wins;
          if (key === "seasons") return row.seasons;
          return 0;
        },
      ),
    [lens, raw, spec, teams],
  );

  useEffect(() => {
    setPage(0);
  }, [spec]);

  const sliced = pageSlice(ranked, page, 16);

  if (!raw.length) return null;

  return (
    <Panel className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <SectionLabel>Palmarés de constructores</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          Suma de todos los puntos, títulos y victorias. Toca una columna para ordenar. Toca un equipo para el desglose.
        </p>
      </div>
      <div className="flex items-center gap-1 px-2 text-[10px] font-medium uppercase tracking-wide text-muted">
        <div className="w-10">
          <SortTh label="P" active={spec?.key === "pos"} dir={spec?.dir} onClick={() => toggle("pos")} />
        </div>
        <div className="min-w-0 flex-1">
          <SortTh label="Equipo" active={spec?.key === "name"} dir={spec?.dir} onClick={() => toggle("name")} />
        </div>
        <div className="w-14">
          <SortTh
            label="Pts"
            active={spec?.key === "points"}
            dir={spec?.dir}
            onClick={() => toggle("points")}
            align="right"
          />
        </div>
        <div className="w-10">
          <SortTh
            label="★"
            active={spec?.key === "titles"}
            dir={spec?.dir}
            onClick={() => toggle("titles")}
            align="right"
          />
        </div>
        <div className="w-10">
          <SortTh label="V" active={spec?.key === "wins"} dir={spec?.dir} onClick={() => toggle("wins")} align="right" />
        </div>
        <div className="w-12">
          <SortTh
            label="Temp"
            active={spec?.key === "seasons"}
            dir={spec?.dir}
            onClick={() => toggle("seasons")}
            align="right"
          />
        </div>
      </div>
      <ol>
        {sliced.items.map((row) => {
          const t = teams.find((x) => x.id === row.teamId);
          if (!t) return null;
          const mine = t.id === playerTeamId;
          const open = openId === t.id;
          const career = open ? constructorCareer(years, t.id) : [];
          return (
            <li key={t.id} className={cn(mine && "bg-accent/10")}>
              <button
                type="button"
                onClick={() => setOpenId((id) => (id === t.id ? null : t.id))}
                className="flex min-h-12 w-full items-center gap-2 px-4 py-2.5 text-left text-sm"
              >
                <span className="w-6 font-mono text-xs tabular-nums text-muted">{row.rank}</span>
                <span className="size-2 shrink-0 rounded-full" style={{ background: t.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{lens.nameOf(t)}</span>
                  <span className="block text-[11px] text-muted">mejor {posLabel(row.best)}</span>
                </span>
                <span className="w-12 text-right font-mono text-sm tabular-nums">{row.points}</span>
                <span className={cn("w-8 text-right font-mono text-xs tabular-nums", row.titles ? "text-ok" : "text-muted")}>
                  {row.titles}
                </span>
                <span className="w-8 text-right font-mono text-xs tabular-nums text-muted">{row.wins}</span>
                <span className="w-10 text-right font-mono text-xs tabular-nums text-muted">{row.seasons}</span>
              </button>
              {open ? (
                <ol className="border-t border-border/70 px-4 pb-3">
                  {[...career].reverse().map((y) => (
                    <li key={y.year} className="flex min-h-10 items-center gap-3 py-1.5 text-sm">
                      <span className="w-12 font-mono text-xs text-muted">{y.year}</span>
                      <span className="w-10 font-mono text-xs tabular-nums">{posLabel(y.pos)}</span>
                      <span className="flex-1 font-mono text-sm tabular-nums">{y.points} pts</span>
                      <span className="text-xs text-muted">{y.wins}V</span>
                    </li>
                  ))}
                </ol>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Pager page={sliced.page} pages={sliced.pages} onPage={setPage} />
    </Panel>
  );
}

export function DriverAllTime({
  archive,
  drivers,
  teams,
  playerTeamId,
}: {
  archive: SeasonLog[];
  drivers: Driver[];
  teams: Team[];
  playerTeamId?: string;
}) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const lens = useSponsorLens();
  const { spec, toggle } = useSort();
  const years = archiveYears(archive);
  const rows = useMemo(() => driverAllTime(archive), [archive]);
  const playerDriverIds = useMemo(() => {
    const ids = new Set<string>();
    if (!playerTeamId) return ids;
    for (const log of archive) {
      for (const r of log.wdc) if (r.teamId === playerTeamId) ids.add(r.driverId);
    }
    return ids;
  }, [archive, playerTeamId]);

  const enriched = useMemo(() => {
    return rows
      .map((row, i) => {
        const d = drivers.find((x) => x.id === row.driverId);
        const t = teams.find((x) => x.id === row.teamId);
        return d ? { row, d, t, rank: i + 1 } : null;
      })
      .filter((x): x is { row: (typeof rows)[number]; d: Driver; t: Team | undefined; rank: number } => Boolean(x));
  }, [drivers, rows, teams]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? enriched.filter(
        (r) =>
          r.d.name.toLowerCase().includes(q) ||
          r.d.code.toLowerCase().includes(q) ||
          (r.t ? lens.nameOf(r.t).toLowerCase().includes(q) : false) ||
          (r.t?.shortName.toLowerCase().includes(q) ?? false) ||
          (r.t?.name.toLowerCase().includes(q) ?? false),
      )
    : enriched;

  const sorted = useMemo(
    () =>
      sortRows(filtered, spec, (item, key) => {
        if (key === "pos") return item.rank;
        if (key === "name") return item.d.name;
        if (key === "points") return item.row.points;
        if (key === "titles") return item.row.titles;
        if (key === "wins") return item.row.wins;
        if (key === "starts") return item.row.starts;
        if (key === "seasons") return item.row.seasons;
        return 0;
      }),
    [filtered, spec],
  );

  useEffect(() => {
    setPage(0);
  }, [query, spec]);

  const sliced = pageSlice(sorted, page, DRIVERS_PER_PAGE);

  if (!rows.length) return null;

  return (
    <Panel className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <SectionLabel>Palmarés de pilotos</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          Puntos, títulos, victorias y temporadas de todos los mundiales. Toca una columna para ordenar.
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar piloto"
          className="mb-2 h-11 w-full rounded-md bg-bg-subtle px-3 text-sm text-fg placeholder:text-muted"
        />
      </div>
      <div className="flex items-center gap-1 px-2 text-[10px] font-medium uppercase tracking-wide text-muted">
        <div className="w-10">
          <SortTh label="P" active={spec?.key === "pos"} dir={spec?.dir} onClick={() => toggle("pos")} />
        </div>
        <div className="min-w-0 flex-1">
          <SortTh label="Piloto" active={spec?.key === "name"} dir={spec?.dir} onClick={() => toggle("name")} />
        </div>
        <div className="w-14">
          <SortTh
            label="Pts"
            active={spec?.key === "points"}
            dir={spec?.dir}
            onClick={() => toggle("points")}
            align="right"
          />
        </div>
        <div className="w-10">
          <SortTh
            label="★"
            active={spec?.key === "titles"}
            dir={spec?.dir}
            onClick={() => toggle("titles")}
            align="right"
          />
        </div>
        <div className="w-10">
          <SortTh label="V" active={spec?.key === "wins"} dir={spec?.dir} onClick={() => toggle("wins")} align="right" />
        </div>
        <div className="w-12">
          <SortTh
            label="GP"
            active={spec?.key === "starts"}
            dir={spec?.dir}
            onClick={() => toggle("starts")}
            align="right"
          />
        </div>
        <div className="w-12">
          <SortTh
            label="Temp"
            active={spec?.key === "seasons"}
            dir={spec?.dir}
            onClick={() => toggle("seasons")}
            align="right"
          />
        </div>
      </div>
      <ol>
        {sliced.items.map(({ row, d, t, rank }) => {
          const mine = playerDriverIds.has(d.id);
          const open = openId === d.id;
          const career = open ? driverCareer(years, d.id) : [];
          return (
            <li key={d.id} className={cn(mine && "bg-accent/10")}>
              <button
                type="button"
                onClick={() => setOpenId((id) => (id === d.id ? null : d.id))}
                className="flex min-h-12 w-full items-center gap-2 px-4 py-2.5 text-left text-sm"
              >
                <span className="w-6 font-mono text-xs tabular-nums text-muted">{rank}</span>
                <span className="min-w-0 flex-1 truncate">
                  {d.name}
                  <span className="ml-2 text-xs text-muted">{t ? lens.nameOf(t) : ""}</span>
                </span>
                <span className="w-12 text-right font-mono text-sm tabular-nums">{row.points}</span>
                <span className={cn("w-8 text-right font-mono text-xs tabular-nums", row.titles ? "text-ok" : "text-muted")}>
                  {row.titles}
                </span>
                <span className="w-8 text-right font-mono text-xs tabular-nums text-muted">{row.wins}</span>
                <span className="w-10 text-right font-mono text-xs tabular-nums text-muted">{row.starts}</span>
                <span className="w-10 text-right font-mono text-xs tabular-nums text-muted">{row.seasons}</span>
              </button>
              {open ? (
                <ol className="border-t border-border/70 px-4 pb-3">
                  <li className="py-2 text-xs text-muted">
                    {row.seasons} temp. · {row.podiums} podios · {row.dnfs} DNF · mejor {posLabel(row.best)}
                  </li>
                  {[...career].reverse().map((y) => {
                    return (
                      <li key={y.year} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
                        <span className="w-12 font-mono text-xs text-muted">{y.year}</span>
                        <span className="flex min-w-28 items-center gap-1.5">
                          <YearMark log={years.find((log) => log.year === y.year)} teamId={y.teamId} teams={teams} />
                        </span>
                        <span className="w-10 font-mono text-xs">{posLabel(y.pos)}</span>
                        <span className="flex-1 font-mono text-sm tabular-nums">{y.points} pts</span>
                        <span className="text-xs text-muted">
                          {y.wins}V · {y.starts} GP
                        </span>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="px-4 pt-2 text-xs text-muted">
        {sorted.length} piloto{sorted.length === 1 ? "" : "s"} · {DRIVERS_PER_PAGE} por página
      </p>
      <Pager page={sliced.page} pages={sliced.pages} onPage={setPage} />
    </Panel>
  );
}

export function ChampionRaces({
  log,
  drivers,
  teams,
}: {
  log: SeasonLog;
  drivers: Driver[];
  teams: Team[];
}) {
  const wdc = log.wdc[0];
  const wcc = log.wcc[0];
  const champ = wdc ? drivers.find((d) => d.id === wdc.driverId) : undefined;
  const team = wcc ? teams.find((t) => t.id === wcc.teamId) : undefined;
  const champTeam = champ ? teams.find((t) => t.id === (wdc?.teamId ?? champ.teamId)) : undefined;
  const lens = useSponsorLens();
  const champLook = champ ? lens.lookOf(log, wdc?.teamId ?? champ.teamId, teams) : undefined;
  const wccLook = team ? lens.lookOf(log, team.id, teams) : undefined;

  return (
    <div className="mt-4 flex flex-col gap-4">
      <Panel className="overflow-hidden p-4">
        <SectionLabel>Campeón de pilotos</SectionLabel>
        <p className="mb-1 font-display text-2xl font-semibold tracking-tight">{champ?.name ?? "—"}</p>
        <p className="mb-3 text-sm text-muted">
          {champ?.code ?? ""}
          {champLook?.name ? ` · ${champLook.name}` : champTeam ? ` · ${lens.nameOf(champTeam)}` : ""}
          {wdc ? ` · ${wdc.points} pts · ${wdc.wins}V · ${wdc.podiums}P` : ""}
        </p>
        {champ ? (
          <DriverRaceStrip log={log} driverId={champ.id} name={`Cada GP de ${log.year}`} layout="vertical" />
        ) : (
          <p className="text-sm text-muted">No hay campeón de pilotos registrado.</p>
        )}
      </Panel>
      {team ? (
        <Panel className="overflow-hidden p-4">
          <SectionLabel>Campeón de constructores</SectionLabel>
          <p className="mb-1 flex items-center gap-2 font-display text-2xl font-semibold tracking-tight">
            <span className="size-3 rounded-full" style={{ background: wccLook?.color ?? team.color }} />
            {wccLook?.name ?? lens.nameOf(team)}
          </p>
          <p className="mb-3 text-sm text-muted">
            {wcc ? `${wcc.points} pts · ${wcc.wins} victoria${wcc.wins === 1 ? "" : "s"}` : ""}
          </p>
          <TeamGpTable log={log} team={team} drivers={drivers} />
        </Panel>
      ) : (
        <Panel className="p-4">
          <SectionLabel>Campeón de constructores</SectionLabel>
          <p className="mt-2 text-sm text-muted">No hay campeón de constructores registrado.</p>
        </Panel>
      )}
    </div>
  );
}

