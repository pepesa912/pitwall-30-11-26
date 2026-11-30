import { useState } from "react";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/game/format";
import { useGame } from "@/lib/game/store";
import type { SeatRole } from "@/lib/game/types";
import { Lights, Panel, SectionLabel, TeamMark } from "./widgets";

export function DriverOffer() {
  const world = useGame();
  const offers = world.pendingDriverOffers ?? [];
  const deal = world.driverDeal;
  const teams = world.teams;

  if (deal) return <DealDesk />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Mercado de asientos
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Te ofrecen papel</h1>
      <p className="mt-3 text-pretty text-muted">
        Puedes aceptar, rechazar o reescribir el contrato. Siempre de 1 a 5 años. La escudería puede
        firmar, contraatacar o cortar.
      </p>
      <div className="mt-8 flex flex-col gap-3">
        {offers.map((offer) => {
          const freeExit = offer.kind === "exit" && !offer.teamId;
          const team = teams.find((t) => t.id === offer.teamId);
          if (!freeExit && !team) return null;
          return (
            <button
              key={offer.id}
              type="button"
              onClick={() => world.openDeal(offer.id)}
              className="rounded-xl p-4 text-left shadow-[0_0_0_1px_rgba(242,241,238,0.1)] transition-colors duration-150 hover:bg-bg-elevated"
            >
              <p className="flex items-center gap-2 font-medium text-fg">
                {team ? <TeamMark team={team} /> : null}
                {freeExit ? "Agente libre" : team?.name}
                <span className="text-xs font-normal text-muted">
                  {offer.kind === "exit"
                    ? "salida"
                    : offer.kind === "renewal"
                      ? "renovación"
                      : offer.kind === "promotion"
                        ? "ascenso"
                        : "fichaje"}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted">{offer.pitch}</p>
              {freeExit ? (
                <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">
                  Sin asiento · sin salario
                </p>
              ) : (
                <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">
                  {offer.role === "reserve" ? "Reserva" : "Titular"} · {offer.years}{" "}
                  {offer.years === 1 ? "año" : "años"} · {money(offer.salary)}
                </p>
              )}
            </button>
          );
        })}
        <Button variant="ghost" onClick={() => world.respondDeal("reject")}>
          Rechazar todas
        </Button>
      </div>
    </main>
  );
}

function DealDesk() {
  const world = useGame();
  const deal = world.driverDeal!;
  const team = world.teams.find((t) => t.id === deal.offer.teamId);
  const paper = deal.offer;
  const freeExit = paper.kind === "exit" && !paper.teamId;
  const [years, setYears] = useState(deal.counterYears ?? paper.years);
  const [salary, setSalary] = useState(deal.counterSalary ?? paper.salary);
  const [role, setRole] = useState<SeatRole>(deal.counterRole ?? paper.role);

  const teamPaperYears = deal.teamReply === "counter" ? (deal.counterYears ?? paper.years) : paper.years;
  const teamPaperSalary = deal.teamReply === "counter" ? (deal.counterSalary ?? paper.salary) : paper.salary;
  const teamPaperRole = deal.teamReply === "counter" ? (deal.counterRole ?? paper.role) : paper.role;
  const edited =
    years !== teamPaperYears || Math.abs(salary - teamPaperSalary) > 0.04 || role !== teamPaperRole;

  if (deal.teamReply === "reject") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
        <Lights />
        <h1 className="mt-6 font-display text-4xl font-semibold tracking-tight">No hay trato</h1>
        <p className="mt-3 text-muted">{deal.note}</p>
        <Button className="mt-8" size="lg" variant="solid" onClick={() => world.dismissDeal()}>
          Seguir
        </Button>
      </main>
    );
  }

  if (freeExit) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8 pb-10">
        <button
          type="button"
          className="min-h-11 self-start text-sm text-muted hover:text-fg"
          onClick={() => world.dismissDeal()}
        >
          Otras ofertas
        </button>
        <Lights className="mt-2" />
        <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
          Salida
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Quedar libre</h1>
        <p className="mt-3 text-sm text-muted">{paper.pitch}</p>
        <Panel className="mt-6">
          <SectionLabel>Papel</SectionLabel>
          <p className="text-sm">Sin escudería. Sin salario. Agente libre a partir de ahora.</p>
        </Panel>
        <div className="mt-6 flex flex-col gap-2">
          <Button size="lg" variant="solid" onClick={() => world.respondDeal("accept")}>
            Aceptar y quedar libre
          </Button>
          <Button variant="ghost" onClick={() => world.respondDeal("reject")}>
            Rechazar y quedarme
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8 pb-10">
      <button
        type="button"
        className="min-h-11 self-start text-sm text-muted hover:text-fg"
        onClick={() => world.dismissDeal()}
      >
        Otras ofertas
      </button>
      <Lights className="mt-2" />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        {team?.name ?? "Escudería"}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Negociación</h1>
      <p className="mt-3 text-sm text-muted">{paper.pitch}</p>
      {deal.note ? <p className="mt-2 text-sm text-ok">{deal.note}</p> : null}

      <Panel className="mt-6">
        <SectionLabel>Papel de la escudería</SectionLabel>
        <p className="text-sm">
          {teamPaperRole === "reserve" ? "Reserva" : "Titular"} · {teamPaperYears}{" "}
          {teamPaperYears === 1 ? "año" : "años"} · {money(teamPaperSalary)}
        </p>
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
            onClick={() => setRole(id)}
            className={`min-h-11 rounded-md text-sm ${role === id ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <SectionLabel>Años</SectionLabel>
      <div className="mb-4 grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setYears(n)}
            className={`min-h-11 rounded-md text-sm ${years === n ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
          >
            {n}
          </button>
        ))}
      </div>

      <SectionLabel>Salario anual</SectionLabel>
      <div className="mb-6 flex items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => setSalary(Math.max(0.3, Math.round((salary - 0.5) * 10) / 10))}
        >
          −
        </Button>
        <p className="flex-1 text-center font-display text-2xl font-semibold tabular-nums">
          {money(salary)}
        </p>
        <Button
          variant="secondary"
          size="icon"
          onClick={() => setSalary(Math.round((salary + 0.5) * 10) / 10)}
        >
          +
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        {deal.teamReply === "counter" ? (
          <Button
            size="lg"
            variant="solid"
            onClick={() => world.respondDeal("accept-counter")}
          >
            Aceptar su contraoferta
          </Button>
        ) : (
          <Button size="lg" variant="solid" onClick={() => world.respondDeal("accept")}>
            Aceptar su oferta
          </Button>
        )}
        <Button
          size="lg"
          variant="secondary"
          disabled={!edited && deal.teamReply !== "counter"}
          onClick={() => world.respondDeal("counter", { years, salary, role })}
        >
          Proponer estos términos
        </Button>
        <Button variant="ghost" onClick={() => world.respondDeal("reject")}>
          Rechazar
        </Button>
      </div>
    </main>
  );
}
