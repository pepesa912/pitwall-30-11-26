import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useGame } from "@/lib/game/store";
import { cn } from "@/lib/utils";
import { Lights } from "./widgets";

export function Decision() {
  const pending = useGame((s) => s.pendingDecision);
  const result = useGame((s) => s.lastDecisionResult);
  const decide = useGame((s) => s.decide);
  const ack = useGame((s) => s.ackDecision);
  const continueCareer = useGame((s) => s.continueCareer);

  useEffect(() => {
    if (!pending && !result) continueCareer();
  }, [pending, result, continueCareer]);

  if (result) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
        <Lights />
        <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
          Resultado
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">{result.title}</h1>
        <p
          className={cn(
            "mt-4 text-pretty text-lg",
            result.tone === "good" && "text-ok",
            result.tone === "bad" && "text-accent",
          )}
        >
          {result.text}
        </p>
        <Button className="mt-10 w-full" size="lg" variant="solid" onClick={() => ack()}>
          Continuar
        </Button>
      </main>
    );
  }

  if (!pending) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5">
        <p className="text-muted">Recuperando la decisión…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
      <Lights />
      <p className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.22em] text-muted">
        Paddock
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">{pending.title}</h1>
      <p className="mt-3 text-pretty text-muted">{pending.body}</p>
      <div className="mt-8 flex flex-col gap-3">
        {pending.options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => decide(opt.id)}
            className="rounded-xl p-4 text-left shadow-[0_0_0_1px_rgba(242,241,238,0.1)] transition-colors duration-150 hover:bg-bg-elevated"
          >
            <p className="font-medium text-fg">{opt.label}</p>
            <p className="mt-1 text-sm text-muted">{opt.detail}</p>
            <p className="mt-2 font-display text-[11px] uppercase tracking-[0.16em] text-subtle">
              {opt.hint}
            </p>
          </button>
        ))}
      </div>
    </main>
  );
}
