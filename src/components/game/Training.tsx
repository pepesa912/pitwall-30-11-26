import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { driverDevCap, playerDriver, playerTeam } from "@/lib/game/engine";
import { overall, teamDrivers, teamReserves } from "@/lib/game/format";
import { applyTrainPreview, isDriverMode, trainGainFactor } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import type { Driver, DriverSkillKey, DriverTrainAlloc } from "@/lib/game/types";
import { Avatar, Panel, RatingBar, SectionLabel, Stat } from "./widgets";

const KEYS: { key: DriverSkillKey; label: string }[] = [
  { key: "pace", label: "Ritmo" },
  { key: "racecraft", label: "Pista" },
  { key: "wet", label: "Lluvia" },
  { key: "consistency", label: "Constancia" },
];

export function Training() {
  const world = useGame();
  const driverMode = isDriverMode(world);
  const me = driverMode ? playerDriver(world) : undefined;
  const team = driverMode ? (me?.teamId ? world.teams.find((t) => t.id === me.teamId) : undefined) : playerTeam(world);
  const cap = driverDevCap(world);
  const gain = trainGainFactor(world);
  const roster = useMemo(() => {
    if (driverMode) return me ? [me] : [];
    if (!team) return [];
    const seats = teamDrivers(world.drivers, team.id);
    const reserves = teamReserves(world.drivers, team.id);
    return [...seats, ...reserves];
  }, [driverMode, me, team, world.drivers]);
  const [alloc, setAlloc] = useState<DriverTrainAlloc>({});
  const spent = useMemo(() => {
    let n = 0;
    for (const block of Object.values(alloc)) {
      n += (block.pace ?? 0) + (block.racecraft ?? 0) + (block.wet ?? 0) + (block.consistency ?? 0);
    }
    return n;
  }, [alloc]);
  const left = cap - spent;

  const bump = (id: string, key: DriverSkillKey, delta: number) => {
    setAlloc((prev) => {
      const cur = prev[id] ?? {};
      const nextVal = Math.max(0, Math.round((cur[key] ?? 0) + delta));
      return { ...prev, [id]: { ...cur, [key]: nextVal } };
    });
  };

  return (
    <main className="page-wide py-5 pb-10">
      <button
        type="button"
        className="min-h-11 text-sm text-muted hover:text-fg"
        onClick={() => world.setPhase("hub")}
      >
        Oficina
      </button>
      <h1 className="font-display text-4xl font-semibold tracking-tight">Entrenamiento</h1>
      <p className="mt-1 text-sm text-muted">
        {driverMode
          ? "Un tercio de los puntos de un programa de muro, con más progreso por punto. No tocas la fábrica: de eso se encarga el mánager."
          : "Reparte puntos entre titulares y reservas. No es obligatorio gastarlos ni repartirlos por igual. Pueden superar su potencial."}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Panel className="p-3">
          <Stat label="Puntos" value={`${left} / ${cap}`} />
        </Panel>
        <Panel className="p-3">
          <Stat
            label={driverMode ? "Casco" : "Asientos"}
            value={roster.length}
            hint={driverMode ? "solo tú" : "titulares + reservas"}
          />
        </Panel>
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {roster.length ? (
          roster.map((d) => (
            <DriverTrainCard
              key={d.id}
              driver={d}
              color={team?.color ?? "var(--color-muted)"}
              alloc={alloc[d.id] ?? {}}
              left={left}
              gain={gain}
              onBump={(key, delta) => bump(d.id, key, delta)}
            />
          ))
        ) : (
          <Panel>
            <p className="text-sm text-muted">
              {driverMode ? "No hay casco que entrenar." : "Ficha pilotos para poder entrenarlos."}
            </p>
          </Panel>
        )}
      </div>

      <Button
        className="mt-6 w-full"
        size="lg"
        variant="solid"
        onClick={() => {
          world.train(alloc);
          world.setPhase("hub");
        }}
      >
        Cerrar programa de entrenamiento
      </Button>
    </main>
  );
}

function DriverTrainCard({
  driver,
  color,
  alloc,
  left,
  gain,
  onBump,
}: {
  driver: Driver;
  color: string;
  alloc: Partial<Record<DriverSkillKey, number>>;
  left: number;
  gain: number;
  onBump: (key: DriverSkillKey, delta: number) => void;
}) {
  const reserve = driver.status === "reserve";
  const preview = applyTrainPreview(driver, alloc, gain);
  const ovrNow = overall(driver);
  const ovrNext = overall(preview);
  const spentOnDriver =
    (alloc.pace ?? 0) + (alloc.racecraft ?? 0) + (alloc.wet ?? 0) + (alloc.consistency ?? 0);
  return (
    <Panel>
      <div className="mb-3 flex items-center gap-3">
        <Avatar driver={driver} color={color} />
        <div className="min-w-0">
          <p className="truncate font-medium">
            {driver.name}
            {reserve ? <span className="ml-2 text-xs text-muted">reserva</span> : null}
          </p>
          <p className="text-xs text-muted">
            OVR {ovrNow}
            {spentOnDriver ? (
              <>
                {" "}
                <span className="text-fg">→ {ovrNext}</span>
                {ovrNext !== ovrNow ? (
                  <span className={ovrNext > ovrNow ? "text-ok" : "text-accent"}>
                    {" "}
                    ({ovrNext > ovrNow ? "+" : ""}
                    {ovrNext - ovrNow})
                  </span>
                ) : (
                  <span> (sin cambio de OVR)</span>
                )}
              </>
            ) : null}{" "}
            · potencial{" "}
            {spentOnDriver && preview.potential !== driver.potential
              ? `${driver.potential} → ${preview.potential}`
              : driver.potential}
            {preview.potential > driver.potential ? " · sube con el OVR" : ""}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {KEYS.map(({ key, label }) => {
          const pts = alloc[key] ?? 0;
          return (
            <div key={key}>
              <div className="mb-2 flex items-center justify-between">
                <SectionLabel>{label}</SectionLabel>
                <div className="flex items-center gap-2">
                  <Button size="icon" variant="secondary" disabled={pts <= 0} onClick={() => onBump(key, -1)}>
                    −
                  </Button>
                  <span className="w-6 text-center font-mono tabular-nums">{pts}</span>
                  <Button size="icon" variant="secondary" disabled={left <= 0} onClick={() => onBump(key, 1)}>
                    +
                  </Button>
                </div>
              </div>
              <RatingBar label={pts ? `${Math.round(driver[key])} → ${Math.round(preview[key])}` : "Actual"} value={preview[key]} />
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
