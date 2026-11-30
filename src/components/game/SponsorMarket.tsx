import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/game/format";
import {
  evaluateSponsorBid,
  slotLabel,
  sponsorById,
  sponsorDemand,
  sponsorHolder,
  type SponsorBid,
} from "@/lib/game/sponsors";
import { useGame } from "@/lib/game/store";
import { isManaging } from "@/lib/game/systems";
import type { Sponsor, SponsorSlot } from "@/lib/game/types";
import { Modal, Panel, SectionLabel, TeamName } from "./widgets";

type ListFilter = "todos" | "libres" | "parrilla" | "tuyos";

export function SponsorMarket() {
  const world = useGame();
  const managing = isManaging(world);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ListFilter>("todos");
  const [picked, setPicked] = useState<string | null>(null);
  const catalog = world.sponsors ?? [];
  const mine = world.teams.find((t) => t.id === world.playerTeamId);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .map((s) => {
        const held = sponsorHolder(world.teams, s.id);
        return { s, held };
      })
      .filter(({ s, held }) => {
        if (filter === "libres" && held) return false;
        if (filter === "parrilla" && (!held || held.team.id === world.playerTeamId)) return false;
        if (filter === "tuyos" && held?.team.id !== world.playerTeamId) return false;
        if (!q) return true;
        const team = held?.team;
        const blob = `${s.name} ${s.sector} ${team?.name ?? ""} ${team?.shortName ?? ""}`.toLowerCase();
        return blob.includes(q);
      })
      .sort((a, b) => b.s.prestige - a.s.prestige || a.s.name.localeCompare(b.s.name, "es"));
  }, [catalog, filter, query, world.playerTeamId, world.teams]);

  const current = picked ? catalog.find((s) => s.id === picked) : undefined;

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-5 pb-10">
      <button
        type="button"
        className="min-h-11 text-sm text-muted hover:text-fg"
        onClick={() => world.setPhase("hub")}
      >
        Oficina
      </button>
      <h1 className="font-display text-4xl font-semibold tracking-tight">Mercado de sponsors</h1>
      <p className="mt-1 text-sm text-muted">
        {managing
          ? "Buscá una marca, ofertá años y dinero al año. Si ya está en otra escudería y acepta, se va de allí. Un sponsor no puede estar en dos muros."
          : "Consulta quién patrocina a cada escudería. Sin muro no se negocia."}
      </p>
      {mine ? (
        <p className="mt-2 text-sm text-muted">
          Tu nombre en pista: <TeamName team={mine} className="text-fg" />
        </p>
      ) : null}

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar sponsor, sector o escudería"
        className="mt-4 h-11 w-full rounded-md bg-bg-subtle px-3 text-sm text-fg placeholder:text-muted"
      />

      <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-bg-subtle p-1">
        {(
          [
            ["todos", "Todos"],
            ["libres", "Libres"],
            ["parrilla", "En pista"],
            ["tuyos", "Tuyos"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`min-h-11 rounded-md px-1 text-[11px] sm:text-sm ${filter === id ? "bg-bg-elevated text-fg" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        {rows.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted">Nadie con ese filtro.</p>
          </Panel>
        ) : (
          rows.map(({ s, held }) => {
            const ours = held?.team.id === world.playerTeamId;
            return (
              <Panel key={s.id} className="p-3">
                <button
                  type="button"
                  onClick={() => setPicked(s.id)}
                  className="flex min-h-11 w-full items-center gap-3 text-left"
                >
                  <span className="size-3 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {s.sector}
                      {held ? (
                        <>
                          {" "}
                          · {ours ? "tu contrato" : <TeamName team={held.team} />} · {held.deal.years}a ·{" "}
                          {money(held.deal.annual)}
                        </>
                      ) : (
                        <> · libre · pide cerca de {money(s.typicalAnnual)}</>
                      )}
                    </span>
                  </span>
                  <span className="text-xs text-muted">{managing ? "ofertar" : "ver"}</span>
                </button>
              </Panel>
            );
          })
        )}
      </div>

      {current ? (
        <SponsorTalk
          sponsor={current}
          onClose={() => {
            if (!catalog.some((s) => s.id === current.id)) setPicked(null);
            else setPicked(null);
          }}
        />
      ) : null}
    </main>
  );
}

function SponsorTalk({ sponsor, onClose }: { sponsor: Sponsor; onClose: () => void }) {
  const world = useGame();
  const managing = isManaging(world);
  const player = world.teams.find((t) => t.id === world.playerTeamId);
  const held = sponsorHolder(world.teams, sponsor.id);
  const ours = Boolean(player && held?.team.id === player.id);
  const ask = sponsorDemand(world, sponsor.id);
  const defaultSlot: SponsorSlot = ours ? (held?.deal.slot ?? "prefix") : player && !player.sponsors?.some((d) => d.slot === "prefix") ? "prefix" : "suffix";
  const [slot, setSlot] = useState<SponsorSlot>(defaultSlot);
  const [years, setYears] = useState(ours ? Math.max(1, held?.deal.years || 2) : 2);
  const [annual, setAnnual] = useState(ask.demand || sponsor.typicalAnnual);
  const [recolor, setRecolor] = useState(Boolean(sponsor.recolor && defaultSlot === "prefix"));
  const [msg, setMsg] = useState<string | null>(null);

  const bid: SponsorBid = { years, annual, slot, recolor };
  const preview = managing ? evaluateSponsorBid(world, sponsor.id, bid) : { ok: false, reason: "Solo el mánager negocia." };
  const slotDeal = player?.sponsors?.find((d) => d.slot === slot);
  const displaced = slotDeal && slotDeal.sponsorId !== sponsor.id ? sponsorById(world.sponsors, slotDeal.sponsorId) : undefined;

  return (
    <Modal open title={ours ? "Renegociar sponsor" : held ? "Ofertar por sponsor" : "Fichar sponsor"} onClose={onClose} wide>
      <div className="flex items-center gap-3">
        <span className="size-4 rounded-full" style={{ background: sponsor.color }} />
        <div>
          <p className="font-medium">{sponsor.name}</p>
          <p className="text-xs text-muted">
            {sponsor.sector} · prestigio {sponsor.prestige}
            {held && !ours ? (
              <>
                {" "}
                · ahora en <TeamName team={held.team} /> · {held.deal.years}{" "}
                {held.deal.years === 1 ? "año" : "años"} · {money(held.deal.annual)}
              </>
            ) : null}
            {ours ? ` · tu contrato · ${slotLabel(held?.deal.slot ?? slot)}` : null}
          </p>
        </div>
      </div>

      {held && !ours ? (
        <p className="mt-3 text-sm text-muted">
          Si firman, dejan <TeamName team={held.team} /> en el acto. Piden al menos {money(ask.demand)} al año para
          moverse.
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted">Piden al menos {money(ask.demand)} al año.</p>
      )}

      <SectionLabel>Lado del nombre</SectionLabel>
      <div className="mb-4 grid grid-cols-2 gap-1">
        {(
          [
            ["prefix", "Delante"],
            ["suffix", "Detrás"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            disabled={!managing}
            onClick={() => {
              setSlot(id);
              if (id !== "prefix") setRecolor(false);
            }}
            className={`min-h-11 rounded-md text-sm ${slot === id ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {displaced ? (
        <p className="mb-3 text-sm text-accent">
          {displaced.name} ocupa ese lado. Si cierran, se va.
        </p>
      ) : null}

      <SectionLabel>Años</SectionLabel>
      <div className="mb-4 grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={!managing}
            onClick={() => setYears(n)}
            className={`min-h-11 rounded-md text-sm ${years === n ? "bg-fg text-bg" : "bg-bg-subtle text-fg"}`}
          >
            {n}
          </button>
        ))}
      </div>

      <SectionLabel>Pagan al año</SectionLabel>
      <div className="mb-4 flex items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          disabled={!managing}
          onClick={() => setAnnual((n) => Math.max(0.5, Math.round((n - 0.5) * 10) / 10))}
        >
          −
        </Button>
        <p className="flex-1 text-center font-display text-2xl font-semibold tabular-nums">{money(annual)}</p>
        <Button
          variant="secondary"
          size="icon"
          disabled={!managing}
          onClick={() => setAnnual((n) => Math.round((n + 0.5) * 10) / 10)}
        >
          +
        </Button>
      </div>

      {sponsor.recolor && slot === "prefix" ? (
        <button
          type="button"
          disabled={!managing}
          onClick={() => setRecolor((v) => !v)}
          className="mb-4 flex min-h-11 w-full items-center gap-2 rounded-md bg-bg-subtle px-3 text-left text-sm"
        >
          <span className="size-3 rounded-full" style={{ background: sponsor.color }} />
          {recolor ? "Van a teñir el coche con su color" : "El coche mantiene tu color"}
        </button>
      ) : null}

      <p className="mb-2 text-sm text-muted">
        En el coche:{" "}
        {player ? (
          <TeamName
            team={{
              ...player,
              sponsors: [
                ...(player.sponsors ?? []).filter((d) => d.slot !== slot && d.sponsorId !== sponsor.id),
                { sponsorId: sponsor.id, slot, years, annual, recolor: Boolean(recolor && slot === "prefix") },
              ],
            }}
          />
        ) : (
          "tu escudería"
        )}
      </p>
      <p className={`mb-3 text-sm ${preview.ok ? "text-ok" : "text-accent"}`}>{preview.reason}</p>
      {msg ? <p className="mb-3 text-sm text-muted">{msg}</p> : null}

      {managing ? (
        <Button
          className="w-full"
          variant="solid"
          onClick={() => {
            if (!preview.ok) {
              setMsg(preview.reason);
              return;
            }
            const reason = world.signSponsor(sponsor.id, bid);
            setMsg(reason);
            if (reason === preview.reason) onClose();
          }}
        >
          {ours ? "Renegociar" : held ? "Ofertar y llevártelo" : "Ofrecer contrato"}
        </Button>
      ) : (
        <p className="text-sm text-muted">Mirá el contrato. Para firmar hace falta un muro.</p>
      )}
    </Modal>
  );
}
