import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { evaluateOffer, playerTeam } from "@/lib/game/engine";
import { age, MAX_RESERVES, money, overall, teamDrivers, teamReserves } from "@/lib/game/format";
import { useGame } from "@/lib/game/store";
import type { SeatRole } from "@/lib/game/types";
import { Avatar, Panel, RatingBar, SectionLabel } from "./widgets";
import { askConfirm } from "./Confirm";

export function Renewal() {
  const world = useGame();
  const ids = world.pendingRenewals ?? [];
  const driver = world.drivers.find((d) => d.id === ids[0]);
  const team = playerTeam(world);

  if (!driver) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5">
        <p className="text-muted">No quedan renovaciones pendientes.</p>
        <Button className="mt-4" onClick={() => world.setPhase("hub")}>
          Oficina
        </Button>
      </main>
    );
  }

  return (
    <RenewalForm
      key={driver.id}
      remaining={ids.length}
    />
  );
}

function RenewalForm({ remaining }: { remaining: number }) {
  const world = useGame();
  const ids = world.pendingRenewals ?? [];
  const driver = world.drivers.find((d) => d.id === ids[0])!;
  const team = playerTeam(world);
  const roster = teamDrivers(world.drivers, team.id);
  const reserves = teamReserves(world.drivers, team.id);
  const isReserve = driver.status === "reserve";
  const [role, setRole] = useState<SeatRole>(isReserve ? "reserve" : "f1");
  const minYears = Math.max(1, driver.contractYears);
  const [years, setYears] = useState(Math.max(minYears, 1));
  const [salary, setSalary] = useState(Math.round((driver.salary || driver.salaryDemand) * 10) / 10);
  const otherReserves = reserves.filter((d) => d.id !== driver.id);
  const needReplaceF1 = role === "f1" && driver.status !== "f1" && roster.length >= 2;
  const needReplaceReserve = role === "reserve" && otherReserves.length >= MAX_RESERVES;
  const [replacing, setReplacing] = useState<string | undefined>(() => {
    if (needReplaceReserve) return otherReserves[otherReserves.length - 1]?.id;
    if (needReplaceF1) return roster[roster.length - 1]?.id;
    return undefined;
  });
  const [msg, setMsg] = useState<string | null>(null);

  const preview = evaluateOffer(world, driver.id, { years, salary, replacing, role, swap: true });

  const applyRole = (next: SeatRole) => {
    setRole(next);
    if (next === "reserve") setReplacing(otherReserves.length >= MAX_RESERVES ? otherReserves[otherReserves.length - 1]?.id : undefined);
    else setReplacing(driver.status !== "f1" && roster.length >= 2 ? roster[roster.length - 1]?.id : undefined);
  };

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-5 py-8">
      <p className="font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Renovación obligatoria · {remaining} pendiente{remaining === 1 ? "" : "s"}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">{driver.name}</h1>
      <p className="mt-2 text-sm text-muted">
        Terminó su último año de contrato. Tienes que renovar o dejarlo libre antes de lanzar la temporada.
      </p>

      <Panel className="mt-5">
        <div className="flex items-center gap-3">
          <Avatar driver={driver} color={team.color} />
          <div>
            <p className="font-medium">
              {driver.name}{" "}
              <span className="font-mono text-xs text-muted">#{driver.number}</span>
            </p>
            <p className="text-xs text-muted">
              {age(driver, world.year)} años · OVR {overall(driver)} · {isReserve ? "reserva" : "titular"}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <RatingBar label="Ritmo" value={driver.pace} />
          <RatingBar label="Pista" value={driver.racecraft} />
          <RatingBar label="Lluvia" value={driver.wet} />
          <RatingBar label="Constancia" value={driver.consistency} />
        </div>
      </Panel>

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
      {role !== (isReserve ? "reserve" : "f1") ? (
        <p className="mb-3 text-xs text-muted">
          Si cambia de rol, el piloto al que sustituye pasa al asiento contrario para no quedar libre.
        </p>
      ) : null}

      <SectionLabel>Años</SectionLabel>
      <div className="mb-4 grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={n < minYears}
            onClick={() => setYears(n)}
            className={`min-h-11 rounded-md text-sm disabled:opacity-30 ${years === n ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
          >
            {n}
          </button>
        ))}
      </div>
      {minYears > 1 ? (
        <p className="mb-3 text-xs text-muted">No puede ser más corto que el contrato actual ({minYears} años).</p>
      ) : null}

      <SectionLabel>Salario anual</SectionLabel>
      <div className="mb-4 flex items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => setSalary(Math.max(0.4, Math.round((salary - 0.5) * 10) / 10))}
        >
          −
        </Button>
        <p className="flex-1 text-center font-display text-2xl font-semibold tabular-nums">{money(salary)}</p>
        <Button variant="secondary" size="icon" onClick={() => setSalary(Math.round((salary + 0.5) * 10) / 10)}>
          +
        </Button>
      </div>
      {years === Math.max(minYears, driver.contractYears) && Math.abs(salary - driver.salary) < 0.05 ? (
        <p className="mb-3 text-xs text-accent">Si la duración es la misma, el salario tiene que ser distinto.</p>
      ) : null}

      {needReplaceF1 ? (
        <div className="mb-4">
          <SectionLabel>Pasa a reserva</SectionLabel>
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

      {needReplaceReserve && otherReserves.length ? (
        <div className="mb-4">
          <SectionLabel>Pasa a titular</SectionLabel>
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
      {msg ? <p className="mb-3 text-sm text-muted">{msg}</p> : null}

      <div className="flex flex-col gap-2">
        <Button
          variant="solid"
          size="lg"
          className="w-full"
          onClick={() => {
            const reason = world.sign(driver.id, { years, salary, replacing, role, swap: true });
            setMsg(reason);
          }}
        >
          Renovar
        </Button>
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            if (await askConfirm(`¿Dejas libre a ${driver.name}?`, { danger: true })) {
              world.declineRenew(driver.id);
            }
          }}
        >
          No renovar · queda libre
        </Button>
      </div>
    </main>
  );
}
