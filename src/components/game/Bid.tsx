import { Button } from "@/components/ui/button";
import { interestLabel } from "@/lib/game/systems";
import { money, overall, teamById } from "@/lib/game/format";
import { useGame } from "@/lib/game/store";
import { Avatar, Panel } from "./widgets";

export function Bid() {
  const world = useGame();
  const bid = (world.pendingBids ?? [])[0];
  const driver = bid ? world.drivers.find((d) => d.id === bid.driverId) : undefined;
  const buyer = bid ? teamById(world.teams, bid.teamId) : undefined;

  if (!bid || !driver || !buyer) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5">
        <p className="text-muted">No quedan ofertas por tus pilotos.</p>
        <Button className="mt-4" onClick={() => world.setPhase("hub")}>
          Oficina
        </Button>
      </main>
    );
  }

  const rest = (world.pendingBids ?? []).length;

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-5 py-8">
      <p className="font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Oferta rival · {rest} pendiente{rest === 1 ? "" : "s"}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">{buyer.name} quiere a {driver.name}</h1>
      <p className="mt-2 text-sm text-muted">
        Para que no se vaya sin avisar: puedes aceptar y cobrar la cláusula, o rechazar. Si estaba muy interesado y
        rechazas, su moral baja.
      </p>

      <Panel className="mt-5">
        <div className="flex items-center gap-3">
          <Avatar driver={driver} color={buyer.color} />
          <div>
            <p className="font-medium">{driver.name}</p>
            <p className="text-xs text-muted">
              OVR {overall(driver)} · ahora {money(driver.salary)} · {driver.contractYears}{" "}
              {driver.contractYears === 1 ? "año" : "años"}
            </p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Escudería</dt>
            <dd>{buyer.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Interés del piloto</dt>
            <dd className={bid.interest >= 75 ? "text-accent" : ""}>
              {interestLabel(bid.interest)} ({bid.interest})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Contrato ofrecido</dt>
            <dd>
              {bid.years} {bid.years === 1 ? "año" : "años"} · {money(bid.salary)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Cláusula que entra</dt>
            <dd>{money(bid.buyout)}</dd>
          </div>
        </dl>
      </Panel>

      <div className="mt-6 flex flex-col gap-2">
        <Button variant="solid" size="lg" className="w-full" onClick={() => world.resolveBid(bid.id, true)}>
          Aceptar oferta
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => world.resolveBid(bid.id, false)}>
          Rechazar
        </Button>
      </div>
    </main>
  );
}
