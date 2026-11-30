import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { nationalityOptions } from "@/lib/game/data";
import {
  blankDriver,
  blankTeam,
  blankTrack,
  cloneDatabase,
  collectRuleIssues,
  autoFixRules,
  deleteEditedDatabase,
  listDatabaseChoices,
  listEditedRecords,
  loadEditedRecord,
  parseChoiceId,
  saveEditedDatabase,
  selectedDatabaseId,
  stockDatabase,
  stockKey,
  stockPack,
  worldToDraft,
  matchingRulePreset,
  applyRulePreset,
  projectDriverAges,
  type RuleIssue,
  type RulePresetId,
} from "@/lib/game/database";
import { carOverall, MAX_RESERVES, numberLabel, overall, teamDrivers, teamName, teamReserves } from "@/lib/game/format";
import { useT } from "@/lib/game/i18n";
import { blankScheduled, changeHeadline, joinNote, leaveNote, rebrandNote } from "@/lib/game/schedule";
import {
  applyTeamDeal,
  blankSponsor,
  dealForSlot,
  dealsSummary,
  dropTeamDeal,
  makeDeal,
  slotLabel,
  sponsorById,
} from "@/lib/game/sponsors";
import { useGame } from "@/lib/game/store";
import { isDriverMode, isSpectator } from "@/lib/game/systems";
import type {
  CarStats,
  Driver,
  DriverStatus,
  GameDatabase,
  RaceWeekend,
  ScheduledChange,
  Sponsor,
  SponsorSlot,
  StockDbId,
  Team,
  TrackKind,
} from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { ColorField, Field, NumberField, editorPagePad, fieldInput } from "./fields";
import { Lights, Panel, SectionLabel, TeamMark } from "./widgets";
import { askConfirm } from "./Confirm";

type Tab = "tracks" | "teams" | "drivers" | "sponsors" | "schedule" | "rules";

const TABS: { id: Tab; label: string }[] = [
  { id: "tracks", label: "Circuitos" },
  { id: "teams", label: "Escuderías" },
  { id: "drivers", label: "Pilotos" },
  { id: "sponsors", label: "Sponsors" },
  { id: "schedule", label: "Cambios programados" },
  { id: "rules", label: "Reglamento" },
];

const KINDS: { id: TrackKind; label: string }[] = [
  { id: "balanced", label: "Mixto" },
  { id: "street", label: "Callejero" },
  { id: "power", label: "Potencia" },
  { id: "aero", label: "Aero" },
];

const STATUSES: { id: DriverStatus; label: string }[] = [
  { id: "f1", label: "Titular" },
  { id: "reserve", label: "Reserva" },
  { id: "free", label: "Libre" },
  { id: "f2", label: "Cantera" },
  { id: "retired", label: "Retirado" },
];

const MIXED = Symbol("mixed");
type Mixed<T> = T | typeof MIXED;

function shared<T, V>(items: T[], get: (item: T) => V): Mixed<V> {
  if (!items.length) return MIXED;
  const first = get(items[0]!);
  for (let i = 1; i < items.length; i++) {
    if (!Object.is(get(items[i]!), first)) return MIXED;
  }
  return first;
}

function MixedNumber({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: Mixed<number>;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <NumberField
      key={`${label}-${value === MIXED ? "m" : String(value)}`}
      label={label}
      value={value === MIXED ? 0 : value}
      blank={value === MIXED}
      min={min}
      max={max}
      step={step}
      onChange={onChange}
    />
  );
}

function MixedText({
  label,
  value,
  onChange,
  maxLength,
  mono,
}: {
  label: string;
  value: Mixed<string>;
  onChange: (v: string) => void;
  maxLength?: number;
  mono?: boolean;
}) {
  return (
    <Field label={label}>
      <input
        value={value === MIXED ? "" : value}
        placeholder={value === MIXED ? "Varios valores" : undefined}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldInput, mono && "font-mono uppercase")}
      />
    </Field>
  );
}

function MixedCheck({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: Mixed<boolean>;
  onChange: (v: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = value === MIXED;
  }, [value]);
  return (
    <label className="flex min-h-12 items-center gap-3">
      <input
        ref={ref}
        type="checkbox"
        checked={value === true}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-current"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

function SortMenu({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.id === value)?.label ?? "Ordenar";
  return (
    <div className="relative">
      <Button size="sm" variant="secondary" onClick={() => setOpen((v) => !v)}>
        <ArrowUpDown className="mr-1.5 size-3.5" />
        {current}
      </Button>
      {open ? (
        <div className="absolute right-0 z-30 mt-1 min-w-44 overflow-hidden rounded-md bg-bg-elevated p-1 shadow-[0_0_0_1px_rgba(242,241,238,0.1)]">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                onChange(o.id);
                setOpen(false);
              }}
              className={cn(
                "flex min-h-10 w-full items-center rounded px-3 text-left text-sm",
                value === o.id ? "bg-fg text-bg" : "hover:bg-bg-subtle",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CheckAll({
  allOn,
  someOn,
  count,
  onToggle,
}: {
  allOn: boolean;
  someOn: boolean;
  count: number;
  onToggle: (on: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = someOn && !allOn;
  }, [allOn, someOn]);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input
        ref={ref}
        type="checkbox"
        checked={allOn}
        onChange={(e) => onToggle(e.target.checked)}
        className="size-4 accent-current"
      />
      <span>{count ? `${count} sel.` : "Todo"}</span>
    </label>
  );
}

function PickRow({
  picked,
  active,
  onPick,
  onSelect,
  children,
}: {
  picked: boolean;
  active: boolean;
  onPick: (on: boolean) => void;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-1">
      <label className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-bg-subtle">
        <input
          type="checkbox"
          checked={picked}
          onChange={(e) => onPick(e.target.checked)}
          aria-label="Seleccionar"
          className="size-4 accent-current"
        />
      </label>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "flex min-h-12 min-w-0 flex-1 items-center justify-between rounded-md px-3 text-left text-sm",
          active ? "bg-fg text-bg" : picked ? "bg-accent/16 text-fg" : "bg-bg-elevated text-fg",
        )}
      >
        {children}
      </button>
    </li>
  );
}

type AgeBase = { year: number; births: Record<string, number> };

function captureAgeBase(db: GameDatabase): AgeBase {
  const births: Record<string, number> = {};
  for (const d of db.drivers) births[d.id] = d.birthYear;
  return { year: db.startYear ?? 2026, births };
}

function syncAgeBase(base: AgeBase, prev: GameDatabase, next: GameDatabase, agesChange: boolean): AgeBase {
  const births = { ...base.births };
  const prevYear = prev.startYear ?? base.year;
  const yearMoved = (next.startYear ?? prevYear) !== prevYear;
  const prevById = new Map(prev.drivers.map((d) => [d.id, d]));
  const shift = agesChange ? 0 : prevYear - base.year;
  for (const d of next.drivers) {
    const old = prevById.get(d.id);
    if (!old) {
      births[d.id] = d.birthYear - shift;
      continue;
    }
    if (old.birthYear === d.birthYear || yearMoved) continue;
    births[d.id] = d.birthYear - shift;
  }
  for (const id of Object.keys(births)) {
    if (!next.drivers.some((d) => d.id === id)) delete births[id];
  }
  return { year: base.year, births };
}

export function DatabaseEditor({ live }: { live: boolean }) {
  const world = useGame();
  const t = useT();
  const initialChoice = live ? "" : selectedDatabaseId();
  const initialParsed = parseChoiceId(initialChoice);
  const [sourceId, setSourceId] = useState(initialChoice);
  const [editingId, setEditingId] = useState<string | undefined>(
    initialParsed.kind === "edited" ? initialParsed.value : undefined,
  );
  const [packName, setPackName] = useState(() => {
    if (live) return world.dbName ?? "Partida";
    if (initialParsed.kind === "edited") {
      return loadEditedRecord(initialParsed.value)?.name ?? "Edición";
    }
    return `${stockPack(initialParsed.value).name} editada`;
  });
  const [draft, setDraft] = useState<GameDatabase>(() => {
    if (live) return worldToDraft(world);
    if (initialParsed.kind === "edited") {
      const rec = loadEditedRecord(initialParsed.value);
      if (rec) return cloneDatabase(rec.db);
    }
    return cloneDatabase(stockDatabase(initialParsed.kind === "stock" ? (initialParsed.value as StockDbId) : "2026-original"));
  });
  const [tab, setTab] = useState<Tab>("tracks");
  const [q, setQ] = useState("");
  const [selTrack, setSelTrack] = useState<string | null>(null);
  const [selTeam, setSelTeam] = useState<string | null>(null);
  const [selDriver, setSelDriver] = useState<string | null>(null);
  const [selSponsor, setSelSponsor] = useState<string | null>(null);
  const [selEvent, setSelEvent] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [issues, setIssues] = useState<RuleIssue[] | null>(null);
  const [adjustAges, setAdjustAges] = useState(false);
  const [ageBase, setAgeBase] = useState<AgeBase>(() => captureAgeBase(
    live
      ? worldToDraft(world)
      : initialParsed.kind === "edited"
        ? (loadEditedRecord(initialParsed.value)?.db ?? stockDatabase("2026-original"))
        : stockDatabase(initialParsed.kind === "stock" ? (initialParsed.value as StockDbId) : "2026-original"),
  ));
  const year = live ? world.year : (draft.startYear ?? 2026);
  const choices = listDatabaseChoices();

  function commit(next: GameDatabase, opts?: { ageTool?: boolean }) {
    if (!opts?.ageTool) setAgeBase((base) => syncAgeBase(base, draft, next, adjustAges));
    setDraft(next);
    setDirty(true);
    setMsg(null);
    setIssues(null);
  }

  function applyStartYear(nextYear: number, agesChange: boolean) {
    const year = Math.max(1950, Math.min(2100, Math.round(nextYear)));
    const drivers = projectDriverAges(draft.drivers, ageBase.year, ageBase.births, year, agesChange);
    commit({ ...draft, startYear: year, drivers }, { ageTool: true });
  }

  async function back() {
    if (dirty && !(await askConfirm("Hay cambios sin guardar. ¿Salís igual?"))) return;
    if (live) world.setPhase("hub");
    else world.setPhase("title");
  }

  async function loadSource(id: string) {
    if (dirty && !(await askConfirm("Hay cambios sin guardar. ¿Cambiás de base igual?"))) return;
    const parsed = parseChoiceId(id);
    let loaded: GameDatabase | null = null;
    if (parsed.kind === "edited") {
      const rec = loadEditedRecord(parsed.value);
      if (!rec) return;
      loaded = cloneDatabase(rec.db);
      setEditingId(rec.id);
      setPackName(rec.name);
    } else {
      const sid = parsed.value as StockDbId;
      loaded = cloneDatabase(stockDatabase(sid));
      setEditingId(undefined);
      setPackName(`${stockPack(sid).name} editada`);
    }
    setDraft(loaded);
    setAgeBase(captureAgeBase(loaded));
    setAdjustAges(false);
    setSourceId(id);
    setDirty(false);
    setIssues(null);
    setMsg(null);
  }

  function persistDraft(next: GameDatabase, asNew = false) {
    if (live) {
      world.applyLiveDraft(next);
      setDraft(next);
      setDirty(false);
      setIssues(null);
      setMsg("Cambios aplicados a esta partida.");
      return;
    }
    const rec = saveEditedDatabase(next, {
      id: asNew ? undefined : editingId,
      name: packName,
      asNew,
    });
    setEditingId(rec.id);
    setSourceId(`edit:${rec.id}`);
    setPackName(rec.name);
    setDraft(rec.db);
    setDirty(false);
    setIssues(null);
    setMsg(asNew ? "Guardada como nueva edición." : "Guardado. Al iniciar una partida podés elegir esta base.");
  }

  function save(asNew = false) {
    const found = collectRuleIssues(draft);
    if (found.length) {
      setIssues(found);
      setMsg(null);
      return;
    }
    persistDraft(draft, asNew);
  }

  const query = q.trim().toLowerCase();

  return (
    <main className={cn("page-wide py-6", editorPagePad)}>
      <button type="button" onClick={back} className="min-h-11 text-sm text-muted hover:text-fg">
        Atrás
      </button>
      <header className="mt-2 mb-4">
        <Lights className="mb-3" />
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {live ? "Editor de partida" : "Editor de base de datos"}
        </h1>
        <p className="mt-2 max-w-xl text-muted">
          {live
            ? "Cambia la parrilla, el calendario, los sponsors y el reglamento de esta carrera. Nada se aplica hasta que guardes."
            : "Elegí qué base editar — las de fábrica o cualquiera de las tuyas. Ponéle nombre y guardá varias ediciones."}
        </p>
      </header>

      {!live ? (
        <Panel className="mb-4">
          <SectionLabel>{t("editor.source")}</SectionLabel>
          <div className="flex flex-col gap-2">
            {choices.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => loadSource(c.id)}
                className={cn(
                  "min-h-12 rounded-md px-3 py-2 text-left text-sm",
                  sourceId === c.id ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
                )}
              >
                <span className="font-medium">{c.name}</span>
                <span className={cn("ml-2 text-[11px]", sourceId === c.id ? "text-bg/70" : "text-muted")}>
                  {c.kind === "edited" ? "editada" : "fábrica"} · {c.startYear}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3">
            <Field label={t("editor.name")} hint="Así aparece al empezar una partida.">
              <input
                value={packName}
                maxLength={48}
                onChange={(e) => {
                  setPackName(e.target.value);
                  setDirty(true);
                }}
                className={fieldInput}
              />
            </Field>
          </div>
        </Panel>
      ) : null}

      <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setQ("");
            }}
            className={cn(
              "min-h-11 shrink-0 rounded-md px-3 text-sm",
              tab === item.id ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab !== "rules" && tab !== "schedule" ? (
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            tab === "tracks"
              ? "Buscar circuito"
              : tab === "teams"
                ? "Buscar escudería"
                : tab === "sponsors"
                  ? "Buscar sponsor"
                  : "Buscar piloto"
          }
          className={cn(fieldInput, "mb-3")}
        />
      ) : null}

      {tab === "tracks" ? (
        <TracksTab
          draft={draft}
          query={query}
          selected={selTrack}
          onSelect={setSelTrack}
          onChange={commit}
        />
      ) : null}
      {tab === "teams" ? (
        <TeamsTab
          draft={draft}
          query={query}
          selected={selTeam}
          year={year}
          live={live}
          onSelect={setSelTeam}
          onChange={commit}
        />
      ) : null}
      {tab === "drivers" ? (
        <DriversTab
          draft={draft}
          query={query}
          selected={selDriver}
          year={year}
          live={live}
          onSelect={setSelDriver}
          onChange={commit}
        />
      ) : null}
      {tab === "sponsors" ? (
        <SponsorsTab
          draft={draft}
          query={query}
          selected={selSponsor}
          onSelect={setSelSponsor}
          onChange={commit}
        />
      ) : null}
      {tab === "schedule" ? (
        <ScheduleTab
          draft={draft}
          selected={selEvent}
          onSelect={setSelEvent}
          onChange={commit}
        />
      ) : null}
      {tab === "rules" ? (
        <RulesTab
          draft={draft}
          onChange={commit}
          agesChange={adjustAges}
          onAgesChange={setAdjustAges}
          onApplyYear={applyStartYear}
          ageBase={ageBase}
          live={live}
          canPickSeat={live && !isDriverMode(world) && !isSpectator(world)}
        />
      ) : null}

      {issues?.length ? (
        <Panel
          className="mt-4 p-4"
          style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-accent) 45%, transparent)" }}
        >
          <SectionLabel>El reglamento no se cumple</SectionLabel>
          <ul className="flex flex-col gap-2 text-sm">
            {issues.map((it) => (
              <li key={it.id}>{it.message}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">
            Podés corregirlo a mano o dejar que el editor sume o saque escuderías y circuitos al azar hasta
            cumplir el reglamento.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              variant="solid"
              onClick={() => {
                const fixed = autoFixRules(draft, {
                  keepTeamId: live ? world.playerTeamId : undefined,
                  year,
                });
                setDraft(fixed);
                setDirty(true);
                persistDraft(fixed);
              }}
            >
              Arreglar automático
            </Button>
            <Button variant="secondary" onClick={() => setIssues(null)}>
              Editar a mano
            </Button>
          </div>
        </Panel>
      ) : null}

      {msg ? <p className="mt-4 text-sm text-ok">{msg}</p> : null}

      <div className="mt-8 flex flex-col gap-2">
        <Button size="lg" variant="solid" className="w-full" onClick={() => save(false)}>
          Guardar
        </Button>
        {!live ? (
          <Button size="lg" variant="secondary" className="w-full" onClick={() => save(true)}>
            {t("editor.saveas")}
          </Button>
        ) : null}
        {!live && editingId ? (
          <Button
            size="lg"
            variant="danger"
            className="w-full"
            onClick={async () => {
              if (!(await askConfirm("¿Borrás esta edición? Las demás se quedan.", { danger: true }))) return;
              deleteEditedDatabase(editingId);
              const stock = stockKey(draft.stockId ?? "2026-original");
              await loadSource(stock);
              setMsg("Edición borrada.");
            }}
          >
            Borrar esta edición
          </Button>
        ) : null}
        <p className="text-center text-[11px] text-muted">
          {dirty
            ? "Hay cambios sin guardar."
            : !live && listEditedRecords().length
              ? `${listEditedRecords().length} edición${listEditedRecords().length === 1 ? "" : "es"} en disco.`
              : "Sin cambios."}
        </p>
      </div>
    </main>
  );
}

function TracksTab({
  draft,
  query,
  selected,
  onSelect,
  onChange,
}: {
  draft: GameDatabase;
  query: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (d: GameDatabase) => void;
}) {
  const [sort, setSort] = useState("slot");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const onCal = new Set(draft.initialTrackIds);
  const rows = useMemo(() => {
    const filtered = draft.tracks.filter((t) => {
      if (!query) return true;
      return `${t.name} ${t.city} ${t.country}`.toLowerCase().includes(query);
    });
    return [...filtered].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, "es");
      if (sort === "country") return a.country.localeCompare(b.country, "es") || a.name.localeCompare(b.name, "es");
      if (sort === "kind") return a.kind.localeCompare(b.kind) || a.slot - b.slot;
      if (sort === "laps") return (a.laps ?? 56) - (b.laps ?? 56);
      if (sort === "cal") {
        const ac = onCal.has(a.id) ? 0 : 1;
        const bc = onCal.has(b.id) ? 0 : 1;
        return ac - bc || a.slot - b.slot;
      }
      return a.slot - b.slot;
    });
  }, [draft.tracks, query, sort, draft.initialTrackIds]);

  const pickedIds = rows.filter((t) => picked.has(t.id)).map((t) => t.id);
  const bulk = pickedIds.length >= 2;
  const editIds = bulk ? pickedIds : selected ? [selected] : pickedIds.slice(0, 1);
  const current = !bulk && editIds[0] ? (draft.tracks.find((t) => t.id === editIds[0]) ?? null) : null;
  const batch = bulk ? draft.tracks.filter((t) => picked.has(t.id)) : [];
  const allOn = rows.length > 0 && rows.every((t) => picked.has(t.id));
  const someOn = rows.some((t) => picked.has(t.id));

  function togglePick(id: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    if (on) onSelect(id);
  }

  function toggleAll(on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      for (const t of rows) {
        if (on) next.add(t.id);
        else next.delete(t.id);
      }
      return next;
    });
  }

  function patch(id: string, p: Partial<RaceWeekend>) {
    onChange({
      ...draft,
      tracks: draft.tracks.map((t) => (t.id === id ? { ...t, ...p } : t)),
    });
  }

  function patchMany(p: Partial<RaceWeekend>) {
    const ids = new Set(editIds);
    onChange({
      ...draft,
      tracks: draft.tracks.map((t) => (ids.has(t.id) ? { ...t, ...p } : t)),
    });
  }

  function setCalendar(on: boolean, ids: string[]) {
    const drop = new Set(ids);
    const next = on
      ? [...new Set([...draft.initialTrackIds, ...ids])]
      : draft.initialTrackIds.filter((id) => !drop.has(id));
    onChange({ ...draft, initialTrackIds: next });
  }

  const form = bulk ? (
    <Panel>
      <SectionLabel>Editando {batch.length} circuitos</SectionLabel>
      <p className="mb-3 text-sm text-muted">
        Los campos iguales se muestran. Los que no coinciden quedan en blanco: al escribir se aplican a todos.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MixedText label="Nombre" value={shared(batch, (t) => t.name)} onChange={(v) => patchMany({ name: v })} />
        <MixedText label="Ciudad" value={shared(batch, (t) => t.city)} onChange={(v) => patchMany({ city: v })} />
        <MixedText
          label="País"
          value={shared(batch, (t) => t.country)}
          maxLength={3}
          mono
          onChange={(v) => patchMany({ country: v.toUpperCase().slice(0, 3) })}
        />
        <Field label="Tipo">
          <select
            value={shared(batch, (t) => t.kind) === MIXED ? "" : (shared(batch, (t) => t.kind) as TrackKind)}
            onChange={(e) => patchMany({ kind: e.target.value as TrackKind })}
            className={fieldInput}
          >
            {shared(batch, (t) => t.kind) === MIXED ? <option value="">Varios</option> : null}
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <MixedNumber
          label="Mes"
          value={shared(batch, (t) => t.month ?? 6)}
          min={1}
          max={12}
          onChange={(n) => patchMany({ month: n })}
        />
        <MixedNumber
          label="Día"
          value={shared(batch, (t) => t.day ?? 15)}
          min={1}
          max={31}
          onChange={(n) => patchMany({ day: n })}
        />
        <MixedNumber
          label="Vueltas"
          value={shared(batch, (t) => (t.laps && t.laps > 0 ? t.laps : 56))}
          min={1}
          max={100}
          onChange={(n) => patchMany({ laps: n })}
        />
      </div>
      <div className="mt-4">
        <MixedCheck
          label="En el calendario inicial"
          value={shared(batch, (t) => onCal.has(t.id))}
          onChange={(on) => setCalendar(on, editIds)}
        />
        <MixedCheck
          label="Cita fija (no sale del calendario con facilidad)"
          value={shared(batch, (t) => Boolean(t.core))}
          onChange={(on) => patchMany({ core: on })}
        />
      </div>
      <Button
        className="mt-4 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar ${batch.length} circuitos?`, { danger: true }))) return;
          const drop = new Set(editIds);
          onChange({
            ...draft,
            tracks: draft.tracks.filter((t) => !drop.has(t.id)),
            initialTrackIds: draft.initialTrackIds.filter((id) => !drop.has(id)),
          });
          setPicked(new Set());
          onSelect(null);
        }}
      >
        Eliminar seleccionados
      </Button>
    </Panel>
  ) : current ? (
    <Panel>
      <SectionLabel>Circuito</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Nombre">
          <input
            value={current.name}
            onChange={(e) => patch(current.id, { name: e.target.value })}
            className={fieldInput}
          />
        </Field>
        <Field label="Ciudad">
          <input
            value={current.city}
            onChange={(e) => patch(current.id, { city: e.target.value })}
            className={fieldInput}
          />
        </Field>
        <Field label="País">
          <input
            value={current.country}
            onChange={(e) => patch(current.id, { country: e.target.value.toUpperCase().slice(0, 3) })}
            maxLength={3}
            className={cn(fieldInput, "font-mono uppercase")}
          />
        </Field>
        <Field label="Tipo">
          <select
            value={current.kind}
            onChange={(e) => patch(current.id, { kind: e.target.value as TrackKind })}
            className={fieldInput}
          >
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <NumberField
          label="Mes"
          value={current.month ?? 6}
          min={1}
          max={12}
          onChange={(n) => patch(current.id, { month: n })}
        />
        <NumberField
          label="Día"
          value={current.day ?? 15}
          min={1}
          max={31}
          onChange={(n) => patch(current.id, { day: n })}
        />
        <NumberField
          label="Vueltas"
          value={current.laps && current.laps > 0 ? current.laps : 56}
          min={1}
          max={100}
          onChange={(n) => patch(current.id, { laps: n })}
        />
      </div>
      <label className="mt-4 flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          checked={onCal.has(current.id)}
          onChange={(e) => setCalendar(e.target.checked, [current.id])}
          className="size-4 accent-current"
        />
        <span className="text-sm">En el calendario inicial</span>
      </label>
      <label className="flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          checked={Boolean(current.core)}
          onChange={(e) => patch(current.id, { core: e.target.checked })}
          className="size-4 accent-current"
        />
        <span className="text-sm">Cita fija (no sale del calendario con facilidad)</span>
      </label>
      <Button
        className="mt-4 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar ${current.name}?`, { danger: true }))) return;
          onChange({
            ...draft,
            tracks: draft.tracks.filter((t) => t.id !== current.id),
            initialTrackIds: draft.initialTrackIds.filter((id) => id !== current.id),
          });
          setPicked((prev) => {
            const next = new Set(prev);
            next.delete(current.id);
            return next;
          });
          onSelect(null);
        }}
      >
        Eliminar circuito
      </Button>
    </Panel>
  ) : (
    <p className="text-sm text-muted">Elegí un circuito, tildá varios para editarlos juntos, o creá uno nuevo.</p>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionLabel>
            {onCal.size} en calendario · {draft.tracks.length} en el pozo
          </SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            <CheckAll allOn={allOn} someOn={someOn} count={picked.size} onToggle={toggleAll} />
            <SortMenu
              value={sort}
              onChange={setSort}
              options={[
                { id: "slot", label: "Fecha" },
                { id: "name", label: "Nombre" },
                { id: "country", label: "País" },
                { id: "kind", label: "Tipo" },
                { id: "laps", label: "Vueltas" },
                { id: "cal", label: "Calendario" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const t = blankTrack({ slot: 50, month: 6, day: 15 });
                onChange({
                  ...draft,
                  tracks: [...draft.tracks, t],
                });
                setPicked(new Set());
                onSelect(t.id);
              }}
            >
              Nuevo
            </Button>
          </div>
        </div>
        <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto lg:max-h-[62dvh]">
          {rows.map((t) => (
            <PickRow
              key={t.id}
              picked={picked.has(t.id)}
              active={selected === t.id && !bulk}
              onPick={(on) => togglePick(t.id, on)}
              onSelect={() => onSelect(t.id)}
            >
              <span className="truncate">
                {t.name}
                <span className={cn("ml-2 text-xs", selected === t.id && !bulk ? "text-bg/70" : "text-muted")}>
                  {t.city}
                </span>
              </span>
              <span className={cn("ml-2 shrink-0 text-[11px]", selected === t.id && !bulk ? "text-bg/70" : "text-muted")}>
                {onCal.has(t.id) ? "en parrilla" : "fuera"}
              </span>
            </PickRow>
          ))}
        </ul>
      </div>
      <div className="lg:col-span-3">{form}</div>
    </div>
  );
}

function TeamsTab({
  draft,
  query,
  selected,
  year,
  live,
  onSelect,
  onChange,
}: {
  draft: GameDatabase;
  query: string;
  selected: string | null;
  year: number;
  live: boolean;
  onSelect: (id: string | null) => void;
  onChange: (d: GameDatabase) => void;
}) {
  const [sort, setSort] = useState("name");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const onGrid = new Set(draft.initialTeamIds);
  const rows = useMemo(() => {
    const filtered = draft.teams.filter((t) => {
      if (!query) return true;
      return `${t.name} ${t.engine} ${t.country}`.toLowerCase().includes(query);
    });
    return [...filtered].sort((a, b) => {
      if (sort === "prestige") return b.prestige - a.prestige || a.name.localeCompare(b.name, "es");
      if (sort === "pace") return carOverall(b.car) - carOverall(a.car) || a.name.localeCompare(b.name, "es");
      if (sort === "factory") return b.factory - a.factory;
      if (sort === "budget") return b.budget - a.budget;
      if (sort === "country") return a.country.localeCompare(b.country, "es") || a.name.localeCompare(b.name, "es");
      if (sort === "grid") {
        const ac = onGrid.has(a.id) ? 0 : 1;
        const bc = onGrid.has(b.id) ? 0 : 1;
        return ac - bc || a.name.localeCompare(b.name, "es");
      }
      return a.name.localeCompare(b.name, "es");
    });
  }, [draft.teams, query, sort, draft.initialTeamIds]);

  const pickedIds = rows.filter((t) => picked.has(t.id)).map((t) => t.id);
  const bulk = pickedIds.length >= 2;
  const editIds = bulk ? pickedIds : selected ? [selected] : pickedIds.slice(0, 1);
  const current = !bulk && editIds[0] ? (draft.teams.find((t) => t.id === editIds[0]) ?? null) : null;
  const batch = bulk ? draft.teams.filter((t) => picked.has(t.id)) : [];
  const seats = current ? teamDrivers(draft.drivers, current.id) : [];
  const reserves = current ? teamReserves(draft.drivers, current.id) : [];
  const allOn = rows.length > 0 && rows.every((t) => picked.has(t.id));
  const someOn = rows.some((t) => picked.has(t.id));

  function togglePick(id: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    if (on) onSelect(id);
  }

  function toggleAll(on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      for (const t of rows) {
        if (on) next.add(t.id);
        else next.delete(t.id);
      }
      return next;
    });
  }

  function patch(id: string, p: Partial<Team>) {
    onChange({
      ...draft,
      teams: draft.teams.map((t) => (t.id === id ? { ...t, ...p } : t)),
    });
  }

  function patchMany(p: Partial<Team>) {
    const ids = new Set(editIds);
    onChange({
      ...draft,
      teams: draft.teams.map((t) => (ids.has(t.id) ? { ...t, ...p } : t)),
    });
  }

  function patchCar(key: keyof CarStats, n: number) {
    const ids = new Set(editIds);
    onChange({
      ...draft,
      teams: draft.teams.map((t) => (ids.has(t.id) ? { ...t, car: { ...t.car, [key]: n } } : t)),
    });
  }

  function setGrid(on: boolean, ids: string[]) {
    const drop = new Set(ids);
    const next = on
      ? [...new Set([...draft.initialTeamIds, ...ids])]
      : draft.initialTeamIds.filter((id) => !drop.has(id));
    onChange({
      ...draft,
      initialTeamIds: next,
      teams: draft.teams.map((t) => (drop.has(t.id) ? { ...t, active: on } : t)),
    });
  }

  const form = bulk ? (
    <Panel>
      <SectionLabel>Editando {batch.length} escuderías</SectionLabel>
      <p className="mb-3 text-sm text-muted">
        Los campos iguales se muestran. Los que no coinciden quedan en blanco: al escribir se aplican a todos.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MixedText label="Nombre" value={shared(batch, (t) => t.name)} onChange={(v) => patchMany({ name: v })} />
        <MixedText
          label="Corto"
          value={shared(batch, (t) => t.shortName)}
          maxLength={3}
          mono
          onChange={(v) => patchMany({ shortName: v.toUpperCase().slice(0, 3) })}
        />
        <MixedText label="Motor" value={shared(batch, (t) => t.engine)} onChange={(v) => patchMany({ engine: v })} />
        <MixedText
          label="País"
          value={shared(batch, (t) => t.country)}
          maxLength={3}
          mono
          onChange={(v) => patchMany({ country: v.toUpperCase().slice(0, 3) })}
        />
      </div>
      <div className="mt-3">
        <ColorField
          label="Color"
          value={shared(batch, (t) => t.color) === MIXED ? "#C41E3A" : (shared(batch, (t) => t.color) as string)}
          blank={shared(batch, (t) => t.color) === MIXED}
          onChange={(c) => patchMany({ color: c })}
        />
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <MixedNumber label="Chasis" value={shared(batch, (t) => t.car.chassis)} onChange={(n) => patchCar("chassis", n)} />
        <MixedNumber label="Aerodinámica" value={shared(batch, (t) => t.car.aero)} onChange={(n) => patchCar("aero", n)} />
        <MixedNumber label="Unidad de potencia" value={shared(batch, (t) => t.car.pu)} onChange={(n) => patchCar("pu", n)} />
        <MixedNumber
          label="Fiabilidad"
          value={shared(batch, (t) => t.car.reliability)}
          onChange={(n) => patchCar("reliability", n)}
        />
        <MixedNumber
          label="Fábrica"
          value={shared(batch, (t) => Math.round(t.factory))}
          onChange={(n) => patchMany({ factory: n })}
        />
        <MixedNumber
          label="Prestigio"
          value={shared(batch, (t) => Math.round(t.prestige))}
          onChange={(n) => patchMany({ prestige: n })}
        />
        {live ? (
          <MixedNumber
            label="Presupuesto (M€)"
            value={shared(batch, (t) => Math.round(t.budget))}
            onChange={(n) => patchMany({ budget: n })}
          />
        ) : null}
      </div>
      <div className="mt-4">
        <MixedCheck
          label="En la parrilla inicial"
          value={shared(batch, (t) => onGrid.has(t.id))}
          onChange={(on) => setGrid(on, editIds)}
        />
      </div>
      <Button
        className="mt-4 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar ${batch.length} escuderías? Los pilotos quedan libres.`, { danger: true }))) {
            return;
          }
          const drop = new Set(editIds);
          onChange({
            ...draft,
            teams: draft.teams.filter((t) => !drop.has(t.id)),
            initialTeamIds: draft.initialTeamIds.filter((id) => !drop.has(id)),
            drivers: draft.drivers.map((d) =>
              d.teamId && drop.has(d.teamId)
                ? { ...d, teamId: null, status: d.status === "retired" ? d.status : "free", contractYears: 0, salary: 0 }
                : d,
            ),
          });
          setPicked(new Set());
          onSelect(null);
        }}
      >
        Eliminar seleccionadas
      </Button>
    </Panel>
  ) : current ? (
    <Panel>
      <SectionLabel>Escudería</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Nombre">
          <input
            value={current.name}
            onChange={(e) => patch(current.id, { name: e.target.value })}
            className={fieldInput}
          />
        </Field>
        <Field label="Corto">
          <input
            value={current.shortName}
            onChange={(e) => patch(current.id, { shortName: e.target.value.toUpperCase().slice(0, 3) })}
            maxLength={3}
            className={cn(fieldInput, "font-mono uppercase")}
          />
        </Field>
        <Field label="Motor">
          <input
            value={current.engine}
            onChange={(e) => patch(current.id, { engine: e.target.value })}
            className={fieldInput}
          />
        </Field>
        <Field label="País">
          <input
            value={current.country}
            onChange={(e) => patch(current.id, { country: e.target.value.toUpperCase().slice(0, 3) })}
            maxLength={3}
            className={cn(fieldInput, "font-mono uppercase")}
          />
        </Field>
      </div>
      <div className="mt-3">
        <ColorField label="Color" value={current.color} onChange={(c) => patch(current.id, { color: c })} />
      </div>
      <p className="mt-4 text-sm text-muted">Ritmo {carOverall(current.car)}</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <NumberField
          label="Chasis"
          value={current.car.chassis}
          onChange={(n) => patch(current.id, { car: { ...current.car, chassis: n } })}
        />
        <NumberField
          label="Aerodinámica"
          value={current.car.aero}
          onChange={(n) => patch(current.id, { car: { ...current.car, aero: n } })}
        />
        <NumberField
          label="Unidad de potencia"
          value={current.car.pu}
          onChange={(n) => patch(current.id, { car: { ...current.car, pu: n } })}
        />
        <NumberField
          label="Fiabilidad"
          value={current.car.reliability}
          onChange={(n) => patch(current.id, { car: { ...current.car, reliability: n } })}
        />
        <NumberField
          label="Fábrica"
          value={Math.round(current.factory)}
          onChange={(n) => patch(current.id, { factory: n })}
        />
        <NumberField
          label="Prestigio"
          value={Math.round(current.prestige)}
          onChange={(n) => patch(current.id, { prestige: n })}
        />
        {live ? (
          <NumberField
            label="Presupuesto (M€)"
            value={Math.round(current.budget)}
            onChange={(n) => patch(current.id, { budget: n })}
          />
        ) : null}
      </div>
      <label className="mt-4 flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          checked={onGrid.has(current.id)}
          onChange={(e) => setGrid(e.target.checked, [current.id])}
          className="size-4 accent-current"
        />
        <span className="text-sm">En la parrilla inicial</span>
      </label>
      <div className="mt-4">
        <SectionLabel>Pilotos asignados</SectionLabel>
        {seats.length || reserves.length ? (
          <ul className="text-sm">
            {seats.map((d) => (
              <li key={d.id} className="py-1">
                {d.name} · titular · {numberLabel(d)}
              </li>
            ))}
            {reserves.map((d) => (
              <li key={d.id} className="py-1 text-muted">
                {d.name} · reserva · {numberLabel(d)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            Sin pilotos. No es obligatorio: al iniciar se cubren los asientos vacíos.
          </p>
        )}
        <p className="mt-2 text-xs text-muted">Asigná o creá pilotos en la pestaña Pilotos.</p>
      </div>
      <div className="mt-4">
        <SectionLabel>Sponsors del nombre</SectionLabel>
        <p className="mb-2 text-xs text-muted">
          El primero va delante del nombre, el segundo detrás. Un sponsor no puede estar en dos escuderías.
        </p>
        <TeamSponsorFields draft={draft} team={current} onChange={onChange} />
      </div>
      <Button
        className="mt-4 w-full"
        variant="secondary"
        onClick={() => {
          const d = blankDriver(year, {
            status: seats.length < 2 ? "f1" : "reserve",
            teamId: current.id,
            contractYears: 2,
            salary: 1.2,
          });
          onChange({ ...draft, drivers: [...draft.drivers, d] });
        }}
      >
        Crear piloto para esta escudería
      </Button>
      <Button
        className="mt-2 w-full"
        variant="danger"
        onClick={async () => {
          if (
            !(await askConfirm(`¿Eliminar ${current.name}? Los pilotos quedan libres.`, {
              danger: true,
            }))
          ) {
            return;
          }
          onChange({
            ...draft,
            teams: draft.teams.filter((t) => t.id !== current.id),
            initialTeamIds: draft.initialTeamIds.filter((id) => id !== current.id),
            drivers: draft.drivers.map((d) =>
              d.teamId === current.id
                ? { ...d, teamId: null, status: d.status === "retired" ? d.status : "free", contractYears: 0, salary: 0 }
                : d,
            ),
          });
          setPicked((prev) => {
            const next = new Set(prev);
            next.delete(current.id);
            return next;
          });
          onSelect(null);
        }}
      >
        Eliminar escudería
      </Button>
    </Panel>
  ) : (
    <p className="text-sm text-muted">Elegí una escudería, tildá varias para editarlas juntas, o creá una nueva.</p>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionLabel>
            {onGrid.size} en parrilla · {draft.teams.length} en total
          </SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            <CheckAll allOn={allOn} someOn={someOn} count={picked.size} onToggle={toggleAll} />
            <SortMenu
              value={sort}
              onChange={setSort}
              options={[
                { id: "name", label: "Nombre" },
                { id: "prestige", label: "Prestigio" },
                { id: "pace", label: "Ritmo" },
                { id: "factory", label: "Fábrica" },
                { id: "budget", label: "Presupuesto" },
                { id: "grid", label: "Parrilla" },
                { id: "country", label: "País" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const t = blankTeam({ active: false, joinYear: year });
                onChange({ ...draft, teams: [...draft.teams, t] });
                setPicked(new Set());
                onSelect(t.id);
              }}
            >
              Nueva
            </Button>
          </div>
        </div>
        <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto lg:max-h-[62dvh]">
          {rows.map((t) => (
            <PickRow
              key={t.id}
              picked={picked.has(t.id)}
              active={selected === t.id && !bulk}
              onPick={(on) => togglePick(t.id, on)}
              onSelect={() => onSelect(t.id)}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <TeamMark team={t} />
                <span className="min-w-0 truncate">{t.name}</span>
              </span>
              <span className={cn("ml-2 shrink-0 text-[11px]", selected === t.id && !bulk ? "text-bg/70" : "text-muted")}>
                {onGrid.has(t.id) ? "parrilla" : "fuera"}
              </span>
            </PickRow>
          ))}
        </ul>
      </div>
      <div className="lg:col-span-3">{form}</div>
    </div>
  );
}

function DriversTab({
  draft,
  query,
  selected,
  year,
  live,
  onSelect,
  onChange,
}: {
  draft: GameDatabase;
  query: string;
  selected: string | null;
  year: number;
  live?: boolean;
  onSelect: (id: string | null) => void;
  onChange: (d: GameDatabase) => void;
}) {
  const [sort, setSort] = useState("name");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const rows = useMemo(() => {
    const filtered = draft.drivers.filter((d) => {
      if (!query) return true;
      const team = draft.teams.find((t) => t.id === d.teamId);
      return `${d.name} ${d.code} ${d.nationality} ${team?.name ?? ""}`.toLowerCase().includes(query);
    });
    return [...filtered].sort((a, b) => {
      if (sort === "number") return a.number - b.number || a.name.localeCompare(b.name, "es");
      if (sort === "ovr") return overall(b) - overall(a) || a.name.localeCompare(b.name, "es");
      if (sort === "age") return a.birthYear - b.birthYear || a.name.localeCompare(b.name, "es");
      if (sort === "status") return a.status.localeCompare(b.status) || a.name.localeCompare(b.name, "es");
      if (sort === "team") {
        const an = draft.teams.find((t) => t.id === a.teamId)?.name ?? "";
        const bn = draft.teams.find((t) => t.id === b.teamId)?.name ?? "";
        return an.localeCompare(bn, "es") || a.name.localeCompare(b.name, "es");
      }
      if (sort === "nat") return a.nationality.localeCompare(b.nationality) || a.name.localeCompare(b.name, "es");
      return a.name.localeCompare(b.name, "es");
    });
  }, [draft.drivers, draft.teams, query, sort]);

  const pickedIds = rows.filter((d) => picked.has(d.id)).map((d) => d.id);
  const bulk = pickedIds.length >= 2;
  const editIds = bulk ? pickedIds : selected ? [selected] : pickedIds.slice(0, 1);
  const current = !bulk && editIds[0] ? (draft.drivers.find((d) => d.id === editIds[0]) ?? null) : null;
  const batch = bulk ? draft.drivers.filter((d) => picked.has(d.id)) : [];
  const allOn = rows.length > 0 && rows.every((d) => picked.has(d.id));
  const someOn = rows.some((d) => picked.has(d.id));

  function togglePick(id: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    if (on) onSelect(id);
  }

  function toggleAll(on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      for (const d of rows) {
        if (on) next.add(d.id);
        else next.delete(d.id);
      }
      return next;
    });
  }

  function patch(id: string, p: Partial<Driver>) {
    onChange({
      ...draft,
      drivers: draft.drivers.map((d) => (d.id === id ? { ...d, ...p } : d)),
    });
  }

  function patchMany(p: Partial<Driver>) {
    const ids = new Set(editIds);
    onChange({
      ...draft,
      drivers: draft.drivers.map((d) => (ids.has(d.id) ? { ...d, ...p } : d)),
    });
  }

  const statusVal = shared(batch, (d) => d.status);
  const teamVal = shared(batch, (d) => d.teamId ?? "");
  const natVal = shared(batch, (d) => d.nationality);

  const form = bulk ? (
    <Panel>
      <SectionLabel>Editando {batch.length} pilotos</SectionLabel>
      <p className="mb-3 text-sm text-muted">
        Los campos iguales se muestran. Los que no coinciden quedan en blanco: al escribir se aplican a todos.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MixedText label="Nombre" value={shared(batch, (d) => d.name)} onChange={(v) => patchMany({ name: v })} />
        <MixedNumber label="Dorsal" value={shared(batch, (d) => d.number)} onChange={(n) => patchMany({ number: n })} />
        <Field label="Nacionalidad">
          <select
            value={natVal === MIXED ? "" : (natVal as string)}
            onChange={(e) => patchMany({ nationality: e.target.value })}
            className={fieldInput}
          >
            {natVal === MIXED ? <option value="">Varios</option> : null}
            {nationalityOptions().map((n) => (
              <option key={n.code} value={n.code}>
                {n.name}
              </option>
            ))}
          </select>
        </Field>
        <MixedNumber
          label="Edad"
          value={shared(batch, (d) => year - d.birthYear)}
          onChange={(n) => patchMany({ birthYear: year - n })}
        />
        <Field label="Escudería">
          <select
            value={teamVal === MIXED ? "" : (teamVal as string)}
            onChange={(e) => {
              const teamId = e.target.value || null;
              patchMany({
                teamId,
                status: teamId ? "f1" : "free",
                contractYears: teamId ? 1 : 0,
              });
            }}
            className={fieldInput}
          >
            {teamVal === MIXED ? <option value="">Varios</option> : null}
            <option value="">Sin equipo</option>
            {draft.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Estado">
          <select
            value={statusVal === MIXED ? "" : (statusVal as DriverStatus)}
            onChange={(e) => {
              const status = e.target.value as DriverStatus;
              if (status === "free" || status === "retired") {
                patchMany({ status, teamId: null });
              } else {
                patchMany({ status });
              }
            }}
            className={fieldInput}
          >
            {statusVal === MIXED ? <option value="">Varios</option> : null}
            {STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <MixedNumber
          label="Años de contrato"
          value={shared(batch, (d) => d.contractYears)}
          onChange={(n) => patchMany({ contractYears: n })}
        />
        <MixedNumber
          label="Salario (M€)"
          value={shared(batch, (d) => d.salary)}
          step={0.1}
          onChange={(n) => patchMany({ salary: n })}
        />
        <MixedNumber
          label="Moral"
          value={shared(batch, (d) => Math.round(d.morale))}
          min={20}
          max={99}
          onChange={(n) => patchMany({ morale: n })}
        />
      </div>
      {live ? (
        <div className="mt-4">
          <MixedCheck
            label="Se retira al terminar esta temporada"
            hint="Si lo tildás, este es su último mundial."
            value={shared(batch, (d) => d.retiringYear === year)}
            onChange={(on) =>
              patchMany({
                retiringYear: on ? year : undefined,
                retireTalked: on,
              })
            }
          />
        </div>
      ) : null}
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <MixedNumber label="Ritmo" value={shared(batch, (d) => d.pace)} onChange={(n) => patchMany({ pace: n })} />
        <MixedNumber label="Pista" value={shared(batch, (d) => d.racecraft)} onChange={(n) => patchMany({ racecraft: n })} />
        <MixedNumber label="Lluvia" value={shared(batch, (d) => d.wet)} onChange={(n) => patchMany({ wet: n })} />
        <MixedNumber
          label="Constancia"
          value={shared(batch, (d) => d.consistency)}
          onChange={(n) => patchMany({ consistency: n })}
        />
        <MixedNumber
          label="Desarrollo"
          value={shared(batch, (d) => d.development)}
          onChange={(n) => patchMany({ development: n })}
        />
        <MixedNumber
          label="Potencial"
          value={shared(batch, (d) => d.potential)}
          onChange={(n) => patchMany({ potential: n })}
        />
      </div>
      <Button
        className="mt-4 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar ${batch.length} pilotos?`, { danger: true }))) return;
          const drop = new Set(editIds);
          onChange({ ...draft, drivers: draft.drivers.filter((d) => !drop.has(d.id)) });
          setPicked(new Set());
          onSelect(null);
        }}
      >
        Eliminar seleccionados
      </Button>
    </Panel>
  ) : current ? (
    <Panel>
      <SectionLabel>Piloto</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Nombre">
          <input
            value={current.name}
            onChange={(e) => patch(current.id, { name: e.target.value })}
            className={fieldInput}
          />
        </Field>
        <NumberField
          label="Dorsal"
          value={current.number}
          onChange={(n) => patch(current.id, { number: n })}
        />
        <Field label="Nacionalidad">
          <select
            value={nationalityOptions().some((n) => n.code === current.nationality) ? current.nationality : "INT"}
            onChange={(e) => patch(current.id, { nationality: e.target.value })}
            className={fieldInput}
          >
            {!nationalityOptions().some((n) => n.code === current.nationality) ? (
              <option value={current.nationality}>{current.nationality}</option>
            ) : null}
            {nationalityOptions().map((n) => (
              <option key={n.code} value={n.code}>
                {n.name}
              </option>
            ))}
          </select>
        </Field>
        <NumberField
          label="Edad"
          value={year - current.birthYear}
          onChange={(n) => patch(current.id, { birthYear: year - n })}
        />
        <Field label="Escudería">
          <select
            value={current.teamId ?? ""}
            onChange={(e) => {
              const teamId = e.target.value || null;
              patch(current.id, {
                teamId,
                status: teamId ? (current.status === "free" ? "f1" : current.status) : "free",
                contractYears: teamId ? Math.max(1, current.contractYears) : 0,
              });
            }}
            className={fieldInput}
          >
            <option value="">Sin equipo</option>
            {draft.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Estado">
          <select
            value={current.status}
            onChange={(e) => {
              const status = e.target.value as DriverStatus;
              patch(current.id, {
                status,
                teamId: status === "free" || status === "retired" ? null : current.teamId,
              });
            }}
            className={fieldInput}
          >
            {STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <NumberField
          label="Años de contrato"
          value={current.contractYears}
          onChange={(n) => patch(current.id, { contractYears: n })}
        />
        <NumberField
          label="Salario (M€)"
          value={current.salary}
          step={0.1}
          onChange={(n) => patch(current.id, { salary: n })}
        />
        <NumberField
          label="Moral"
          value={Math.round(current.morale)}
          min={20}
          max={99}
          onChange={(n) => patch(current.id, { morale: n })}
        />
      </div>
      {live && current.status !== "retired" && current.status !== "f2" ? (
        <label className="mt-4 flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            checked={current.retiringYear === year}
            onChange={(e) =>
              patch(current.id, {
                retiringYear: e.target.checked ? year : undefined,
                retireTalked: e.target.checked ? true : false,
              })
            }
            className="size-4 accent-current"
          />
          <span>
            <span className="block text-sm font-medium">Se retira al terminar esta temporada</span>
            <span className="block text-xs text-muted">
              {current.retiringYear === year
                ? "Cuelga el casco al cierre de este año."
                : "Si lo tildás, este es su último mundial."}
            </span>
          </span>
        </label>
      ) : null}
      <p className="mt-4 text-sm text-muted">OVR {overall(current)}</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <NumberField label="Ritmo" value={current.pace} onChange={(n) => patch(current.id, { pace: n })} />
        <NumberField
          label="Pista"
          value={current.racecraft}
          onChange={(n) => patch(current.id, { racecraft: n })}
        />
        <NumberField label="Lluvia" value={current.wet} onChange={(n) => patch(current.id, { wet: n })} />
        <NumberField
          label="Constancia"
          value={current.consistency}
          onChange={(n) => patch(current.id, { consistency: n })}
        />
        <NumberField
          label="Desarrollo"
          value={current.development}
          onChange={(n) => patch(current.id, { development: n })}
        />
        <NumberField
          label="Potencial"
          value={current.potential}
          onChange={(n) => patch(current.id, { potential: n })}
        />
      </div>
      <Button
        className="mt-4 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar a ${current.name}?`, { danger: true }))) return;
          onChange({ ...draft, drivers: draft.drivers.filter((d) => d.id !== current.id) });
          setPicked((prev) => {
            const next = new Set(prev);
            next.delete(current.id);
            return next;
          });
          onSelect(null);
        }}
      >
        Eliminar piloto
      </Button>
    </Panel>
  ) : (
    <p className="text-sm text-muted">Elegí un piloto, tildá varios para editarlos juntos, o creá uno nuevo.</p>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionLabel>{draft.drivers.length} pilotos</SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            <CheckAll allOn={allOn} someOn={someOn} count={picked.size} onToggle={toggleAll} />
            <SortMenu
              value={sort}
              onChange={setSort}
              options={[
                { id: "name", label: "Nombre" },
                { id: "number", label: "Dorsal" },
                { id: "ovr", label: "OVR" },
                { id: "age", label: "Edad" },
                { id: "status", label: "Estado" },
                { id: "team", label: "Equipo" },
                { id: "nat", label: "Nacionalidad" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const d = blankDriver(year);
                onChange({ ...draft, drivers: [...draft.drivers, d] });
                setPicked(new Set());
                onSelect(d.id);
              }}
            >
              Nuevo
            </Button>
          </div>
        </div>
        <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto lg:max-h-[62dvh]">
          {rows.map((d) => {
            const team = draft.teams.find((t) => t.id === d.teamId);
            return (
              <PickRow
                key={d.id}
                picked={picked.has(d.id)}
                active={selected === d.id && !bulk}
                onPick={(on) => togglePick(d.id, on)}
                onSelect={() => onSelect(d.id)}
              >
                <span className="truncate">
                  {d.name}
                  <span className={cn("ml-2 text-xs", selected === d.id && !bulk ? "text-bg/70" : "text-muted")}>
                    #{d.number}
                  </span>
                </span>
                <span className={cn("ml-2 shrink-0 text-[11px]", selected === d.id && !bulk ? "text-bg/70" : "text-muted")}>
                  {team?.shortName ?? STATUSES.find((s) => s.id === d.status)?.label}
                </span>
              </PickRow>
            );
          })}
        </ul>
      </div>
      <div className="lg:col-span-3">{form}</div>
    </div>
  );
}

function TeamSponsorFields({
  draft,
  team,
  onChange,
}: {
  draft: GameDatabase;
  team: Team;
  onChange: (d: GameDatabase) => void;
}) {
  const catalog = draft.sponsors ?? [];
  function setSlot(slot: SponsorSlot, sponsorId: string) {
    if (!sponsorId) {
      onChange({
        ...draft,
        teams: draft.teams.map((t) => (t.id === team.id ? dropTeamDeal(t, slot) : t)),
      });
      return;
    }
    const sp = sponsorById(catalog, sponsorId);
    if (!sp) return;
    const existing = dealForSlot(team, slot);
    const deal = makeDeal(sponsorId, slot, existing?.years ?? 2, existing?.annual ?? sp.typicalAnnual, Boolean(sp.recolor && slot === "prefix"), team.color);
    const takenElsewhere = draft.teams.some(
      (t) => t.id !== team.id && (t.sponsors ?? []).some((d) => d.sponsorId === sponsorId),
    );
    const teams = draft.teams.map((t) => {
      if (t.id === team.id) return applyTeamDeal(t, deal, sp);
      if ((t.sponsors ?? []).some((d) => d.sponsorId === sponsorId)) {
        const other = (t.sponsors ?? []).find((d) => d.sponsorId === sponsorId)?.slot;
        return other ? dropTeamDeal(t, other) : t;
      }
      return t;
    });
    onChange({ ...draft, teams });
    void takenElsewhere;
  }
  const prefix = dealForSlot(team, "prefix");
  const suffix = dealForSlot(team, "suffix");
  const used = new Set<string>();
  for (const t of draft.teams) {
    for (const d of t.sponsors ?? []) {
      if (t.id === team.id) continue;
      used.add(d.sponsorId);
    }
  }
  function options(currentId?: string) {
    return catalog.filter((s) => s.id === currentId || !used.has(s.id));
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {(["prefix", "suffix"] as SponsorSlot[]).map((slot) => {
        const deal = slot === "prefix" ? prefix : suffix;
        return (
          <Field key={slot} label={slotLabel(slot)}>
            <select
              value={deal?.sponsorId ?? ""}
              onChange={(e) => setSlot(slot, e.target.value)}
              className={fieldInput}
            >
              <option value="">Ninguno</option>
              {options(deal?.sponsorId).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        );
      })}
    </div>
  );
}

function SponsorsTab({
  draft,
  query,
  selected,
  onSelect,
  onChange,
}: {
  draft: GameDatabase;
  query: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (d: GameDatabase) => void;
}) {
  const [sort, setSort] = useState("name");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const catalog = draft.sponsors ?? [];
  const rows = useMemo(() => {
    const filtered = catalog.filter((s) => {
      if (!query) return true;
      return `${s.name} ${s.sector}`.toLowerCase().includes(query);
    });
    return [...filtered].sort((a, b) => {
      if (sort === "prestige") return (b.prestige ?? 0) - (a.prestige ?? 0) || a.name.localeCompare(b.name, "es");
      if (sort === "annual") return b.typicalAnnual - a.typicalAnnual;
      if (sort === "sector") return a.sector.localeCompare(b.sector, "es") || a.name.localeCompare(b.name, "es");
      return a.name.localeCompare(b.name, "es");
    });
  }, [catalog, query, sort]);
  const pickedIds = rows.filter((s) => picked.has(s.id)).map((s) => s.id);
  const bulk = pickedIds.length >= 2;
  const current = !bulk && (selected ? catalog.find((s) => s.id === selected) : null);
  const allOn = rows.length > 0 && rows.every((s) => picked.has(s.id));
  const someOn = rows.some((s) => picked.has(s.id));

  function togglePick(id: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    if (on) onSelect(id);
  }

  function toggleAll(on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      for (const s of rows) {
        if (on) next.add(s.id);
        else next.delete(s.id);
      }
      return next;
    });
  }

  function patch(id: string, p: Partial<Sponsor>) {
    onChange({
      ...draft,
      sponsors: catalog.map((s) => (s.id === id ? { ...s, ...p } : s)),
    });
  }

  const holders = current
    ? draft.teams.filter((t) => (t.sponsors ?? []).some((d) => d.sponsorId === current.id))
    : [];

  const form = current ? (
    <Panel>
      <SectionLabel>Sponsor</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Nombre">
          <input value={current.name} onChange={(e) => patch(current.id, { name: e.target.value })} className={fieldInput} />
        </Field>
        <Field label="Sector">
          <input value={current.sector} onChange={(e) => patch(current.id, { sector: e.target.value })} className={fieldInput} />
        </Field>
      </div>
      <div className="mt-3">
        <ColorField label="Color" value={current.color} onChange={(c) => patch(current.id, { color: c })} />
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <NumberField
          label="Prestigio"
          value={Math.round(current.prestige ?? 70)}
          min={1}
          max={99}
          onChange={(n) => patch(current.id, { prestige: n })}
        />
        <NumberField
          label="Anual típico (M€)"
          value={current.typicalAnnual}
          min={0.5}
          max={80}
          step={0.5}
          onChange={(n) => patch(current.id, { typicalAnnual: n })}
        />
      </div>
      <label className="mt-4 flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          checked={Boolean(current.recolor)}
          onChange={(e) => patch(current.id, { recolor: e.target.checked })}
          className="size-4 accent-current"
        />
        <span>
          <span className="block text-sm font-medium">Puede pintar el coche</span>
          <span className="block text-xs text-muted">Si entra como sponsor de delante, a veces tiñe el color de la escudería.</span>
        </span>
      </label>
      <p className="mt-3 text-sm text-muted">
        {holders.length
          ? `En: ${holders.map((t) => t.name).join(", ")}`
          : "Libre. Ninguna escudería lo tiene ahora."}
      </p>
      <Button
        className="mt-4 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar a ${current.name}?`, { danger: true }))) return;
          onChange({
            ...draft,
            sponsors: catalog.filter((s) => s.id !== current.id),
            teams: draft.teams.map((t) => {
              const slot = (t.sponsors ?? []).find((d) => d.sponsorId === current.id)?.slot;
              return slot ? dropTeamDeal(t, slot) : t;
            }),
          });
          setPicked((prev) => {
            const next = new Set(prev);
            next.delete(current.id);
            return next;
          });
          onSelect(null);
        }}
      >
        Eliminar sponsor
      </Button>
    </Panel>
  ) : bulk ? (
    <Panel>
      <SectionLabel>Editando {pickedIds.length} sponsors</SectionLabel>
      <Button
        className="mt-2 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm(`¿Eliminar ${pickedIds.length} sponsors?`, { danger: true }))) return;
          const drop = new Set(pickedIds);
          onChange({
            ...draft,
            sponsors: catalog.filter((s) => !drop.has(s.id)),
            teams: draft.teams.map((t) => {
              let next = t;
              for (const d of t.sponsors ?? []) {
                if (drop.has(d.sponsorId)) next = dropTeamDeal(next, d.slot);
              }
              return next;
            }),
          });
          setPicked(new Set());
          onSelect(null);
        }}
      >
        Eliminar seleccionados
      </Button>
    </Panel>
  ) : (
    <p className="text-sm text-muted">Elegí un sponsor o creá uno nuevo.</p>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionLabel>{catalog.length} sponsors</SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            <CheckAll allOn={allOn} someOn={someOn} count={picked.size} onToggle={toggleAll} />
            <SortMenu
              value={sort}
              onChange={setSort}
              options={[
                { id: "name", label: "Nombre" },
                { id: "prestige", label: "Prestigio" },
                { id: "annual", label: "Anual" },
                { id: "sector", label: "Sector" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const s = blankSponsor();
                onChange({ ...draft, sponsors: [...catalog, s] });
                setPicked(new Set());
                onSelect(s.id);
              }}
            >
              Nuevo
            </Button>
          </div>
        </div>
        <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto lg:max-h-[62dvh]">
          {rows.map((s) => (
            <PickRow
              key={s.id}
              picked={picked.has(s.id)}
              active={selected === s.id && !bulk}
              onPick={(on) => togglePick(s.id, on)}
              onSelect={() => onSelect(s.id)}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="truncate">{s.name}</span>
              </span>
              <span className={cn("ml-2 shrink-0 text-[11px]", selected === s.id && !bulk ? "text-bg/70" : "text-muted")}>
                {s.sector}
              </span>
            </PickRow>
          ))}
        </ul>
      </div>
      <div className="lg:col-span-3">{form}</div>
    </div>
  );
}

function ScheduleTab({
  draft,
  selected,
  onSelect,
  onChange,
}: {
  draft: GameDatabase;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (d: GameDatabase) => void;
}) {
  const events = draft.scheduledChanges ?? [];
  const rows = [...events].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  const current = selected ? events.find((e) => e.id === selected) ?? null : null;
  const year = draft.startYear ?? 2026;

  function patchEvent(id: string, p: Partial<ScheduledChange>) {
    onChange({
      ...draft,
      scheduledChanges: events.map((e) => (e.id === id ? { ...e, ...p } : e)),
    });
  }

  function replaceEvent(id: string, next: ScheduledChange) {
    onChange({
      ...draft,
      scheduledChanges: events.map((e) => (e.id === id ? next : e)),
    });
  }

  const form = current ? (
    <Panel>
      <SectionLabel>Cambio {current.year}</SectionLabel>
      <p className="mb-3 text-sm text-muted">{changeHeadline(current, draft.teams, draft.tracks)}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <NumberField
          label="Año"
          value={current.year}
          min={1950}
          max={2100}
          onChange={(n) => patchEvent(current.id, { year: n })}
        />
      </div>
      <label className="mt-3 flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          checked={current.enabled !== false}
          onChange={(e) => patchEvent(current.id, { enabled: e.target.checked })}
          className="size-4 accent-current"
        />
        <span className="text-sm">Habilitado</span>
      </label>

      <div className="mt-5">
        <SectionLabel>Reemplazos de escudería</SectionLabel>
      </div>
      <p className="mb-2 text-xs text-muted">La nueva hereda coche, fábrica, presupuesto, sponsors y pilotos.</p>
      {(current.rebrands ?? []).map((rb, i) => (
        <div key={`rb-${i}`} className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="Sale">
            <select
              value={rb.fromId}
              onChange={(e) => {
                const fromId = e.target.value;
                const rebrands = [...(current.rebrands ?? [])];
                rebrands[i] = {
                  ...rb,
                  fromId,
                  note: rebrandNote(teamLabel(draft, fromId), teamLabel(draft, rb.toId)),
                };
                replaceEvent(current.id, { ...current, rebrands });
              }}
              className={fieldInput}
            >
              {draft.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Entra en su lugar">
            <select
              value={rb.toId}
              onChange={(e) => {
                const toId = e.target.value;
                const rebrands = [...(current.rebrands ?? [])];
                rebrands[i] = {
                  ...rb,
                  toId,
                  note: rebrandNote(teamLabel(draft, rb.fromId), teamLabel(draft, toId)),
                };
                replaceEvent(current.id, { ...current, rebrands });
              }}
              className={fieldInput}
            >
              {draft.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Nota">
              <input
                value={rb.note}
                onChange={(e) => {
                  const rebrands = [...(current.rebrands ?? [])];
                  rebrands[i] = { ...rb, note: e.target.value };
                  replaceEvent(current.id, { ...current, rebrands });
                }}
                className={fieldInput}
              />
            </Field>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              replaceEvent(current.id, { ...current, rebrands: (current.rebrands ?? []).filter((_, j) => j !== i) })
            }
          >
            Quitar reemplazo
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        className="mt-1"
        onClick={() => {
          const from = draft.teams.find((t) => t.active) ?? draft.teams[0];
          const to = draft.teams.find((t) => t.id !== from?.id) ?? from;
          if (!from || !to) return;
          replaceEvent(current.id, {
            ...current,
            rebrands: [...(current.rebrands ?? []), { fromId: from.id, toId: to.id, note: `${from.name} se convierte en ${to.name}.` }],
          });
        }}
      >
        Añadir reemplazo
      </Button>

      <div className="mt-5">
        <SectionLabel>Escuderías que entran</SectionLabel>
      </div>
      {(current.join ?? []).map((j, i) => (
        <div key={`j-${i}`} className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="Escudería">
            <select
              value={j.id}
              onChange={(e) => {
                const id = e.target.value;
                const join = [...(current.join ?? [])];
                join[i] = { ...j, id, note: joinNote(teamLabel(draft, id)) };
                replaceEvent(current.id, { ...current, join });
              }}
              className={fieldInput}
            >
              {draft.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nota">
            <input
              value={j.note}
              onChange={(e) => {
                const join = [...(current.join ?? [])];
                join[i] = { ...j, note: e.target.value };
                replaceEvent(current.id, { ...current, join });
              }}
              className={fieldInput}
            />
          </Field>
          <Button
            variant="secondary"
            onClick={() => replaceEvent(current.id, { ...current, join: (current.join ?? []).filter((_, k) => k !== i) })}
          >
            Quitar
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        className="mt-1"
        onClick={() => {
          const t = draft.teams.find((x) => !x.active) ?? draft.teams[0];
          if (!t) return;
          replaceEvent(current.id, {
            ...current,
            join: [...(current.join ?? []), { id: t.id, note: `${t.name} entra en la parrilla.` }],
          });
        }}
      >
        Añadir entrada
      </Button>

      <div className="mt-5">
        <SectionLabel>Escuderías que salen</SectionLabel>
      </div>
      {(current.leave ?? []).map((l, i) => (
        <div key={`l-${i}`} className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="Escudería">
            <select
              value={l.id}
              onChange={(e) => {
                const id = e.target.value;
                const leave = [...(current.leave ?? [])];
                leave[i] = { ...l, id, note: leaveNote(teamLabel(draft, id)) };
                replaceEvent(current.id, { ...current, leave });
              }}
              className={fieldInput}
            >
              {draft.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nota">
            <input
              value={l.note}
              onChange={(e) => {
                const leave = [...(current.leave ?? [])];
                leave[i] = { ...l, note: e.target.value };
                replaceEvent(current.id, { ...current, leave });
              }}
              className={fieldInput}
            />
          </Field>
          <Button
            variant="secondary"
            onClick={() => replaceEvent(current.id, { ...current, leave: (current.leave ?? []).filter((_, k) => k !== i) })}
          >
            Quitar
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        className="mt-1"
        onClick={() => {
          const t = draft.teams.find((x) => x.active) ?? draft.teams[0];
          if (!t) return;
          replaceEvent(current.id, {
            ...current,
            leave: [...(current.leave ?? []), { id: t.id, note: `${t.name} no inscribe.` }],
          });
        }}
      >
        Añadir salida
      </Button>

      <div className="mt-5">
        <SectionLabel>Calendario</SectionLabel>
      </div>
      <Field label="Entran">
        <select
          multiple
          value={current.calendarAdd ?? []}
          onChange={(e) => {
            const ids = Array.from(e.target.selectedOptions).map((o) => o.value);
            patchEvent(current.id, { calendarAdd: ids });
          }}
          className={cn(fieldInput, "h-32 py-2")}
        >
          {draft.tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.city}
            </option>
          ))}
        </select>
      </Field>
      <div className="mt-2">
        <Field label="Salen">
          <select
            multiple
            value={current.calendarRemove ?? []}
            onChange={(e) => {
              const ids = Array.from(e.target.selectedOptions).map((o) => o.value);
              patchEvent(current.id, { calendarRemove: ids });
            }}
            className={cn(fieldInput, "h-32 py-2")}
          >
            {draft.tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.city}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-5">
        <SectionLabel>Pilotos que surgen</SectionLabel>
      </div>
      {(current.addDrivers ?? []).map((d, i) => (
        <div key={`d-${i}`} className="mb-3 grid grid-cols-2 gap-2">
          <Field label="Nombre">
            <input
              value={d.name}
              onChange={(e) => {
                const addDrivers = [...(current.addDrivers ?? [])];
                addDrivers[i] = { ...d, name: e.target.value };
                replaceEvent(current.id, { ...current, addDrivers });
              }}
              className={fieldInput}
            />
          </Field>
          <Field label="Nacionalidad">
            <select
              value={d.nationality}
              onChange={(e) => {
                const addDrivers = [...(current.addDrivers ?? [])];
                addDrivers[i] = { ...d, nationality: e.target.value };
                replaceEvent(current.id, { ...current, addDrivers });
              }}
              className={fieldInput}
            >
              {nationalityOptions().map((n) => (
                <option key={n.code} value={n.code}>
                  {n.code} · {n.name}
                </option>
              ))}
            </select>
          </Field>
          <NumberField
            label="Edad"
            value={d.age}
            min={16}
            max={28}
            onChange={(n) => {
              const addDrivers = [...(current.addDrivers ?? [])];
              addDrivers[i] = { ...d, age: n };
              replaceEvent(current.id, { ...current, addDrivers });
            }}
          />
          <NumberField
            label="Potencial"
            value={d.potential}
            min={70}
            max={99}
            onChange={(n) => {
              const addDrivers = [...(current.addDrivers ?? [])];
              addDrivers[i] = { ...d, potential: n };
              replaceEvent(current.id, { ...current, addDrivers });
            }}
          />
          <Button
            variant="secondary"
            onClick={() =>
              replaceEvent(current.id, { ...current, addDrivers: (current.addDrivers ?? []).filter((_, k) => k !== i) })
            }
          >
            Quitar piloto
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        onClick={() =>
          replaceEvent(current.id, {
            ...current,
            addDrivers: [...(current.addDrivers ?? []), { name: "Nuevo talento", age: 18, nationality: "INT", potential: 86 }],
          })
        }
      >
        Añadir piloto
      </Button>

      <div className="mt-5">
        <SectionLabel>Rotación de circuitos</SectionLabel>
      </div>
      {(current.rotations ?? []).map((r, i) => (
        <div key={`r-${i}`} className="mb-3 grid grid-cols-2 gap-2">
          <Field label="Circuito A">
            <select
              value={r.trackA}
              onChange={(e) => {
                const rotations = [...(current.rotations ?? [])];
                rotations[i] = { ...r, trackA: e.target.value };
                replaceEvent(current.id, { ...current, rotations });
              }}
              className={fieldInput}
            >
              {draft.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Circuito B">
            <select
              value={r.trackB}
              onChange={(e) => {
                const rotations = [...(current.rotations ?? [])];
                rotations[i] = { ...r, trackB: e.target.value };
                replaceEvent(current.id, { ...current, rotations });
              }}
              className={fieldInput}
            >
              {draft.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <NumberField
            label="Desde"
            value={r.fromYear}
            min={1950}
            max={2100}
            onChange={(n) => {
              const rotations = [...(current.rotations ?? [])];
              rotations[i] = { ...r, fromYear: n };
              replaceEvent(current.id, { ...current, rotations });
            }}
          />
          <NumberField
            label="Hasta"
            value={r.untilYear ?? r.fromYear + 5}
            min={1950}
            max={2100}
            onChange={(n) => {
              const rotations = [...(current.rotations ?? [])];
              rotations[i] = { ...r, untilYear: n };
              replaceEvent(current.id, { ...current, rotations });
            }}
          />
          <label className="col-span-2 flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              checked={r.aOnOdd}
              onChange={(e) => {
                const rotations = [...(current.rotations ?? [])];
                rotations[i] = { ...r, aOnOdd: e.target.checked };
                replaceEvent(current.id, { ...current, rotations });
              }}
              className="size-4 accent-current"
            />
            <span className="text-sm">A corre los años impares (B los pares)</span>
          </label>
          <Button
            variant="secondary"
            onClick={() =>
              replaceEvent(current.id, { ...current, rotations: (current.rotations ?? []).filter((_, k) => k !== i) })
            }
          >
            Quitar rotación
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        onClick={() => {
          const a = draft.tracks.find((t) => t.id === "bel") ?? draft.tracks[0];
          const b = draft.tracks.find((t) => t.id === "bcn") ?? draft.tracks[1] ?? a;
          if (!a || !b) return;
          replaceEvent(current.id, {
            ...current,
            rotations: [
              ...(current.rotations ?? []),
              { trackA: a.id, trackB: b.id, aOnOdd: true, fromYear: current.year, untilYear: current.year + 5 },
            ],
          });
        }}
      >
        Añadir rotación
      </Button>

      <Button
        className="mt-6 w-full"
        variant="danger"
        onClick={async () => {
          if (!(await askConfirm("¿Borrar este cambio programado?", { danger: true }))) return;
          onChange({ ...draft, scheduledChanges: events.filter((e) => e.id !== current.id) });
          onSelect(null);
        }}
      >
        Borrar cambio
      </Button>
    </Panel>
  ) : (
    <p className="text-sm text-muted">Elegí un año o creá un cambio nuevo.</p>
  );

  return (
    <div className="flex flex-col gap-4">
      <Panel>
        <SectionLabel>Cambios programados</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Los programados ocurren aunque el reglamento congele parrilla o calendario. Un año sin nada programado se
          comporta de forma normal.
        </p>
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            checked={draft.scheduledChangesEnabled !== false}
            onChange={(e) => onChange({ ...draft, scheduledChangesEnabled: e.target.checked })}
            className="size-4 accent-current"
          />
          <span>
            <span className="block text-sm font-medium">Habilitar cambios programados</span>
            <span className="block text-xs text-muted">Si lo desactivás, ningún script se ejecuta.</span>
          </span>
        </label>
        <label className="mt-1 flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            checked={Boolean(draft.allowExtraOnScheduled)}
            onChange={(e) => onChange({ ...draft, allowExtraOnScheduled: e.target.checked })}
            className="size-4 accent-current"
          />
          <span>
            <span className="block text-sm font-medium">Permitir cambios extra en esos años</span>
            <span className="block text-xs text-muted">
              Además de lo programado pueden entrar o salir equipos y circuitos al azar, si el reglamento lo permite.
            </span>
          </span>
        </label>
      </Panel>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <SectionLabel>{rows.length} eventos</SectionLabel>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const e = blankScheduled(year);
                onChange({ ...draft, scheduledChanges: [...events, e] });
                onSelect(e.id);
              }}
            >
              Nuevo
            </Button>
          </div>
          <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto lg:max-h-[62dvh]">
            {rows.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => onSelect(e.id)}
                  className={cn(
                    "flex min-h-12 w-full items-center justify-between rounded-md px-3 text-left text-sm",
                    selected === e.id ? "bg-fg text-bg" : "bg-bg-elevated text-fg",
                  )}
                >
                  <span className="min-w-0 truncate">
                    {e.year}
                    {e.enabled === false ? " · off" : ""}
                  </span>
                  <span className={cn("ml-2 shrink-0 text-[11px]", selected === e.id ? "text-bg/70" : "text-muted")}>
                    {changeHeadline(e, draft.teams, draft.tracks)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-3">{form}</div>
      </div>
    </div>
  );
}

function teamLabel(draft: GameDatabase, id: string) {
  return draft.teams.find((t) => t.id === id)?.name ?? "la escudería";
}

function StartYearPanel({
  draft,
  year,
  agesChange,
  ageBase,
  onAgesChange,
  onYear,
}: {
  draft: GameDatabase;
  year: number;
  agesChange: boolean;
  ageBase: AgeBase;
  onAgesChange: (on: boolean) => void;
  onYear: (year: number) => void;
}) {
  const [text, setText] = useState(String(year));
  useEffect(() => setText(String(year)), [year]);

  function commitText() {
    const n = Number(text.trim());
    if (!Number.isFinite(n)) {
      setText(String(year));
      return;
    }
    onYear(Math.max(1950, Math.min(2100, Math.round(n))));
  }

  const samples = draft.drivers.filter((d) => d.status === "f1").slice(0, 3);
  const past = (draft.scheduledChanges ?? []).filter((e) => e.enabled !== false && e.year < year).length;

  return (
    <Panel>
      <SectionLabel>Año inicial</SectionLabel>
      <p className="mb-3 text-sm text-muted">
        Es el año en el que arranca la partida. El calendario y los cambios programados siguen en su fecha: si
        quedan atrás, no se aplican al empezar.
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" className="min-w-12" onClick={() => onYear(year - 1)}>
          −1
        </Button>
        <input
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          className={cn(fieldInput, "text-center font-mono text-lg tabular-nums")}
          aria-label="Año inicial"
        />
        <Button variant="secondary" className="min-w-12" onClick={() => onYear(year + 1)}>
          +1
        </Button>
      </div>
      <div className="mt-2 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => onYear(year - 10)}>
          −10
        </Button>
        <Button variant="secondary" className="flex-1" onClick={() => onYear(year + 10)}>
          +10
        </Button>
      </div>
      <label className="mt-3 flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          checked={agesChange}
          onChange={(e) => onAgesChange(e.target.checked)}
          className="size-4 accent-current"
        />
        <span>
          <span className="block text-sm font-medium">Editar edad</span>
          <span className="block text-xs text-muted">
            Tildado: el año de nacimiento sigue igual y la edad pasa a ser la de {year}. Sin tildar: las edades
            quedan como en esta base y se corre el nacimiento.
          </span>
        </span>
      </label>
      {samples.length ? (
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {samples.map((d) => {
            const base = ageBase.births[d.id] ?? d.birthYear;
            const age = agesChange ? year - base : ageBase.year - base;
            return (
              <li key={d.id} className="text-muted">
                <span className="text-fg">{d.name}</span>
                {agesChange
                  ? ` tendría ${age} años (nació en ${base}).`
                  : ` sigue con ${age} años (nacimiento ${year - age}).`}
              </li>
            );
          })}
        </ul>
      ) : null}
      {past ? (
        <p className="mt-3 text-xs text-muted">
          {past} cambio{past === 1 ? "" : "s"} programado{past === 1 ? "" : "s"} queda{past === 1 ? "" : "n"} antes de{" "}
          {year} y no se aplica{past === 1 ? "" : "n"} al arrancar.
        </p>
      ) : null}
    </Panel>
  );
}

function RulesTab({
  draft,
  onChange,
  agesChange,
  onAgesChange,
  onApplyYear,
  ageBase,
  live,
  canPickSeat,
}: {
  draft: GameDatabase;
  onChange: (d: GameDatabase) => void;
  agesChange: boolean;
  onAgesChange: (v: boolean) => void;
  onApplyYear: (year: number, agesChange: boolean) => void;
  ageBase: AgeBase;
  live: boolean;
  canPickSeat: boolean;
}) {
  const r = draft.rules;
  function patchRules(p: Partial<typeof r>) {
    onChange({ ...draft, rules: { ...r, ...p } });
  }
  const fromYear = draft.startYear ?? 2026;
  const activePreset = matchingRulePreset(draft);
  const presets: { id: RulePresetId; label: string; hint: string }[] = [
    {
      id: "strict",
      label: "Estricto",
      hint: "Por defecto. 10 a 11 escuderías y 22 a 24 circuitos.",
    },
    {
      id: "flexible",
      label: "Flexible",
      hint: "De 9 a 12 escuderías y 20 a 26 circuitos.",
    },
    {
      id: "fluid",
      label: "Fluido",
      hint: "6–22 escuderías y 8–36 circuitos.",
    },
    {
      id: "unlimited",
      label: "Ilimitado",
      hint: "Mínimo 1 escudería y 1 circuito. Máximo: todas las del pozo.",
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <Panel>
        <SectionLabel>Presets de reglamento</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Atajos para mínimos y máximos. Después podés editar las cantidades a mano.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {presets.map((p) => {
            const on = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange(applyRulePreset(draft, p.id))}
                className={cn(
                  "min-h-16 rounded-md px-3 py-2 text-left",
                  on ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
                )}
              >
                <span className="block text-sm font-medium">{p.label}</span>
                <span className={cn("mt-0.5 block text-[11px] leading-snug", on ? "text-bg/70" : "text-muted")}>
                  {p.hint}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
      {live ? null : (
        <StartYearPanel
          draft={draft}
          year={fromYear}
          agesChange={agesChange}
          ageBase={ageBase}
          onAgesChange={(on) => {
            onAgesChange(on);
            onApplyYear(fromYear, on);
          }}
          onYear={(n) => onApplyYear(n, agesChange)}
        />
      )}
      {canPickSeat ? (
        <Panel>
          <SectionLabel>Tu puesto</SectionLabel>
          <p className="mb-3 text-sm text-muted">
            Elegí el muro de esta partida, o quedate libre. Se aplica al guardar. No es un retiro.
          </p>
          <Field label="Escudería">
            <select
              value={draft.liveSeatId ?? ""}
              onChange={(e) => onChange({ ...draft, liveSeatId: e.target.value })}
              className={fieldInput}
            >
              <option value="">Libre, sin muro</option>
              {draft.teams
                .filter((t) => draft.initialTeamIds.includes(t.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {teamName(t, draft.sponsors)}
                  </option>
                ))}
            </select>
          </Field>
          <label className="mt-3 flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              checked={r.allowFiring !== false}
              onChange={(e) => patchRules({ allowFiring: e.target.checked })}
              className="size-4 accent-current"
            />
            <span>
              <span className="block text-sm font-medium">Te pueden echar</span>
              <span className="block text-xs text-muted">
                Si no está tildado, el consejo no te echa nunca, aunque falles los objetivos.
              </span>
            </span>
          </label>
        </Panel>
      ) : null}
      <Panel>
        <SectionLabel>Tamaño de temporada</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Mínimo y máximo de escuderías y circuitos que puede tener una misma temporada. Sin tope en las cajas.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField
            label="Mín. escuderías"
            value={r.minTeams}
            onChange={(n) => patchRules({ minTeams: n })}
          />
          <NumberField
            label="Máx. escuderías"
            value={r.maxTeams}
            onChange={(n) => patchRules({ maxTeams: n })}
          />
          <NumberField
            label="Mín. circuitos"
            value={r.minRaces}
            onChange={(n) => patchRules({ minRaces: n })}
          />
          <NumberField
            label="Máx. circuitos"
            value={r.maxRaces}
            onChange={(n) => patchRules({ maxRaces: n })}
          />
        </div>
      </Panel>
      <Panel>
        <SectionLabel>Parrilla y calendario</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Sin tildar, no hay cambios de un año a otro: se mantiene como está en el año actual.
        </p>
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            checked={r.allowTeamChanges !== false}
            onChange={(e) => patchRules({ allowTeamChanges: e.target.checked })}
          />
          <span>
            <span className="block text-sm font-medium">Permitir cambios de escuderías</span>
            <span className="block text-xs text-muted">
              Si no está tildado, la parrilla se mantiene como en el año actual.
            </span>
          </span>
        </label>
        <label className="mt-1 flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            checked={r.allowCalendarChanges !== false}
            onChange={(e) => patchRules({ allowCalendarChanges: e.target.checked })}
          />
          <span>
            <span className="block text-sm font-medium">Permitir cambios de circuitos</span>
            <span className="block text-xs text-muted">
              Si no está tildado, el calendario se mantiene como en el año actual.
            </span>
          </span>
        </label>
      </Panel>
      <Panel>
        <SectionLabel>Puntos</SectionLabel>
        <p className="mb-3 text-sm text-muted">
          Si son dinámicos, la tabla se estira o se comprime con la parrilla y se escala con el
          calendario para que un campeón de constructores quede cerca de 600–900 puntos, como en la
          F1 real. Con 10 u 11 equipos y 22 a 24 GPs se usa siempre esta distribución, sin tocar.
        </p>
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => patchRules({ dynamicPoints: true })}
            className={cn(
              "min-h-12 rounded-md px-3 text-sm font-medium",
              r.dynamicPoints ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            Dinámicos
          </button>
          <button
            type="button"
            onClick={() => patchRules({ dynamicPoints: false })}
            className={cn(
              "min-h-12 rounded-md px-3 text-sm font-medium",
              !r.dynamicPoints ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            Fijos
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {r.pointsTable.map((pts, i) => (
            <NumberField
              key={i}
              label={`P${i + 1}`}
              value={pts}
              onChange={(n) => {
                const next = [...r.pointsTable];
                next[i] = n;
                patchRules({ pointsTable: next });
              }}
            />
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => patchRules({ pointsTable: [...r.pointsTable, 0] })}
          >
            Sumar puesto
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            disabled={r.pointsTable.length <= 1}
            onClick={() => patchRules({ pointsTable: r.pointsTable.slice(0, -1) })}
          >
            Quitar último
          </Button>
        </div>
      </Panel>
    </div>
  );
}
