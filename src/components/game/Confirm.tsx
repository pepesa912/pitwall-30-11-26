import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/game/i18n";
import { Modal } from "./widgets";

type ConfirmRequest = {
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
};

let pending: ConfirmRequest | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function askConfirm(
  message: string,
  opts?: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean },
): Promise<boolean> {
  return new Promise((resolve) => {
    if (pending) pending.resolve(false);
    pending = {
      message,
      title: opts?.title,
      confirmLabel: opts?.confirmLabel,
      cancelLabel: opts?.cancelLabel,
      danger: opts?.danger,
      resolve,
    };
    emit();
  });
}

export function ConfirmHost() {
  const t = useT();
  const [, setTick] = useState(0);

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  if (!pending) return null;
  const req = pending;

  function close(ok: boolean) {
    pending = null;
    req.resolve(ok);
    emit();
  }

  return (
    <Modal open title={req.title ?? t("confirm.title")} onClose={() => close(false)}>
      <p className="text-pretty text-sm text-muted">{req.message}</p>
      <div className="mt-5 flex flex-col gap-2">
        <Button
          variant={req.danger ? "danger" : "solid"}
          className="w-full"
          onClick={() => close(true)}
        >
          {req.confirmLabel ?? t("confirm.ok")}
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => close(false)}>
          {req.cancelLabel ?? t("confirm.cancel")}
        </Button>
      </div>
    </Modal>
  );
}
