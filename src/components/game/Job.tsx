import { Button } from "@/components/ui/button";
import { playerTeam } from "@/lib/game/engine";
import { money } from "@/lib/game/format";
import { isManagerFree } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import { Lights, TeamMark, TeamName } from "./widgets";

export function Job() {
  const offers = useGame((s) => s.pendingJobOffers);
  const teams = useGame((s) => s.teams);
  const resolveJob = useGame((s) => s.resolveJob);
  const world = useGame();
  const free = isManagerFree(world);
  const current = world.playerTeamId ? playerTeam(world) : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Mercado de muros
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Te llaman</h1>
      <p className="mt-3 text-pretty text-muted">
        {free
          ? "Escuderías quieren tu nombre en el box. Puedes aceptar un muro o seguir libre."
          : `Otros equipos quieren tu nombre en el muro. Puedes cambiarte o seguir en `}
        {!free ? <TeamName team={current} /> : null}
        {free ? "" : "."}
      </p>
      <div className="mt-8 flex flex-col gap-3">
        {offers.map((offer) => {
          const team = teams.find((t) => t.id === offer.teamId);
          if (!team) return null;
          return (
            <button
              key={offer.teamId}
              type="button"
              onClick={() => resolveJob(offer.teamId)}
              className="rounded-xl p-4 text-left shadow-[0_0_0_1px_rgba(242,241,238,0.1)] transition-colors duration-150 hover:bg-bg-elevated"
            >
              <p className="flex items-center gap-2 font-medium text-fg">
                <TeamMark team={team} />
                Fichar por <TeamName team={team} />
              </p>
              <p className="mt-1 text-sm text-muted">{offer.pitch}</p>
              <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">
                Prima {money(offer.signingBonus)} · presión {offer.pressure}
              </p>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => resolveJob(null)}
          className="rounded-xl p-4 text-left shadow-[0_0_0_1px_rgba(242,241,238,0.1)] transition-colors duration-150 hover:bg-bg-elevated"
        >
          <p className="font-medium text-fg">{free ? "Seguir libre" : <>Seguir en <TeamName team={current} /></>}</p>
          <p className="mt-1 text-sm text-muted">
            {free ? "Cierras las puertas y esperas otra llamada." : "Cierras las otras puertas y te quedas en casa."}
          </p>
          <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">
            {free ? "Paciencia" : "Lealtad"}
          </p>
        </button>
      </div>
      <Button className="mt-6" variant="ghost" onClick={() => resolveJob(null)}>
        Rechazar todas
      </Button>
    </main>
  );
}