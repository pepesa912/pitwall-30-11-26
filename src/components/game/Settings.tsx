import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { isPlayPhase } from "@/lib/game/engine";
import { useT } from "@/lib/game/i18n";
import { readPrefs, writePrefs } from "@/lib/game/prefs";
import { parseImported } from "@/lib/game/save";
import { useGame } from "@/lib/game/store";
import type { Difficulty, GamePhase, SeasonPace } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { askConfirm } from "./Confirm";
import { Lights, Panel } from "./widgets";

export function SettingsScreen() {
  const t = useT();
  const world = useGame();
  const inCareer = world.teams.length > 0 && !world.retired && isPlayPhase(world.playPhase ?? "hub");
  const prefs = readPrefs();
  const [locale, setLocale] = useState(prefs.locale);
  const [difficulty, setDifficulty] = useState(prefs.difficulty);
  const [pace, setPace] = useState(inCareer ? (world.seasonPace ?? prefs.seasonPace) : prefs.seasonPace);
  const [skip, setSkip] = useState(prefs.skipSim);
  const [useLive, setUseLive] = useState(prefs.useLiveEditor);
  const [showSponsors, setShowSponsors] = useState(prefs.showSponsors !== false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function back() {
    const ret = world.overlayReturn;
    if (ret === "retired" || (world.retired && (!ret || ret === "title" || ret === "boot"))) {
      world.setPhase("retired");
      return;
    }
    if (ret && ret !== "settings" && ret !== "achievements" && ret !== "boot") {
      world.setPhase(ret as GamePhase);
      return;
    }
    world.setPhase("title");
  }

  return (
    <main className="page-wide py-6 sm:py-10">
      <button type="button" onClick={back} className="min-h-11 text-sm text-muted hover:text-fg">
        {t("back")}
      </button>
      <header className="mt-2 mb-6">
        <Lights className="mb-3" />
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{t("settings")}</h1>
        <p className="mt-2 max-w-xl text-muted">{t("settings.hint")}</p>
      </header>

      <Panel className="mb-4">
        <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Partida</p>
        <p className="mt-1 text-sm text-muted">{t("save.now.hint")}</p>
        <p className="mt-1 text-sm text-muted">{t("save.delete.current.hint")}</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            variant="solid"
            className="w-full"
            onClick={() => setMsg(world.saveNow() ? t("save.now.ok") : t("save.now.none"))}
          >
            {t("save.now")}
          </Button>
          <Button
            variant="danger"
            className="w-full"
            onClick={async () => {
              if (!world.teams.length && !world.slotId) {
                setMsg(t("save.delete.current.none"));
                return;
              }
              if (!(await askConfirm(t("save.delete.current.confirm"), { danger: true }))) return;
              world.deleteCurrentSave();
            }}
          >
            {t("save.delete.current")}
          </Button>
        </div>
        {world.savedAt ? (
          <p className="mt-2 text-xs text-muted">
            Último guardado manual: {new Date(world.savedAt).toLocaleString()}
          </p>
        ) : null}
        {msg ? <p className="mt-2 text-sm text-muted">{msg}</p> : null}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("lang")}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Choice
              active={locale === "es"}
              label={t("lang.es")}
              onClick={() => {
                setLocale("es");
                writePrefs({ locale: "es" });
                world.setCareerLocale("es");
              }}
            />
            <Choice
              active={locale === "en"}
              label={t("lang.en")}
              onClick={() => {
                setLocale("en");
                writePrefs({ locale: "en" });
                world.setCareerLocale("en");
              }}
            />
          </div>
        </Panel>

        <Panel>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("diff")}
          </p>
          <p className="mt-1 text-sm text-muted">{t("diff.apply")}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(["easy", "normal", "hard"] as Difficulty[]).map((d) => (
              <Choice
                key={d}
                active={difficulty === d}
                label={t(`diff.${d}`)}
                onClick={() => {
                  setDifficulty(d);
                  writePrefs({ difficulty: d });
                }}
              />
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{t(`diff.${difficulty}.hint`)}</p>
          {inCareer ? <p className="mt-2 text-xs text-warn">{t("diff.locked")}</p> : null}
        </Panel>

        <Panel>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("pace")}
          </p>
          <p className="mt-1 text-sm text-muted">{t("pace.apply")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["season", "race"] as SeasonPace[]).map((p) => (
              <Choice
                key={p}
                active={pace === p}
                label={t(`pace.${p}`)}
                onClick={() => {
                  setPace(p);
                  writePrefs({ seasonPace: p });
                  world.setCareerPace(p);
                }}
              />
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{t(`pace.${pace}.hint`)}</p>
        </Panel>

        <Panel>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("skip.sim")}
          </p>
          <p className="mt-1 text-sm text-muted">{t("skip.sim.hint")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Choice
              active={skip}
              label={t("skip.sim.on")}
              onClick={() => {
                setSkip(true);
                writePrefs({ skipSim: true });
              }}
            />
            <Choice
              active={!skip}
              label={t("skip.sim.off")}
              onClick={() => {
                setSkip(false);
                writePrefs({ skipSim: false });
              }}
            />
          </div>
        </Panel>

        <Panel>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("names.sponsors")}
          </p>
          <p className="mt-1 text-sm text-muted">{t("names.sponsors.hint")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Choice
              active={showSponsors}
              label={t("names.sponsors.on")}
              onClick={() => {
                setShowSponsors(true);
                writePrefs({ showSponsors: true });
              }}
            />
            <Choice
              active={!showSponsors}
              label={t("names.sponsors.off")}
              onClick={() => {
                setShowSponsors(false);
                writePrefs({ showSponsors: false });
              }}
            />
          </div>
        </Panel>

        <Panel>
          <p className="mt-1 mb-3 text-sm text-muted">{t("import.pick")}</p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              file.text().then((text) => {
                const parsed = parseImported(text);
                if (!parsed) {
                  setMsg(t("import.bad"));
                  return;
                }
                world.importWorld(parsed);
                setMsg(t("import.ok"));
              });
            }}
          />
          <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}>
            {t("import")}
          </Button>
          {msg ? <p className="mt-2 text-sm text-muted">{msg}</p> : null}
        </Panel>
      </div>

      <div className="mt-4">
        <Panel>
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t("editor.live")}
          </p>
          <p className="mb-3 mt-1 text-sm text-muted">{t("live.hint")}</p>
          <div className="grid grid-cols-2 gap-2">
            <Choice
              active={useLive}
              label={t("live.use")}
              onClick={() => {
                setUseLive(true);
                writePrefs({ useLiveEditor: true });
              }}
            />
            <Choice
              active={!useLive}
              label={t("live.skip")}
              onClick={() => {
                setUseLive(false);
                writePrefs({ useLiveEditor: false });
              }}
            />
          </div>
        </Panel>
      </div>
    </main>
  );
}

function Choice({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-12 rounded-md px-3 text-sm font-medium",
        active ? "bg-fg text-bg" : "bg-bg-subtle text-fg",
      )}
    >
      {label}
    </button>
  );
}
