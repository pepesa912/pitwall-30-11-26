import { Button } from "@/components/ui/button";
import { playerTeam } from "@/lib/game/engine";
import { posLabel } from "@/lib/game/format";
import { isDriverMode } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import { Lights, Panel, SectionLabel, Stat, TeamName } from "./widgets";

export function Retired() {
  const world = useGame();
  const team = world.playerTeamId ? playerTeam(world) : null;
  const years = world.history.length;
  const bestWcc = world.history.reduce((m, h) => Math.min(m, h.wccPos || 99), 99);
  const bestWdc = world.history.reduce((m, h) => Math.min(m, h.wdcPos || 99), 99);
  const wins = world.history.reduce((s, h) => s + h.wins, 0);
  const driver = isDriverMode(world) || world.exDriver;

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-10">
      <Lights />
      <p className="mt-8 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Fin de carrera
      </p>
      <h1 className="mt-2 font-display text-5xl font-semibold tracking-tight">
        {driver ? "Casco fuera" : "Auriculares fuera"}
      </h1>
      <p className="mt-3 text-pretty text-muted">
        {world.retireReason ?? (driver ? "Decides colgar el casco." : "Decides dejar el muro.")}{" "}
        {team ? (
          <>
            {" "}
            <TeamName team={team} />, {world.history[0]?.year ?? world.year}–{world.year}.
          </>
        ) : null}
      </p>

      <div className="mt-8 grid grid-cols-2 gap-3">
        <Panel className="p-3">
          <Stat label="Temporadas" value={years} />
        </Panel>
        <Panel className="p-3">
          <Stat
            label={driver ? "Mejor WDC" : "Mejor WCC"}
            value={driver ? (bestWdc === 99 ? "—" : posLabel(bestWdc)) : bestWcc === 99 ? "—" : posLabel(bestWcc)}
          />
        </Panel>
        <Panel className="p-3">
          <Stat label="Títulos WCC" value={world.titlesWcc} />
        </Panel>
        <Panel className="p-3">
          <Stat label="Títulos WDC" value={world.titlesWdc} />
        </Panel>
      </div>
      <Panel className="mt-3 p-3">
        <Stat label="Victorias" value={wins} hint={driver ? "Grandes premios ganados" : "Grandes premios con tus coches"} />
      </Panel>

      {world.history.length ? (
        <Panel className="mt-4 p-0 overflow-hidden">
          <div className="p-4 pb-2">
            <SectionLabel>Por año</SectionLabel>
          </div>
          <ol>
            {world.history.map((h) => (
              <li key={h.year} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-12 font-mono text-xs text-muted">{h.year}</span>
                <span className="flex-1">
                  {h.role === "f1" || h.role === "reserve" || h.wdcPos
                    ? `WDC ${h.wdcPos ? posLabel(h.wdcPos) : "—"}`
                    : h.wccPos
                      ? `WCC ${posLabel(h.wccPos)}`
                      : "Libre"}
                </span>
                <span className="text-muted">{h.wins}V</span>
                <span className="font-mono tabular-nums">{h.points} pts</span>
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}

      {isDriverMode(world) ? (
        <Button className="mt-8" size="lg" variant="solid" onClick={() => world.becomeManager()}>
          Pasar a ser mánager
        </Button>
      ) : (
        <Button
          className="mt-8"
          size="lg"
          variant="solid"
          onClick={() => {
            world.wipe();
            world.setPhase("select");
          }}
        >
          Nueva carrera
        </Button>
      )}
      <Button className="mt-2" variant="secondary" onClick={() => world.openOverlay("achievements")}>
        Ver logros
      </Button>
      <Button className="mt-2" variant="ghost" onClick={() => world.setPhase("title")}>
        Portada
      </Button>
    </main>
  );
}