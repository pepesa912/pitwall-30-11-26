import type { CSSProperties, ReactNode } from "react";
import { age, dressNames, initials, numberLabel, overall, teamLookAt, teamName } from "@/lib/game/format";
import { usePrefs } from "@/lib/game/prefs";
import { useGame } from "@/lib/game/store";
import type { Driver, SeasonLog, Team } from "@/lib/game/types";
import { cn } from "@/lib/utils";

export function Lights({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-1.5", className)} aria-hidden>
      <span className="size-2 rounded-full bg-accent" />
      <span className="size-2 rounded-full bg-accent" />
      <span className="size-2 rounded-full bg-accent/35" />
    </div>
  );
}

export function Panel({
  className,
  children,
  style,
}: {
  className?: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div
      style={style}
      className={cn(
        "rounded-xl bg-bg-elevated p-4 shadow-[0_0_0_1px_rgba(242,241,238,0.08)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function RatingBar({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-fg">{Math.round(v)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-bg-subtle">
        <div
          className="h-full rounded-full bg-fg/75 transition-[width] duration-300 ease-out"
          style={{ width: `${v}%` }}
        />
      </div>
    </div>
  );
}

export function TeamMark({ team, className }: { team: { color: string }; className?: string }) {
  return (
    <span
      className={cn("inline-block size-2.5 rounded-full", className)}
      style={{ background: team.color }}
      aria-hidden
    />
  );
}

export function TeamName({
  team,
  look,
  className,
}: {
  team?: Team | null;
  look?: { name: string };
  className?: string;
}) {
  const world = useGame();
  const prefs = usePrefs();
  const text = look?.name ?? (team ? teamName(team, world.sponsors, prefs.showSponsors !== false) : "");
  return <span className={className}>{text}</span>;
}

export function useSponsorLens() {
  const sponsors = useGame((s) => s.sponsors);
  const show = usePrefs().showSponsors !== false;
  return {
    show,
    sponsors,
    nameOf(team?: Team | null) {
      return team ? teamName(team, sponsors, show) : "";
    },
    lookOf(log: SeasonLog | null | undefined, teamId: string | undefined, teams: Team[]) {
      if (!teamId) return undefined;
      return teamLookAt(log, teamId, teams, sponsors, show);
    },
    dress(text: string, teams: Team[]) {
      return dressNames(text, teams, sponsors, show);
    },
  };
}

export function YearMark({
  log,
  teamId,
  teams,
  className,
  nameClassName,
}: {
  log?: SeasonLog | null;
  teamId?: string;
  teams: Team[];
  className?: string;
  nameClassName?: string;
}) {
  const lens = useSponsorLens();
  const team = teamId ? teams.find((t) => t.id === teamId) : undefined;
  const look = lens.lookOf(log, teamId, teams);
  const name = look?.name ?? (team ? lens.nameOf(team) : "—");
  const color = look?.color ?? team?.color ?? "#8b9098";
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className={cn("truncate", nameClassName)}>{name}</span>
    </span>
  );
}

export function Avatar({
  driver,
  color,
  className,
}: {
  driver: Driver;
  color: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold tracking-wide",
        className,
      )}
      style={{
        background: "color-mix(in oklab, var(--c) 22%, transparent)",
        color: "var(--c)",
        boxShadow: "0 0 0 1px color-mix(in oklab, var(--c) 45%, transparent)",
        ["--c" as string]: color,
      }}
    >
      {initials(driver.name)}
    </div>
  );
}

export function DriverRow({
  driver,
  team,
  year,
  trailing,
  onClick,
}: {
  driver: Driver;
  team?: Team;
  year: number;
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors duration-150",
        onClick && "hover:bg-bg-subtle min-h-11",
      )}
    >
      <Avatar driver={driver} color={team?.color ?? "#8b9098"} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="truncate font-medium text-fg">{driver.name}</p>
          {numberLabel(driver) ? (
            <span className="font-mono text-xs text-muted tabular-nums">{numberLabel(driver)}</span>
          ) : null}
        </div>
        <p className="text-xs text-muted">
          {driver.nationality} · {age(driver, year)} años · {overall(driver)} OVR
          {driver.contractYears > 0 ? ` · ${driver.contractYears}a` : ""}
          {driver.retiringYear === year ? " · última" : ""}
        </p>
      </div>
      {trailing}
    </Comp>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-2 font-display text-xs font-semibold uppercase tracking-[0.18em] text-muted">
      {children}
    </p>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-bg/70"
        aria-label="Cerrar"
        onClick={onClose}
      />
      <div
        className={cn(
          "relative max-h-[88dvh] w-full overflow-y-auto rounded-xl bg-bg-elevated p-5 shadow-[0_0_0_1px_rgba(242,241,238,0.12)]",
          wide ? "max-w-lg" : "max-w-md",
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-md text-muted hover:text-fg"
            aria-label="Cerrar"
          >
            <span className="text-lg leading-none">×</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div>
      <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
        {label}
      </p>
      <p className="font-display text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 py-3">
      <button
        type="button"
        disabled={page <= 0}
        onClick={() => onPage(page - 1)}
        className="min-h-11 rounded-md bg-bg-subtle px-3 text-sm disabled:opacity-30"
      >
        Anterior
      </button>
      <span className="font-mono text-xs tabular-nums text-muted">
        {page + 1} / {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages - 1}
        onClick={() => onPage(page + 1)}
        className="min-h-11 rounded-md bg-bg-subtle px-3 text-sm disabled:opacity-30"
      >
        Siguiente
      </button>
    </div>
  );
}

export function SortTh({
  label,
  active,
  dir,
  onClick,
  align = "left",
}: {
  label: string;
  active: boolean;
  dir?: "asc" | "desc";
  onClick: () => void;
  align?: "left" | "right" | "center";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-10 w-full px-1 py-2 font-medium text-muted hover:text-fg",
        align === "right" && "text-right",
        align === "center" && "text-center",
        align === "left" && "text-left",
        active && "text-fg",
      )}
    >
      {label}
      {active ? <span className="ml-1 font-mono text-[10px]">{dir === "asc" ? "▲" : "▼"}</span> : null}
    </button>
  );
}

