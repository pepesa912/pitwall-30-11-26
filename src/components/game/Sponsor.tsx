import { Button } from "@/components/ui/button";
import { money } from "@/lib/game/format";
import { useT } from "@/lib/game/i18n";
import { slotLabel, sponsorById } from "@/lib/game/sponsors";
import { useGame } from "@/lib/game/store";
import { Lights, Panel, SectionLabel, TeamName } from "./widgets";

export function SponsorDesk() {
  const t = useT();
  const world = useGame();
  const resolve = useGame((s) => s.resolveSponsor);
  const setPhase = useGame((s) => s.setPhase);
  const offers = world.pendingSponsorOffers ?? [];
  const catalog = world.sponsors;
  const team = world.teams.find((x) => x.id === world.playerTeamId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        {t("sponsor.offers")}
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Patrocinio</h1>
      <p className="mt-3 text-pretty text-muted">
        {team
          ? <>Marcas quieren su nombre en <TeamName team={team} />. Un sponsor no puede estar en dos escuderías a la vez.</>
          : "Ofertas comerciales pendientes."}
      </p>

      <div className="mt-8 flex flex-col gap-3">
        {offers.length ? (
          offers.map((offer) => {
            const sp = sponsorById(catalog, offer.sponsorId);
            if (!sp) return null;
            const preview = [
              offer.slot === "prefix" ? sp.name : team?.name,
              offer.slot === "suffix" ? sp.name : team?.name,
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <Panel key={offer.id} className="p-4">
                <SectionLabel>{offer.kind === "renewal" ? t("sponsor.renewal") : t("sponsor.new")}</SectionLabel>
                <p className="font-medium">{sp.name}</p>
                <p className="mt-1 text-sm text-muted">
                  {slotLabel(offer.slot)} · {offer.years} {offer.years === 1 ? "año" : "años"} · {money(offer.annual)}
                  /año
                </p>
                <p className="mt-1 text-sm text-muted">En el coche: {preview}</p>
                {offer.recolor ? (
                  <p className="mt-2 flex items-center gap-2 text-sm">
                    <span className="size-3 rounded-full" style={{ background: offer.recolorHex ?? sp.color }} />
                    {t("sponsor.recolor")}
                  </p>
                ) : null}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button variant="solid" onClick={() => resolve(offer.id, true)}>
                    {t("sponsor.accept")}
                  </Button>
                  <Button variant="secondary" onClick={() => resolve(offer.id, false)}>
                    {t("sponsor.reject")}
                  </Button>
                </div>
              </Panel>
            );
          })
        ) : (
          <Panel>
            <p className="text-sm text-muted">{t("sponsor.empty")}</p>
          </Panel>
        )}
      </div>

      <Button className="mt-6" variant="ghost" onClick={() => setPhase("hub")}>
        {t("sponsor.later")}
      </Button>
    </main>
  );
}
