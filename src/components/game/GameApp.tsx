import { useEffect, type ReactNode } from "react";
import { AchievementToasts, AchievementsScreen } from "./Achievements";
import { Bid } from "./Bid";
import { CreateTeam } from "./CreateTeam";
import { Decision } from "./Decision";
import { DriverOffer } from "./DriverOffer";
import { DatabaseEditor } from "./Editor";
import { Factory } from "./Factory";
import { Hub } from "./Hub";
import { Job } from "./Job";
import { Market } from "./Market";
import { SponsorMarket } from "./SponsorMarket";
import { Renewal } from "./Renewal";
import { RetireTalk } from "./RetireTalk";
import { Retired } from "./Retired";
import { SeasonReview, SeasonSimGate } from "./Season";
import { Training } from "./Training";
import { DriverSelect, TeamSelect, TitleScreen } from "./TitleSelect";
import { SettingsScreen } from "./Settings";
import { SponsorDesk } from "./Sponsor";
import { ConfirmHost } from "./Confirm";
import { Lights } from "./widgets";
import { useGame } from "@/lib/game/store";

export function GameApp() {
  const hydrated = useGame((s) => s.hydrated);
  const phase = useGame((s) => s.phase);
  const hydrate = useGame((s) => s.hydrate);
  const flushSave = useGame((s) => s.flushSave);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushSave();
    };
    const onLeave = () => flushSave();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [flushSave]);

  if (!hydrated || phase === "boot") {
    return (
      <main className="flex min-h-dvh flex-col justify-center px-6">
        <Lights />
        <h1 className="mt-6 font-display text-5xl font-semibold tracking-tight">PITWALL</h1>
      </main>
    );
  }

  let screen: ReactNode;
  switch (phase) {
    case "title":
      screen = <TitleScreen />;
      break;
    case "select":
      screen = <TeamSelect />;
      break;
    case "select-driver":
      screen = <DriverSelect />;
      break;
    case "create-team":
      screen = <CreateTeam />;
      break;
    case "db-editor":
      screen = <DatabaseEditor live={false} />;
      break;
    case "live-editor":
      screen = <DatabaseEditor live />;
      break;
    case "achievements":
      screen = <AchievementsScreen />;
      break;
    case "settings":
      screen = <SettingsScreen />;
      break;
    case "hub":
      screen = <Hub />;
      break;
    case "market":
      screen = <Market />;
      break;
    case "sponsor-market":
      screen = <SponsorMarket />;
      break;
    case "factory":
      screen = <Factory />;
      break;
    case "training":
      screen = <Training />;
      break;
    case "decision":
      screen = <Decision />;
      break;
    case "renewal":
      screen = <Renewal />;
      break;
    case "retire-talk":
      screen = <RetireTalk />;
      break;
    case "bid":
      screen = <Bid />;
      break;
    case "job":
      screen = <Job />;
      break;
    case "driver-offer":
      screen = <DriverOffer />;
      break;
    case "sponsor":
      screen = <SponsorDesk />;
      break;
    case "sim":
      screen = <SeasonSimGate />;
      break;
    case "review":
      screen = <SeasonReview />;
      break;
    case "retired":
      screen = <Retired />;
      break;
    default:
      screen = <TitleScreen />;
  }

  return (
    <>
      <ConfirmHost />
      <AchievementToasts />
      {screen}
    </>
  );
}
