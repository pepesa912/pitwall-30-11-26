import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { difficultyOf, factoryDecay } from "@/lib/game/career";
import { devPoints, playerTeam } from "@/lib/game/engine";
import { carOverall } from "@/lib/game/format";
import { useT } from "@/lib/game/i18n";
import { useGame } from "@/lib/game/store";
import type { DevAlloc } from "@/lib/game/types";
import { Panel, RatingBar, SectionLabel, Stat } from "./widgets";

const KEYS: { key: keyof DevAlloc; label: string }[] = [
  { key: "chassis", label: "Chasis" },
  { key: "aero", label: "Aerodinámica" },
  { key: "pu", label: "Unidad de potencia" },
  { key: "reliability", label: "Fiabilidad" },
];

export function Factory() {
  const world = useGame();
  const t = useT();
  const team = playerTeam(world);
  const cap = devPoints(world);
  const diff = difficultyOf(world);
  const [alloc, setAlloc] = useState<DevAlloc>({ chassis: 0, aero: 0, pu: 0, reliability: 0 });
  const spent = alloc.chassis + alloc.aero + alloc.pu + alloc.reliability;
  const left = cap - spent;
  const factor = 1.15 * (diff === "hard" ? 0.72 : diff === "normal" ? 0.86 : 1);

  const preview = useMemo(() => {
    return {
      chassis: team.car.chassis + alloc.chassis * factor,
      aero: team.car.aero + alloc.aero * factor,
      pu: team.car.pu + alloc.pu * factor,
      reliability: team.car.reliability + alloc.reliability * factor,
    };
  }, [alloc, factor, team.car]);

  const decay = factoryDecay(diff, spent > 0);

  return (
    <main className="page-wide py-5 pb-10">
      <button
        type="button"
        className="min-h-11 text-sm text-muted hover:text-fg"
        onClick={() => world.setPhase("hub")}
      >
        Oficina
      </button>
      <h1 className="font-display text-4xl font-semibold tracking-tight">Fábrica</h1>
      <p className="mt-1 text-sm text-muted">
        Reparte el programa de invierno. Lo que no gastes, se pierde.
      </p>
      <p className="mt-2 text-sm text-muted">{t("factory.decay")}</p>
      {spent <= 0 ? (
        <p className="mt-1 text-sm text-warn">
          Sin programa, el coche pierde entre {decay.min.toFixed(1)} y {decay.max.toFixed(1)} de ritmo por atributo.
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Panel className="p-3">
          <Stat label="Puntos" value={`${left} / ${cap}`} />
        </Panel>
        <Panel className="p-3">
          <Stat label="Coche" value={carOverall(preview)} hint={`ahora ${carOverall(team.car)}`} />
        </Panel>
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {KEYS.map(({ key, label }) => (
          <Panel key={key}>
            <div className="mb-3 flex items-center justify-between">
              <SectionLabel>{label}</SectionLabel>
              <div className="flex items-center gap-2">
                <Button
                  size="icon"
                  variant="secondary"
                  disabled={alloc[key] <= 0}
                  onClick={() => setAlloc((a) => ({ ...a, [key]: a[key] - 1 }))}
                >
                  −
                </Button>
                <span className="w-6 text-center font-mono tabular-nums">{alloc[key]}</span>
                <Button
                  size="icon"
                  variant="secondary"
                  disabled={left <= 0}
                  onClick={() => setAlloc((a) => ({ ...a, [key]: a[key] + 1 }))}
                >
                  +
                </Button>
              </div>
            </div>
            <RatingBar label="Previsión" value={preview[key]} />
          </Panel>
        ))}
      </div>

      <Button
        className="mt-6 w-full"
        size="lg"
        variant="solid"
        onClick={() => {
          world.develop(alloc);
          world.setPhase("hub");
        }}
      >
        Cerrar programa de invierno
      </Button>
    </main>
  );
}
