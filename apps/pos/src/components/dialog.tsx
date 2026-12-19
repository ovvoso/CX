import { Button } from "@cx/ui";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId } from "react";

/** Fenêtre par-dessus la caisse ; Échap ou la croix la ferment. */
export function Dialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-full w-full flex-col gap-5 overflow-y-auto rounded-[var(--radius-card)] bg-surface p-6 shadow-xl ${wide ? "max-w-2xl" : "max-w-lg"}`}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-2xl">
            {title}
          </h2>
          <Button variant="ghost" size="sm" aria-label="Fermer" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
