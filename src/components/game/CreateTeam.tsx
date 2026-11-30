import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { nationalityOptions } from "@/lib/game/data";
import { choiceMeta, resolveStartDatabase } from "@/lib/game/database";
import { readPrefs } from "@/lib/game/prefs";
import { age, carOverall, overall, statusLabel } from "@/lib/game/format";
import { usedRaceNumbers } from "@/lib/game/systems";
import { useGame } from "@/lib/game/store";
import type { CustomDriverDraft, Driver, SeatRole, Team } from "@/lib/game/types";
import { ColorField, Field, NationalitySelect, NumberField, editorPagePad, fieldInput } from "./fields";
import { Lights, Panel, SectionLabel } from "./widgets";
import { cn } from "@/lib/utils";

const SWATCHES = [
  "#C41E3A",
  "#3671C6",
  "#27F4D2",
  "#E8002D",
  "#229971",
  "#FF8000",
  "#52E252",
  "#0093CC",
  "#B6BABD",
  "#5E8FAA",
  "#F2F1EE",
  "#1A1C1F",
];

const SLOTS: { role: SeatRole; label: string; hint: string }[] = [
  { role: "f1", label: "Titular 1", hint: "Asiento de carrera. Podés dejarlo vacío y fichar en el mercado." },
  { role: "f1", label: "Titular 2", hint: "Segundo asiento. Tampoco es obligatorio ahora." },
  { role: "reserve", label: "Reserva 1", hint: "Cubre bajas. Lo normal es una sola reserva." },
  { role: "reserve", label: "Reserva 2", hint: "Opcional. Casi nadie lleva dos." },
];

type SlotKind = "empty" | "new" | "existing";

type SlotState = {
  kind: SlotKind;
  role: SeatRole;
  draft: CustomDriverDraft;
};

function blankDraft(role: SeatRole, n: number): CustomDriverDraft {
  return {
    name: "",
    number: n === 0 ? 11 : n === 1 ? 22 : n === 2 ? 33 : 44,
    nationality: "ARG",
    age: 22,
    pace: 74,
    racecraft: 72,
    wet: 70,
    development: 82,
    consistency: 72,
    potential: 88,
    role,
  };
}

function emptySlots(): SlotState[] {
  return SLOTS.map((s, i) => ({
    kind: "empty",
    role: s.role,
    draft: blankDraft(s.role, i),
  }));
}

function fromExisting(d: Driver, year: number, role: SeatRole): CustomDriverDraft {
  return {
    name: d.name,
    number: d.number,
    nationality: d.nationality,
    age: age(d, year),
    pace: d.pace,
    racecraft: d.racecraft,
    wet: d.wet,
    development: d.development,
    consistency: d.consistency,
    potential: d.potential,
    role,
    existingId: d.id,
  };
}

export function CreateTeam() {
  const newCareer = useGame((s) => s.newCareer);
  const setPhase = useGame((s) => s.setPhase);
  const [name, setName] = useState("");
  const [managerName, setManagerName] = useState("");
  const [managerNat, setManagerNat] = useState("ARG");
  const [color, setColor] = useState("#C41E3A");
  const [engine, setEngine] = useState("Independiente");
  const [country, setCountry] = useState("ARG");
  const [car, setCar] = useState({ chassis: 68, aero: 68, pu: 70, reliability: 70 });
  const [slots, setSlots] = useState<SlotState[]>(emptySlots);
  const [err, setErr] = useState<string | null>(null);

  const db = useMemo(() => resolveStartDatabase(readPrefs().selectedDbId), []);
  const startYear = db.startYear ?? choiceMeta(readPrefs().selectedDbId).startYear;
  const ov = carOverall(car);
  const clean = name.trim().replace(/\s+/g, " ");
  const takenIds = useMemo(
    () => new Set(slots.map((s) => s.draft.existingId).filter((id): id is string => Boolean(id))),
    [slots],
  );
  const numCounts = useMemo(() => {
    const taken = usedRaceNumbers(db.drivers);
    for (const slot of slots) {
      if (slot.kind === "existing" && slot.draft.existingId) taken.delete(db.drivers.find((d) => d.id === slot.draft.existingId)?.number ?? -1);
    }
    const m = new Map<number, number>();
    for (const n of taken) m.set(n, 1);
    for (const slot of slots) {
      if (slot.kind === "empty") continue;
      if (slot.kind === "existing") continue;
      m.set(slot.draft.number, (m.get(slot.draft.number) ?? 0) + 1);
    }
    for (const slot of slots) {
      if (slot.kind !== "existing") continue;
      m.set(slot.draft.number, (m.get(slot.draft.number) ?? 0) + 1);
    }
    return m;
  }, [db.drivers, slots]);

  const canStart = clean.length >= 2;

  function patchSlot(i: number, patch: Partial<SlotState>) {
    setSlots((list) => list.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }

  function patchDraft(i: number, patch: Partial<CustomDriverDraft>) {
    setSlots((list) =>
      list.map((s, idx) => (idx === i ? { ...s, draft: { ...s.draft, ...patch } } : s)),
    );
  }

  return (
    <main className={cn("mx-auto min-h-dvh max-w-3xl px-4 py-6 sm:py-10", editorPagePad)}>
      <button
        type="button"
        onClick={() => setPhase("select")}
        className="min-h-11 text-sm text-muted hover:text-fg"
      >
        Atrás
      </button>
      <header className="mt-2 mb-6">
        <Lights className="mb-3" />
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          Tu escudería
        </h1>
        <p className="mt-2 max-w-xl text-muted">
          Entras a competir con las escuderías de la parrilla y las que aparezcan después. No reemplazas a
          nadie. Los asientos pueden quedar vacíos: los fichás en la partida.
        </p>
      </header>

      <Panel className="mb-4">
        <SectionLabel>Identidad</SectionLabel>
        <Field label="Tu nombre">
          <input
            value={managerName}
            onChange={(e) => setManagerName(e.target.value)}
            placeholder="Nombre y apellido (opcional)"
            maxLength={40}
            className={fieldInput}
          />
        </Field>
        <div className="mt-3">
          <Field label="Nacionalidad">
            <NationalitySelect value={managerNat} onChange={setManagerNat} />
          </Field>
        </div>
        <Field label="Nombre">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre de la escudería"
            maxLength={28}
            className={fieldInput}
          />
        </Field>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Motor">
            <input
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              maxLength={24}
              className={fieldInput}
            />
          </Field>
          <Field label="País">
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className={fieldInput}
            >
              {nationalityOptions().map((n) => (
                <option key={n.code} value={n.code}>
                  {n.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-4">
          <ColorField label="Color" value={color} onChange={setColor} />
          <div className="mt-2 flex flex-wrap gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => setColor(c)}
                className="size-8 rounded-full"
                style={{
                  background: c,
                  boxShadow:
                    color.toUpperCase() === c ? "0 0 0 2px var(--color-fg)" : "0 0 0 1px rgba(242,241,238,0.2)",
                }}
              />
            ))}
          </div>
        </div>
      </Panel>

      <Panel className="mb-4">
        <SectionLabel>Coche de salida</SectionLabel>
        <p className="mb-3 text-sm text-muted">Ritmo combinado {ov}. Parte desde atrás del medio.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField
            label="Chasis"
            value={car.chassis}
            min={55}
            max={88}
            onChange={(n) => setCar((c) => ({ ...c, chassis: n }))}
          />
          <NumberField
            label="Aerodinámica"
            value={car.aero}
            min={55}
            max={88}
            onChange={(n) => setCar((c) => ({ ...c, aero: n }))}
          />
          <NumberField
            label="Unidad de potencia"
            value={car.pu}
            min={55}
            max={88}
            onChange={(n) => setCar((c) => ({ ...c, pu: n }))}
          />
          <NumberField
            label="Fiabilidad"
            value={car.reliability}
            min={55}
            max={88}
            onChange={(n) => setCar((c) => ({ ...c, reliability: n }))}
          />
        </div>
      </Panel>

      <Panel className="mb-4">
        <SectionLabel>Pilotos de salida</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Dos titulares y hasta dos reservas. Lo normal de las escuderías es una sola. Cada asiento
          puede quedar vacío, ser un piloto nuevo o uno de la base. Si falta un titular, lo fichás en
          el mercado antes de lanzar la temporada.
        </p>
        <div className="flex flex-col gap-3">
          {slots.map((slot, i) => (
            <DriverSlotCard
              key={SLOTS[i]!.label}
              slot={slot}
              meta={SLOTS[i]!}
              drivers={db.drivers}
              teams={db.teams}
              takenIds={takenIds}
              numberTaken={(numCounts.get(slot.draft.number) ?? 0) > 1}
              onKind={(kind) => {
                if (kind === "empty") {
                  patchSlot(i, { kind, draft: { ...blankDraft(slot.role, i) } });
                } else if (kind === "new") {
                  patchSlot(i, {
                    kind,
                    draft: { ...blankDraft(slot.role, i), existingId: undefined },
                  });
                } else {
                  patchSlot(i, { kind, draft: { ...blankDraft(slot.role, i) } });
                }
              }}
              onDraft={(patch) => patchDraft(i, patch)}
              onPickExisting={(d) =>
                patchSlot(i, { kind: "existing", draft: fromExisting(d, startYear, slot.role) })
              }
            />
          ))}
        </div>
      </Panel>

      {err ? <p className="mb-3 text-sm text-accent">{err}</p> : null}

      <div className="mt-6">
        <Button
          size="lg"
          variant="solid"
          className="w-full"
          disabled={!canStart}
          onClick={() => {
            if (!canStart) {
              setErr("Ponle un nombre a la escudería.");
              return;
            }
            const filled = slots
              .filter((s) => s.kind !== "empty")
              .filter((s) =>
                s.kind === "existing" ? Boolean(s.draft.existingId) : s.draft.name.trim().length >= 2,
              )
              .map((s) => ({ ...s.draft, role: s.role }));
            const mgr = managerName.trim().replace(/\s+/g, " ");
            newCareer(null, {
              dbId: readPrefs().selectedDbId,
              slotName: readPrefs().slotNameDraft,
              playerManagerName: mgr.length >= 2 ? mgr : undefined,
              playerNationality: managerNat,
              customTeam: {
                name: clean,
                color,
                engine,
                country,
                car,
                drivers: filled,
                managerName: mgr.length >= 2 ? mgr : undefined,
              },
            });
          }}
        >
          Fundar y salir a pista
        </Button>
      </div>
    </main>
  );
}

function DriverSlotCard({
  slot,
  meta,
  drivers,
  teams,
  takenIds,
  numberTaken,
  onKind,
  onDraft,
  onPickExisting,
}: {
  slot: SlotState;
  meta: { role: SeatRole; label: string; hint: string };
  drivers: Driver[];
  teams: Team[];
  takenIds: Set<string>;
  numberTaken: boolean;
  onKind: (k: SlotKind) => void;
  onDraft: (p: Partial<CustomDriverDraft>) => void;
  onPickExisting: (d: Driver) => void;
}) {
  const kinds: { id: SlotKind; label: string }[] = [
    { id: "empty", label: "Vacío" },
    { id: "new", label: "Nuevo" },
    { id: "existing", label: "De la base" },
  ];

  return (
    <div className="rounded-lg bg-bg-subtle p-3">
      <div className="mb-2">
        <p className="font-medium">{meta.label}</p>
        <p className="text-xs text-muted">{meta.hint}</p>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-1">
        {kinds.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => onKind(k.id)}
            className={cn(
              "min-h-11 rounded-md px-2 text-sm font-medium",
              slot.kind === k.id ? "bg-fg text-bg" : "bg-bg-elevated text-fg",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>

      {slot.kind === "empty" ? (
        <p className="text-sm text-muted">Sin piloto. Lo cubrís vos en el mercado.</p>
      ) : null}

      {slot.kind === "existing" ? (
        <ExistingPicker
          drivers={drivers}
          teams={teams}
          takenIds={takenIds}
          selectedId={slot.draft.existingId}
          onPick={onPickExisting}
        />
      ) : null}

      {slot.kind === "new" ? (
        <>
          <Field label="Nombre">
            <input
              value={slot.draft.name}
              onChange={(e) => onDraft({ name: e.target.value })}
              placeholder="Nombre y apellido"
              maxLength={40}
              className={fieldInput}
            />
          </Field>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <NumberField
              label="Dorsal"
              value={slot.draft.number}
              min={2}
              max={99}
              onChange={(n) => onDraft({ number: n })}
            />
            <NumberField
              label="Edad"
              value={slot.draft.age}
              min={17}
              max={42}
              onChange={(n) => onDraft({ age: n })}
            />
          </div>
          <div className="mt-3">
            <Field label="Nacionalidad">
              <select
                value={slot.draft.nationality}
                onChange={(e) => onDraft({ nationality: e.target.value })}
                className={fieldInput}
              >
                {nationalityOptions().map((n) => (
                  <option key={n.code} value={n.code}>
                    {n.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <NumberField label="Ritmo" value={slot.draft.pace} min={50} max={96} onChange={(n) => onDraft({ pace: n })} />
            <NumberField
              label="Pista"
              value={slot.draft.racecraft}
              min={50}
              max={96}
              onChange={(n) => onDraft({ racecraft: n })}
            />
            <NumberField label="Lluvia" value={slot.draft.wet} min={50} max={96} onChange={(n) => onDraft({ wet: n })} />
            <NumberField
              label="Constancia"
              value={slot.draft.consistency}
              min={50}
              max={96}
              onChange={(n) => onDraft({ consistency: n })}
            />
            <NumberField
              label="Desarrollo"
              value={slot.draft.development}
              min={50}
              max={99}
              onChange={(n) => onDraft({ development: n })}
            />
            <NumberField
              label="Potencial"
              value={slot.draft.potential}
              min={60}
              max={99}
              onChange={(n) => onDraft({ potential: n })}
            />
          </div>
          {numberTaken ? <p className="mt-2 text-sm text-accent">Dorsal repetido.</p> : null}
        </>
      ) : null}
    </div>
  );
}

function ExistingPicker({
  drivers,
  teams,
  takenIds,
  selectedId,
  onPick,
}: {
  drivers: Driver[];
  teams: Team[];
  takenIds: Set<string>;
  selectedId?: string;
  onPick: (d: Driver) => void;
}) {
  const [q, setQ] = useState("");
  const [browsing, setBrowsing] = useState(!selectedId);
  const selected = drivers.find((d) => d.id === selectedId) ?? null;
  const query = q.trim().toLowerCase();
  const rows = useMemo(() => {
    return drivers
      .filter((d) => d.status !== "retired")
      .filter((d) => {
        if (!query) return true;
        const team = teams.find((t) => t.id === d.teamId);
        return `${d.name} ${d.code} ${d.nationality} ${team?.name ?? ""} ${team?.shortName ?? ""}`
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => overall(b) - overall(a))
      .slice(0, 48);
  }, [drivers, query, teams]);

  if (selected && !browsing) {
    const team = teams.find((t) => t.id === selected.teamId);
    return (
      <div className="rounded-md bg-bg-elevated p-3">
        <p className="font-medium">{selected.name}</p>
        <p className="text-sm text-muted">
          #{selected.number} · {statusLabel(selected.status)}
          {team ? ` · ${team.name}` : " · sin equipo"} · OVR {overall(selected)}
        </p>
        <Button
          className="mt-3 w-full"
          variant="secondary"
          onClick={() => {
            setQ("");
            setBrowsing(true);
          }}
        >
          Cambiar piloto
        </Button>
      </div>
    );
  }

  return (
    <div>
      <Field label="Buscar en la base">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nombre, equipo, código"
          className={fieldInput}
        />
      </Field>
      <ul className="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto">
        {rows.map((d) => {
          const team = teams.find((t) => t.id === d.teamId);
          const taken = takenIds.has(d.id) && d.id !== selectedId;
          return (
            <li key={d.id}>
              <button
                type="button"
                disabled={taken}
                onClick={() => {
                  setBrowsing(false);
                  onPick(d);
                }}
                className="flex min-h-12 w-full items-center justify-between rounded-md bg-bg-elevated px-3 text-left text-sm disabled:opacity-40"
              >
                <span className="min-w-0 truncate">
                  {d.name}
                  <span className="ml-2 text-xs text-muted">
                    #{d.number} · {statusLabel(d.status)}
                    {team ? ` · ${team.shortName}` : ""}
                  </span>
                </span>
                <span className="ml-2 shrink-0 font-mono text-xs tabular-nums text-muted">{overall(d)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!rows.length ? <p className="mt-2 text-sm text-muted">Nadie con esa búsqueda.</p> : null}
    </div>
  );
}
