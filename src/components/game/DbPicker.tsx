import { useEffect, useState } from "react";
import {
  listDatabaseChoices,
  subscribeDatabase,
  type DbChoice,
} from "@/lib/game/database";
import { useT } from "@/lib/game/i18n";
import { cn } from "@/lib/utils";
import { Panel, SectionLabel } from "./widgets";

export function DbPicker({
  value,
  onChange,
  compact,
}: {
  value: string;
  onChange: (id: string) => void;
  compact?: boolean;
}) {
  const t = useT();
  const [choices, setChoices] = useState<DbChoice[]>(() => listDatabaseChoices());

  useEffect(() => subscribeDatabase(() => setChoices(listDatabaseChoices())), []);

  const stock = choices.filter((c) => c.kind === "stock");
  const edited = choices.filter((c) => c.kind === "edited");

  return (
    <Panel>
      <SectionLabel>{t("db.pick")}</SectionLabel>
      {compact ? null : <p className="mb-3 text-sm text-muted">{t("db.pick.hint")}</p>}
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{t("db.stock")}</p>
      <div className="flex flex-col gap-2">
        {stock.map((c) => (
          <ChoiceCard key={c.id} choice={c} active={value === c.id} onPick={() => onChange(c.id)} />
        ))}
      </div>
      <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{t("db.custom")}</p>
      {edited.length ? (
        <div className="flex flex-col gap-2">
          {edited.map((c) => (
            <ChoiceCard key={c.id} choice={c} active={value === c.id} onPick={() => onChange(c.id)} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">{t("db.none")}</p>
      )}
    </Panel>
  );
}

function ChoiceCard({
  choice,
  active,
  onPick,
}: {
  choice: DbChoice;
  active: boolean;
  onPick: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onPick}
      className={cn(
        "min-h-14 rounded-md px-3 py-2 text-left transition-[box-shadow,background] duration-150",
        active ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
      )}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{choice.name}</span>
        <span className={cn("font-mono text-[11px] tabular-nums", active ? "text-bg/70" : "text-muted")}>
          {choice.version}
        </span>
      </span>
      <span className={cn("mt-0.5 block text-[11px] leading-snug", active ? "text-bg/70" : "text-muted")}>
        {t("db.year", { y: choice.startYear })}
        {choice.historical ? ` · ${t("db.historical")}` : ""}
        {choice.kind === "edited" ? ` · ${choice.blurb}` : ""}
      </span>
      {choice.kind === "stock" && !active ? (
        <span className="mt-1 block text-[11px] leading-snug text-muted">{choice.blurb}</span>
      ) : null}
    </button>
  );
}
