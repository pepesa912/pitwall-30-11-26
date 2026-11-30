import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { combinedSeasonLogs, posLabel, teamById } from "@/lib/game/format";
import { isDriverMode, isSpectator } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";
import { Lights, Panel, SectionLabel, useSponsorLens } from "./widgets";
import {
  ConstructorAllTime,
  ConstructorHistory,
  DriverAllTime,
  DriverHistory,
  RaceList,
  TeamGpTable,
  VenueHistory,
  WccTable,
  WdcTable,
} from "./Results";

type Slice = "pilotos" | "constructores" | "carreras" | "historial";
type HistorySlice = "piloto" | "tp" | "palmares" | "wcc" | "wdc" | "circuitos";

function YearPicker({
  years,
  value,
  onChange,
}: {
  years: number[];
  value: number;
  onChange: (year: number) => void;
}) {
  const selectedRef = useRef<HTMLButtonElement>(null);
  const chronological = useMemo(() => [...years].sort((a, b) => a - b), [years]);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    selectedRef.current?.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: reduce ? "auto" : "smooth",
    });
  }, [value]);

  if (chronological.length <= 1) return null;

  const idx = chronological.indexOf(value);
  const older = idx > 0 ? chronological[idx - 1] : undefined;
  const newer = idx >= 0 && idx < chronological.length - 1 ? chronological[idx + 1] : undefined;

  return (
    <div className="rounded-lg bg-bg-subtle p-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Año anterior"
          disabled={!older}
          onClick={() => older && onChange(older)}
          className="grid size-11 shrink-0 place-items-center rounded-md text-muted disabled:opacity-30"
        >
          <ChevronLeft className="size-4" />
        </button>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {chronological.map((y) => {
            const selected = y === value;
            return (
              <button
                key={y}
                ref={selected ? selectedRef : undefined}
                type="button"
                onClick={() => onChange(y)}
                className={cn(
                  "min-h-11 min-w-14 shrink-0 rounded-md px-3 font-mono text-sm tabular-nums",
                  selected ? "bg-bg-elevated text-fg" : "text-muted",
                )}
              >
                {y}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label="Año siguiente"
          disabled={!newer}
          onClick={() => newer && onChange(newer)}
          className="grid size-11 shrink-0 place-items-center rounded-md text-muted disabled:opacity-30"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function Tables() {
  const world = useGame();
  const personal = !isSpectator(world);
  const [slice, setSlice] = useState<Slice>("pilotos");
  const [historySlice, setHistorySlice] = useState<HistorySlice>(personal ? "piloto" : "palmares");
  const [pickedYear, setPickedYear] = useState<number | null>(null);

  const logs = useMemo(
    () => combinedSeasonLogs(world.seasonLog, world.archive),
    [world.archive, world.seasonLog],
  );
  const years = useMemo(() => logs.map((l) => l.year), [logs]);
  const selectedYear = pickedYear && years.includes(pickedYear) ? pickedYear : years[0];
  const selected = logs.find((l) => l.year === selectedYear) ?? logs[0];
  const historyArchive = logs.length ? logs : selected ? [selected] : [];

  if (!logs.length) {
    return (
      <Panel>
        <Lights className="mb-3" />
        <p className="font-display text-2xl font-semibold">Sin puntos todavía</p>
        <p className="mt-2 text-sm text-muted">
          {world.calendar.length} grandes premios esperan. Lanza la primera temporada para llenar las tablas.
        </p>
      </Panel>
    );
  }

  const showYearPicker = slice !== "historial";
  const historyTabs = (
    personal
      ? ([
          ["piloto", "Como piloto"],
          ["tp", "Como TP"],
          ["palmares", "Palmarés"],
          ["wcc", "Constructores"],
          ["wdc", "Pilotos"],
          ["circuitos", "Circuitos"],
        ] as const)
      : ([
          ["palmares", "Palmarés"],
          ["wcc", "Constructores"],
          ["wdc", "Pilotos"],
          ["circuitos", "Circuitos"],
        ] as const)
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-bg-subtle p-1">
        {(
          [
            ["pilotos", "Pilotos"],
            ["constructores", "WCC"],
            ["carreras", "GPs"],
            ["historial", "Historial"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSlice(id)}
            className={`min-h-11 rounded-md text-xs sm:text-sm ${slice === id ? "bg-bg-elevated text-fg" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {showYearPicker ? (
        <YearPicker years={years} value={selectedYear!} onChange={setPickedYear} />
      ) : null}

      {slice === "pilotos" && selected ? (
        <WdcTable
          log={selected}
          drivers={world.drivers}
          teams={world.teams}
          playerTeamId={world.playerTeamId}
        />
      ) : null}

      {slice === "constructores" && selected ? (
        <WccTable
          log={selected}
          teams={world.teams}
          drivers={world.drivers}
          playerTeamId={world.playerTeamId}
        />
      ) : null}

      {slice === "carreras" && selected ? (
        <RaceList
          log={selected}
          drivers={world.drivers}
          teams={world.teams}
          playerTeamId={world.playerTeamId}
          highlightIds={isDriverMode(world) && world.playerDriverId ? [world.playerDriverId] : undefined}
        />
      ) : null}

      {slice === "historial" ? (
        <>
          <div
            className={cn(
              "grid gap-1 rounded-lg bg-bg-subtle p-1",
              personal ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-4",
            )}
          >
            {historyTabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setHistorySlice(id)}
                className={`min-h-11 rounded-md px-1 text-xs sm:text-sm ${historySlice === id ? "bg-bg-elevated text-fg" : "text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {historySlice === "piloto" && personal ? <CareerHistory kind="driver" /> : null}
          {historySlice === "tp" && personal ? <CareerHistory kind="manager" /> : null}
          {historySlice === "palmares" ? (
            <div className="flex flex-col gap-4">
              <ConstructorAllTime
                archive={historyArchive}
                teams={world.teams}
                playerTeamId={world.playerTeamId}
              />
              <DriverAllTime
                archive={historyArchive}
                drivers={world.drivers}
                teams={world.teams}
                playerTeamId={world.playerTeamId}
              />
            </div>
          ) : null}
          {historySlice === "wcc" ? (
            <ConstructorHistory
              archive={historyArchive}
              teams={world.teams}
              drivers={world.drivers}
              playerTeamId={world.playerTeamId}
            />
          ) : null}
          {historySlice === "wdc" ? (
            <DriverHistory
              archive={historyArchive}
              drivers={world.drivers}
              teams={world.teams}
              playerTeamId={world.playerTeamId}
            />
          ) : null}
          {historySlice === "circuitos" ? (
            <VenueHistory
              archive={historyArchive}
              drivers={world.drivers}
              teams={world.teams}
              playerTeamId={world.playerTeamId}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function yearKind(h: { role?: string; drivers?: unknown[] }): "driver" | "manager" {
  if (h.role === "manager") return "manager";
  if (h.role === "f1" || h.role === "reserve" || h.role === "free") return "driver";
  if (h.drivers && h.drivers.length) return "manager";
  return "driver";
}

function CareerHistory({ kind }: { kind: "driver" | "manager" }) {
  const world = useGame();
  const lens = useSponsorLens();
  const me = world.playerDriverId
    ? world.drivers.find((d) => d.id === world.playerDriverId)
    : undefined;
  const logs = useMemo(
    () => combinedSeasonLogs(world.seasonLog, world.archive),
    [world.archive, world.seasonLog],
  );
  const years = [...world.history]
    .filter((h) => yearKind(h) === kind)
    .sort((a, b) => b.year - a.year);
  const [openYear, setOpenYear] = useState<number | null>(years[0]?.year ?? null);
  const asDriver = kind === "driver";

  if (!years.length) {
    return (
      <Panel>
        <p className="font-display text-2xl font-semibold">
          {asDriver ? "Sin temporadas de piloto" : "Sin temporadas de muro"}
        </p>
        <p className="mt-2 text-sm text-muted">
          {asDriver
            ? "Todavía no corriste un mundial con este perfil."
            : "Todavía no dirigiste un muro en esta carrera."}
        </p>
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Panel>
        <SectionLabel>{asDriver ? "Tu carrera como piloto" : "Tu carrera como Team Principal"}</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          {asDriver
            ? "Tu puesto en cada mundial. Toca un año para ver cada GP."
            : "Escudería, puesto de constructores y tus asientos. Toca un año para ver cada GP."}
        </p>
        <ol>
          {years.map((h) => {
            const team = h.teamId ? teamById(world.teams, h.teamId) : undefined;
            const open = openYear === h.year;
            const log = logs.find((l) => l.year === h.year);
            const role =
              h.role === "reserve"
                ? "Reserva"
                : h.role === "f1"
                  ? "Titular"
                  : h.role === "free"
                    ? "Libre"
                    : "Mánager";
            return (
              <li key={h.year} className="border-t border-border/60 first:border-t-0">
                <button
                  type="button"
                  onClick={() => setOpenYear(open ? null : h.year)}
                  className="flex min-h-12 w-full items-center gap-3 py-2.5 text-left"
                >
                  <span className="w-12 font-mono text-xs tabular-nums text-muted">{h.year}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {log ? (lens.lookOf(log, h.teamId, world.teams)?.name ?? "Sin asiento") : team ? lens.nameOf(team) : h.role === "free" || !h.teamId ? "Sin asiento" : "Libre"}
                    </span>
                    <span className="block text-xs text-muted">
                      {asDriver
                        ? `${role}${h.wdcPos ? ` · WDC ${posLabel(h.wdcPos)}` : ""} · ${h.points} pts · ${h.wins}V`
                        : h.wccPos
                          ? `WCC ${posLabel(h.wccPos)} · ${h.points} pts · ${h.wins}V`
                          : "Sin muro"}
                    </span>
                  </span>
                  <span className="text-xs text-muted">{open ? "cerrar" : "GPs"}</span>
                </button>
                {open ? (
                  <div className="pb-4">
                    {asDriver ? (
                      <p className="mb-3 text-sm text-muted">
                        Tu puesto: {h.wdcPos ? posLabel(h.wdcPos) : "no corrió"} · {h.starts ?? 0} GP · {h.podiums ?? 0}{" "}
                        podios · {h.dnfs ?? 0} DNF
                      </p>
                    ) : (
                      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {(h.drivers ?? []).map((seat) => {
                          const d = world.drivers.find((x) => x.id === seat.driverId);
                          return (
                            <div key={seat.driverId} className="rounded-lg bg-bg-subtle px-3 py-2">
                              <p className="truncate text-sm font-medium">{d?.name ?? seat.driverId}</p>
                              <p className="text-[11px] text-muted">
                                {seat.role === "reserve" ? "Reserva" : "Titular"}
                                {seat.pos ? ` · ${posLabel(seat.pos)}` : " · no corrió"} · {seat.points} pts
                              </p>
                            </div>
                          );
                        })}
                        {!h.drivers?.length ? (
                          <p className="text-sm text-muted">Ese año no dirigiste asientos.</p>
                        ) : null}
                      </div>
                    )}
                    {log ? (
                      asDriver && me ? (
                        <RaceList
                          log={log}
                          drivers={world.drivers}
                          teams={world.teams}
                          playerTeamId={h.teamId || undefined}
                          highlightIds={[me.id]}
                        />
                      ) : team ? (
                        <TeamGpTable log={log} team={team} drivers={world.drivers} />
                      ) : (
                        <RaceList log={log} drivers={world.drivers} teams={world.teams} />
                      )
                    ) : (
                      <p className="text-sm text-muted">No quedó la parrilla de ese año.</p>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </Panel>
    </div>
  );
}

