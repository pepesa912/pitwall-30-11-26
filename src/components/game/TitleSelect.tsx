import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { choiceMeta, resolveStartDatabase, startingTeams, subscribeDatabase } from "@/lib/game/database";
import { readPrefs, subscribePrefs, writePrefs } from "@/lib/game/prefs";
import { carOverall, challengeLabel, teamDrivers, teamName, teamReserves } from "@/lib/game/format";
import { useT } from "@/lib/game/i18n";
import { deleteSlot, listSlots, type SlotMeta } from "@/lib/game/save";
import { isDriverMode, isManagerFree, isSpectator, usedRaceNumbers } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import type { Driver, Sponsor, Team } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { Lights, Panel, TeamMark } from "./widgets";
import { NationalitySelect } from "./fields";
import { askConfirm } from "./Confirm";
import { DbPicker } from "./DbPicker";

const PORTRAITS = [
  { src: "/portraits/verstappen.jpg", name: "Verstappen" },
  { src: "/portraits/norris.jpg", name: "Norris" },
  { src: "/portraits/antonelli.jpg", name: "Antonelli" },
  { src: "/portraits/colapinto.jpg", name: "Colapinto" },
];

export function HeroPortraits({ className }: { className?: string }) {
  return (
    <div className={cn("grid grid-cols-4 gap-2 sm:gap-3", className)}>
      {PORTRAITS.map((p) => (
        <figure
          key={p.src}
          className="relative aspect-[3/4] overflow-hidden rounded-lg bg-bg-subtle shadow-[0_0_0_1px_rgba(242,241,238,0.08)]"
        >
          <img
            src={p.src}
            alt={p.name}
            className="absolute inset-0 h-full w-full object-cover object-[center_14%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/10 to-transparent" />
          <figcaption className="absolute inset-x-0 bottom-0 px-1.5 pb-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-fg sm:px-2 sm:text-xs">
            {p.name}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function TitleScreen() {
  const t = useT();
  const prefs = usePrefs();
  const playerTeamId = useGame((s) => s.playerTeamId);
  const year = useGame((s) => s.year);
  const retired = useGame((s) => s.retired);
  const teams = useGame((s) => s.teams);
  const drivers = useGame((s) => s.drivers);
  const spectator = useGame((s) => isSpectator(s));
  const driverMode = useGame((s) => isDriverMode(s));
  const managerFree = useGame((s) => isManagerFree(s));
  const playerDriverId = useGame((s) => s.playerDriverId);
  const slotId = useGame((s) => s.slotId);
  const setPhase = useGame((s) => s.setPhase);
  const openOverlay = useGame((s) => s.openOverlay);
  const continueCareer = useGame((s) => s.continueCareer);
  const newSpectator = useGame((s) => s.newSpectator);
  const loadCareerSlot = useGame((s) => s.loadCareerSlot);
  const [slots, setSlots] = useState<SlotMeta[]>(() => listSlots());
  const [slotName, setSlotName] = useState(prefs.slotNameDraft);
  const meta = choiceMeta(prefs.selectedDbId);

  const team = teams.find((x) => x.id === playerTeamId);
  const me = drivers.find((d) => d.id === playerDriverId);
  const hasSave = teams.length > 0 && !retired;
  const hasCareer = hasSave && Boolean(playerTeamId) && !spectator && !driverMode && !managerFree;
  const hasSpectator = hasSave && spectator;
  const hasDriver = hasSave && driverMode;
  const hasFreeMgr = hasSave && managerFree;

  const continueLabel = hasDriver
    ? `${t("saves.continue")} · ${me?.name ?? t("mode.driver.short")} ${year}`
    : hasFreeMgr
      ? t("mode.free.continue", { year })
      : hasSpectator
        ? `${t("saves.continue")} · ${t("mode.spectator.short")} ${year}`
        : hasCareer
          ? `${t("saves.continue")} · ${team?.name} ${year}`
          : null;

  const others = slots.filter((s) => s.id !== slotId);

  function refreshSlots() {
    setSlots(listSlots());
  }

  function startOpts() {
    const name = slotName.trim().replace(/\s+/g, " ");
    writePrefs({ slotNameDraft: name, selectedDbId: prefs.selectedDbId });
    return { dbId: prefs.selectedDbId, slotName: name.length >= 2 ? name : undefined };
  }

  async function startMode(phase: "select" | "select-driver" | "spectator") {
    if (hasSave && !(await askConfirm(t("saves.new.confirm")))) return;
    if (phase === "spectator") {
      newSpectator(startOpts());
      return;
    }
    startOpts();
    setPhase(phase);
  }

  const actions = (
    <div className="flex flex-col gap-3">
      <Panel className="p-3">
        <label className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          {t("slot.name")}
        </label>
        <p className="mt-1 text-xs text-muted">{t("slot.name.hint")}</p>
        <input
          value={slotName}
          onChange={(e) => {
            setSlotName(e.target.value);
            writePrefs({ slotNameDraft: e.target.value });
          }}
          placeholder={t("slot.name.ph")}
          maxLength={40}
          className="mt-2 h-12 w-full rounded-md bg-bg-subtle px-3 text-fg placeholder:text-muted"
        />
      </Panel>

      <DbPicker
        value={prefs.selectedDbId}
        onChange={(id) => writePrefs({ selectedDbId: id, useEditedDb: id.startsWith("edit:") })}
      />
      <p className="text-xs text-muted">
        {meta.name} · {meta.version} · {t("db.year", { y: meta.startYear })}
      </p>

      {continueLabel ? (
        <Button size="lg" variant="solid" className="w-full" onClick={() => continueCareer()}>
          {continueLabel}
        </Button>
      ) : null}

      {others.length ? (
        <Panel className="p-3">
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("saves.other")}
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {others.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className="min-h-11 flex-1 rounded-md bg-bg-subtle px-3 text-left text-sm hover:bg-bg-elevated"
                  onClick={() => {
                    loadCareerSlot(s.id);
                    refreshSlots();
                  }}
                >
                  <span className="font-medium">{s.name}</span>
                  <span className="ml-2 text-xs text-muted">
                    {s.year} · {s.label}
                  </span>
                </button>
                <button
                  type="button"
                  className="min-h-11 px-2 text-xs text-muted hover:text-accent"
                  onClick={async () => {
                    if (!(await askConfirm(t("saves.delete.confirm"), { danger: true }))) return;
                    deleteSlot(s.id);
                    refreshSlots();
                  }}
                >
                  {t("saves.delete")}
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Button
        size="lg"
        variant={hasSave ? "secondary" : "solid"}
        className="w-full"
        onClick={() => startMode("select")}
      >
        {t("mode.manager")}
      </Button>
      <Button size="lg" variant="secondary" className="w-full" onClick={() => startMode("select-driver")}>
        {t("mode.driver")}
      </Button>
      <Button size="lg" variant="ghost" className="w-full" onClick={() => startMode("spectator")}>
        {t("mode.spectator")}
      </Button>
      <Button size="lg" variant="ghost" className="w-full" onClick={() => openOverlay("achievements")}>
        {t("achievements")}
      </Button>
      <Button size="lg" variant="ghost" className="w-full" onClick={() => setPhase("db-editor")}>
        {t("editor.db")}
      </Button>
      <Button size="lg" variant="ghost" className="w-full" onClick={() => openOverlay("settings")}>
        {t("settings")}
      </Button>
      {retired ? (
        <Button size="lg" variant="ghost" className="w-full" onClick={() => setPhase("retired")}>
          {t("retired.prev")}
        </Button>
      ) : null}
    </div>
  );

  const brand = (
    <div className="stagger-in">
      <Lights className="mb-6" />
      <p className="font-display text-xs font-semibold uppercase tracking-[0.28em] text-muted">
        {t("game.tag")}
      </p>
      <h1 className="mt-3 font-display text-6xl font-semibold tracking-tight text-fg sm:text-7xl">
        PITWALL
      </h1>
      <p className="mt-4 max-w-md text-pretty text-muted">{t("game.blurb")}</p>
    </div>
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-between px-5 py-8 lg:max-w-7xl lg:px-10 lg:py-12">
      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="lg:pr-6">{brand}</div>
        <div className="relative z-10 mt-10 lg:mt-0">{actions}</div>
      </div>
      <HeroPortraits className="mt-10 hidden lg:grid" />
      <HeroPortraits className="mt-10 lg:hidden" />
    </main>
  );
}

function usePrefs() {
  const [prefs, setPrefs] = useState(() => readPrefs());
  useEffect(() => {
    const unsubP = subscribePrefs(() => setPrefs(readPrefs()));
    const unsubD = subscribeDatabase(() => setPrefs(readPrefs()));
    return () => {
      unsubP();
      unsubD();
    };
  }, []);
  return prefs;
}

function startDb(dbId?: string) {
  return resolveStartDatabase(dbId ?? readPrefs().selectedDbId);
}

export function TeamSelect() {
  const t = useT();
  const prefs = usePrefs();
  const newCareer = useGame((s) => s.newCareer);
  const setPhase = useGame((s) => s.setPhase);
  const playerTeamId = useGame((s) => s.playerTeamId);
  const [picked, setPicked] = useState<string | null>(null);
  const [free, setFree] = useState(false);
  const [managerName, setManagerName] = useState("");
  const [managerNat, setManagerNat] = useState("ARG");
  const db = useMemo(() => startDb(prefs.selectedDbId), [prefs.selectedDbId]);
  const grid = useMemo(() => startingTeams(db), [db]);
  const meta = choiceMeta(prefs.selectedDbId);
  const startYear = db.startYear ?? meta.startYear;

  return (
    <main className="page-wide py-6 sm:py-10">
      <button
        type="button"
        onClick={() => setPhase("title")}
        className="min-h-11 text-sm text-muted hover:text-fg"
      >
        {t("back")}
      </button>
      <header className="mt-2 mb-6">
        <Lights className="mb-3" />
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("mode.manager")}
        </h1>
        <p className="mt-2 max-w-xl text-muted">
          {t("select.manager.blurb")} Parrilla {startYear}, {grid.length}{" "}
          {grid.length === 1 ? "equipo" : "equipos"} · {meta.name} {meta.version}.
        </p>
      </header>

      <Panel className="mb-4">
        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-muted">
          {t("tp.name")}
        </label>
        <p className="mt-1 text-xs text-muted">{t("tp.name.hint")}</p>
        <input
          value={managerName}
          onChange={(e) => setManagerName(e.target.value)}
          placeholder={t("tp.name.ph")}
          maxLength={40}
          className="mt-2 h-12 w-full rounded-md bg-bg-subtle px-3 text-fg placeholder:text-muted"
        />
        <label className="mt-4 block text-xs font-medium uppercase tracking-[0.16em] text-muted">
          Nacionalidad
        </label>
        <div className="mt-2">
          <NationalitySelect value={managerNat} onChange={setManagerNat} />
        </div>
      </Panel>

      <button
        type="button"
        onClick={() => setPhase("create-team")}
        className="mb-3 w-full rounded-xl p-1 text-left transition-[box-shadow,transform] duration-150 active:scale-[0.99]"
        style={{ boxShadow: "0 0 0 1px var(--color-accent)" }}
      >
        <Panel className="rounded-[12px] bg-bg-elevated p-4">
          <h2 className="font-display text-2xl font-semibold tracking-tight">{t("create.team")}</h2>
          <p className="mt-2 text-sm text-muted">
            Nombre, color, ritmo de coche, titulares y hasta dos reservas. Los asientos pueden quedar vacíos.
          </p>
        </Panel>
      </button>

      <button
        type="button"
        onClick={() => {
          setFree(true);
          setPicked(null);
        }}
        className="mb-3 w-full rounded-xl p-1 text-left transition-[box-shadow,transform] duration-150 active:scale-[0.99]"
        style={{
          boxShadow: free ? "0 0 0 1px var(--color-accent)" : "0 0 0 1px rgba(242,241,238,0.08)",
        }}
      >
        <Panel className="rounded-[12px] bg-bg-elevated p-4">
          <h2 className="font-display text-2xl font-semibold tracking-tight">{t("start.free")}</h2>
          <p className="mt-2 text-sm text-muted">
            No diriges a nadie. El paddock te ve. Si una escudería se interesa, te ofrecerán el muro.
          </p>
        </Panel>
      </button>

      <TeamGrid
        teams={grid}
        drivers={db.drivers}
        sponsors={db.sponsors}
        picked={free ? null : picked}
        onPick={(id) => {
          setPicked(id);
          setFree(false);
        }}
      />
      <div className="sticky bottom-0 mt-4 bg-gradient-to-t from-bg via-bg to-transparent pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button
          size="lg"
          variant="solid"
          className="w-full"
          disabled={!free && !picked}
          onClick={() => {
            const name = managerName.trim().replace(/\s+/g, " ");
            const opts = {
              dbId: prefs.selectedDbId,
              slotName: prefs.slotNameDraft,
              playerManagerName: name.length >= 2 ? name : undefined,
              playerNationality: managerNat,
            };
            if (free) newCareer(null, opts);
            else if (picked) newCareer(picked, opts);
          }}
        >
          {free ? t("start.free.cta") : playerTeamId ? t("start.over") : t("take.wall")}
        </Button>
      </div>
    </main>
  );
}

export function DriverSelect() {
  const prefs = usePrefs();
  const newDriverCareer = useGame((s) => s.newDriverCareer);
  const setPhase = useGame((s) => s.setPhase);
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nat, setNat] = useState("ARG");
  const [number, setNumber] = useState(18);
  const db = useMemo(() => startDb(prefs.selectedDbId), [prefs.selectedDbId]);
  const grid = useMemo(() => startingTeams(db), [db]);
  const meta = choiceMeta(prefs.selectedDbId);

  const used = useMemo(() => usedRaceNumbers(db.drivers), [db.drivers]);
  const taken = used.has(number);
  const cleanName = name.trim().replace(/\s+/g, " ");
  const canStart = Boolean(picked) && cleanName.length >= 2 && number >= 2 && number <= 99 && !taken;

  return (
    <main className="page-wide py-6 sm:py-10">
      <button
        type="button"
        onClick={() => setPhase("title")}
        className="min-h-11 text-sm text-muted hover:text-fg"
      >
        Atrás
      </button>
      <header className="mt-2 mb-6">
        <Lights className="mb-3" />
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          Modo Piloto
        </h1>
        <p className="mt-2 max-w-xl text-muted">
          Tienes 18 años y debutas como reserva. El potencial es de leyenda. Elige nombre, dorsal y
          la escudería que te da el primer asiento · {meta.name} {meta.version}.
          Los dorsales los ocupan titulares y reserva; libres y cantera no bloquean el número.
        </p>
      </header>

      <Panel className="mb-4">
        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-muted">
          Tu nombre
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre y apellido"
          maxLength={40}
          className="mt-2 h-12 w-full rounded-md bg-bg-subtle px-3 text-fg placeholder:text-muted"
        />
        <label className="mt-4 block text-xs font-medium uppercase tracking-[0.16em] text-muted">
          Nacionalidad
        </label>
        <div className="mt-2">
          <NationalitySelect value={nat} onChange={setNat} />
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted">Dorsal</p>
            <p className="mt-1 text-xs text-muted">Del 2 al 99. Puedes cambiarlo luego.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="secondary"
              onClick={() => setNumber((n) => Math.max(2, n - 1))}
            >
              −
            </Button>
            <span className="w-10 text-center font-display text-2xl font-semibold tabular-nums">
              {number}
            </span>
            <Button
              size="icon"
              variant="secondary"
              onClick={() => setNumber((n) => Math.min(99, n + 1))}
            >
              +
            </Button>
          </div>
        </div>
        {taken ? (
          <p className="mt-2 text-sm text-accent">El {number} ya está en la parrilla.</p>
        ) : null}
      </Panel>

      <TeamGrid
        teams={grid}
        drivers={db.drivers}
        sponsors={db.sponsors}
        picked={picked}
        onPick={setPicked}
        driverSeat
      />
      <div className="sticky bottom-0 mt-4 bg-gradient-to-t from-bg via-bg to-transparent pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button
          size="lg"
          variant="solid"
          className="w-full"
          disabled={!canStart}
          onClick={() =>
            picked &&
            newDriverCareer(picked, cleanName, number, {
              dbId: prefs.selectedDbId,
              slotName: prefs.slotNameDraft,
              playerNationality: nat,
            })
          }
        >
          Debut como reserva
        </Button>
      </div>
    </main>
  );
}

function TeamGrid({
  teams,
  drivers,
  sponsors,
  picked,
  onPick,
  driverSeat,
}: {
  teams: Team[];
  drivers: Driver[];
  sponsors?: Sponsor[];
  picked: string | null;
  onPick: (id: string) => void;
  driverSeat?: boolean;
}) {
  if (!teams.length) {
    return <p className="text-sm text-muted">No hay escuderías en esta parrilla.</p>;
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {teams.map((team) => {
        const line = teamDrivers(drivers, team.id);
        const reserves = teamReserves(drivers, team.id);
        const selected = picked === team.id;
        const weakestReserve = [...reserves].sort((a, b) => a.reputation - b.reputation)[0];
        return (
          <button
            key={team.id}
            type="button"
            onClick={() => onPick(team.id)}
            className="rounded-xl p-1 text-left transition-[box-shadow,transform] duration-150 active:scale-[0.99]"
            style={{
              boxShadow: selected ? `0 0 0 1px ${team.color}` : "0 0 0 1px rgba(242,241,238,0.08)",
            }}
          >
            <Panel className="rounded-[12px] bg-bg-elevated p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <TeamMark team={team} />
                    <h2 className="font-display text-2xl font-semibold tracking-tight">{teamName(team, sponsors)}</h2>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {team.engine} · {challengeLabel(team.challenge)}
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted">{carOverall(team.car)}</span>
              </div>
              {team.brief && !driverSeat ? (
                <p className="mt-3 text-sm text-pretty text-muted">{team.brief}</p>
              ) : null}
              <p className="mt-3 text-sm text-fg">
                {line.length
                  ? line.map((d) => d.name.split(" ").slice(-1)[0]).join(" · ")
                  : "Sin titulares"}
                {driverSeat ? (
                  reserves.length >= 2 && weakestReserve ? (
                    <span className="text-muted">
                      {" "}
                      · sales al lugar de {weakestReserve.name.split(" ").slice(-1)[0]}
                    </span>
                  ) : reserves.length === 1 ? (
                    <span className="text-muted">
                      {" "}
                      · entras como segunda reserva junto a {reserves[0]!.name.split(" ").slice(-1)[0]}
                    </span>
                  ) : (
                    <span className="text-muted"> · asiento de reserva libre</span>
                  )
                ) : reserves.length ? (
                  <span className="text-muted">
                    {" "}
                    · reserva {reserves.map((d) => d.name.split(" ").slice(-1)[0]).join(", ")}
                  </span>
                ) : null}
              </p>
            </Panel>
          </button>
        );
      })}
    </div>
  );
}
