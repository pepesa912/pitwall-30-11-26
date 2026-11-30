import { useState } from "react";
import { Button } from "@/components/ui/button";
import { age, overall } from "@/lib/game/format";
import { retirementStayChance } from "@/lib/game/systems";
import { playerTeam } from "@/lib/game/engine";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";
import { Avatar, Lights, Panel } from "./widgets";

export function RetireTalk() {
  const world = useGame();
  const ids = world.pendingRetireTalks ?? [];
  const driver = world.drivers.find((d) => d.id === ids[0]);
  const team = playerTeam(world);
  const [result, setResult] = useState<{ text: string; good: boolean } | null>(null);

  if (result) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
        <Lights />
        <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
          Vestuario
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">La conversación</h1>
        <p className={cn("mt-4 text-pretty text-lg", result.good ? "text-ok" : "text-accent")}>{result.text}</p>
        <Button
          className="mt-10 w-full"
          size="lg"
          variant="solid"
          onClick={() => {
            setResult(null);
            if (!(world.pendingRetireTalks ?? []).length) world.setPhase("hub");
          }}
        >
          Continuar
        </Button>
      </main>
    );
  }

  if (!driver) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5">
        <p className="text-muted">No queda nadie a quien convencer.</p>
        <Button className="mt-4" onClick={() => world.setPhase("hub")}>
          Oficina
        </Button>
      </main>
    );
  }

  const a = age(driver, world.year);
  const chance = retirementStayChance(a, driver.morale, world.lastChampionId === driver.id);
  const odds =
    chance >= 0.5 ? "Aún puede dejarse convencer." : chance >= 0.22 ? "Va a costar." : "A su edad, es muy difícil que acepte.";

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-5 py-8">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Última temporada · {ids.length} pendiente{ids.length === 1 ? "" : "s"}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">{driver.name}</h1>
      <p className="mt-3 text-pretty text-muted">
        Anunció que {world.year} será su última temporada. Puedes intentar convencerlo de seguir: él decide
        cuántos años más, y cuanto mayor es, menos probable que acepte — y si acepta, suele ser por menos tiempo.
      </p>

      <Panel className="mt-5">
        <div className="flex items-center gap-3">
          <Avatar driver={driver} color={team.color} />
          <div>
            <p className="font-medium">
              {driver.name} <span className="font-mono text-xs text-muted">#{driver.number}</span>
            </p>
            <p className="text-xs text-muted">
              {a} años · OVR {overall(driver)} · moral {Math.round(driver.morale)}
            </p>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted">{odds}</p>
      </Panel>

      <div className="mt-8 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => {
            const text = world.talkRetire(driver.id, true);
            setResult({ text, good: text.includes("seguirá") || text.includes("acepta seguir") });
          }}
          className="rounded-xl p-4 text-left shadow-[0_0_0_1px_rgba(242,241,238,0.1)] transition-colors duration-150 hover:bg-bg-elevated"
        >
          <p className="font-medium text-fg">Intentar convencerlo</p>
          <p className="mt-1 text-sm text-muted">
            Una conversación a solas. Si acepta, él elige cuánto tiempo más.
          </p>
          <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">Edad en contra</p>
        </button>
        <button
          type="button"
          onClick={() => {
            const text = world.talkRetire(driver.id, false);
            setResult({ text, good: false });
          }}
          className="rounded-xl p-4 text-left shadow-[0_0_0_1px_rgba(242,241,238,0.1)] transition-colors duration-150 hover:bg-bg-elevated"
        >
          <p className="font-medium text-fg">Respetar su decisión</p>
          <p className="mt-1 text-sm text-muted">Esta temporada será la última. El paddock ya lo ha oído.</p>
          <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">Cierra el ciclo</p>
        </button>
      </div>
    </main>
  );
}
