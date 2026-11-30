import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ACHIEVEMENTS,
  MODE_LABEL,
  catalog,
  careerCatalog,
  type AchievementProgress,
} from "@/lib/game/achievements";
import { isPlayPhase } from "@/lib/game/engine";
import type { AchievementMode } from "@/lib/game/types";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";
import { Lights, Panel, SectionLabel } from "./widgets";

const FILTERS: { id: "all" | AchievementMode; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "driver", label: "Piloto" },
  { id: "manager", label: "Mánager" },
  { id: "spectator", label: "Espectador" },
];

export function AchievementToasts() {
  const ids = useGame((s) => s.freshAchievements ?? []);
  const phase = useGame((s) => s.phase);
  const ack = useGame((s) => s.ackAchievements);
  const [open, setOpen] = useState(false);
  const shown = useMemo(
    () =>
      ids
        .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d)),
    [ids],
  );

  useEffect(() => {
    if (phase === "sim" || !shown.length) {
      if (!shown.length) setOpen(false);
      return;
    }
    setOpen(true);
    const t = window.setTimeout(() => {
      setOpen(false);
      ack();
    }, 4200);
    return () => window.clearTimeout(t);
  }, [ack, shown, phase]);

  if (phase === "sim" || !open || !shown.length) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div
        className="achievement-toast pointer-events-auto w-full max-w-md rounded-xl bg-bg-elevated p-3 shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-ok)_50%,transparent),0_12px_40px_rgba(0,0,0,0.45)]"
        role="status"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-ok">
              {shown.length === 1 ? "Logro" : `${shown.length} logros`}
            </p>
            <ul className="mt-1 flex flex-col gap-1">
              {shown.slice(0, 3).map((a) => (
                <li key={a.id}>
                  <p className="font-medium text-fg">{a.title}</p>
                  <p className="text-xs text-muted">
                    {MODE_LABEL[a.mode]} · {a.hint}
                  </p>
                </li>
              ))}
              {shown.length > 3 ? (
                <li className="text-xs text-muted">+{shown.length - 3} más</li>
              ) : null}
            </ul>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            className="grid size-11 shrink-0 place-items-center rounded-md text-muted hover:text-fg"
            onClick={() => {
              setOpen(false);
              ack();
            }}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AchievementsScreen() {
  const world = useGame();
  const [filter, setFilter] = useState<"all" | AchievementMode>("all");
  const inCareer = world.teams.length > 0;

  const items = useMemo<AchievementProgress[]>(() => {
    return inCareer ? careerCatalog(world, filter) : catalog(filter);
  }, [filter, inCareer, world]);

  const unlocked = items.filter((i) => i.unlocked).length;
  const total =
    filter === "all" ? ACHIEVEMENTS.length : ACHIEVEMENTS.filter((a) => a.mode === filter).length;

  const grouped = useMemo(() => {
    const modes: AchievementMode[] = ["driver", "manager", "spectator"];
    return modes
      .filter((m) => filter === "all" || filter === m)
      .map((mode) => ({
        mode,
        rows: items.filter((i) => i.def.mode === mode),
      }));
  }, [filter, items]);

  const back = () => {
    const ret = world.overlayReturn;
    if (ret === "retired" || (world.retired && (!ret || ret === "title" || ret === "boot"))) {
      world.setPhase("retired");
      return;
    }
    if (ret && ret !== "settings" && ret !== "achievements" && ret !== "boot") {
      world.setPhase(ret);
      return;
    }
    world.setPhase("title");
  };

  const fromTitle = !world.overlayReturn || world.overlayReturn === "title" || world.overlayReturn === "boot";

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-6 pb-16">
      <button type="button" onClick={back} className="min-h-11 text-sm text-muted hover:text-fg">
        Atrás
      </button>
      <header className="mt-2 mb-5">
        <Lights className="mb-3" />
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Logros</h1>
        <p className="mt-2 max-w-xl text-muted">
          Cada modo tiene los suyos. Solo se desbloquean jugando ese modo. Los difíciles y muy difíciles llevan marca.
        </p>
        <p className="mt-2 font-mono text-sm tabular-nums text-fg">
          {unlocked} / {total}
        </p>
      </header>

      <div className="mb-5 flex gap-1 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={cn(
              "min-h-11 shrink-0 rounded-md px-3 text-sm",
              filter === f.id ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-6">
        {grouped.map((g) => (
          <section key={g.mode}>
            <SectionLabel>
              {MODE_LABEL[g.mode]} · {g.rows.filter((r) => r.unlocked).length}/{g.rows.length}
            </SectionLabel>
            <ul className="flex flex-col gap-2">
              {g.rows.map((row) => (
                <AchievementRow key={row.def.id} row={row} showProgress={inCareer} />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-8 flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" className="w-full" onClick={back}>
          {fromTitle ? "Portada" : "Volver"}
        </Button>
      </div>
    </main>
  );
}

function AchievementRow({ row, showProgress }: { row: AchievementProgress; showProgress: boolean }) {
  const { def, unlocked, value } = row;
  const pct = Math.max(0, Math.min(100, Math.round((Math.min(value, def.target) / def.target) * 100)));
  return (
    <li>
      <Panel
        className={cn("p-3", unlocked ? "bg-bg-elevated" : "opacity-80")}
        style={
          unlocked
            ? { boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-ok) 40%, transparent)" }
            : undefined
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-fg">
              {def.title}
              {def.veryHard ? (
                <span className="ml-2 font-display text-[10px] uppercase tracking-[0.16em] text-accent">
                  Muy difícil
                </span>
              ) : def.hard ? (
                <span className="ml-2 font-display text-[10px] uppercase tracking-[0.16em] text-accent">
                  Difícil
                </span>
              ) : null}
            </p>
            <p className="mt-1 text-sm text-muted">{def.hint}</p>
          </div>
          <span
            className={cn(
              "shrink-0 font-display text-[11px] font-semibold uppercase tracking-[0.14em]",
              unlocked ? "text-ok" : "text-muted",
            )}
          >
            {unlocked ? "Logrado" : "Pendiente"}
          </span>
        </div>
        {showProgress ? (
          <div className="mt-3">
            <div className="mb-1 flex justify-between font-mono text-[11px] tabular-nums text-muted">
              <span>
                {Math.min(value, def.target)} / {def.target}
              </span>
              {row.unlockedYear ? <span>{row.unlockedYear}</span> : null}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-bg-subtle">
              <div
                className={cn("h-full rounded-full", unlocked ? "bg-ok" : "bg-fg/50")}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ) : unlocked && row.unlockedYear ? (
          <p className="mt-2 font-mono text-[11px] text-muted">{row.unlockedYear}</p>
        ) : null}
      </Panel>
    </li>
  );
}
