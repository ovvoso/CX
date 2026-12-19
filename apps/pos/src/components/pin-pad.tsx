import { cn } from "@cx/ui";
import { Delete } from "lucide-react";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const keyClass =
  "flex h-16 items-center justify-center rounded-[var(--radius-button)] border border-border bg-surface text-2xl font-semibold tabular-nums active:bg-border/60 disabled:opacity-40";

/** Pavé numérique de la caisse : touches de 64 px, utilisables au doigt (docs/10). */
export function PinPad({
  length,
  max,
  disabled,
  onDigit,
  onErase,
  onSubmit,
}: {
  length: number;
  max: number;
  disabled: boolean;
  onDigit: (digit: string) => void;
  onErase: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <output
        aria-label={`${length} chiffre${length > 1 ? "s" : ""} saisi${length > 1 ? "s" : ""}`}
        className="flex justify-center gap-3"
      >
        {Array.from({ length: max }, (_, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: positions fixes du code
            key={index}
            className={cn(
              "h-4 w-4 rounded-full border-2",
              index < length ? "border-brand bg-brand" : "border-border",
            )}
          />
        ))}
      </output>
      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            className={keyClass}
            disabled={disabled || length >= max}
            onClick={() => onDigit(key)}
          >
            {key}
          </button>
        ))}
        <button
          type="button"
          className={keyClass}
          disabled={disabled || length === 0}
          aria-label="Effacer"
          onClick={onErase}
        >
          <Delete aria-hidden="true" />
        </button>
        <button
          type="button"
          className={keyClass}
          disabled={disabled || length >= max}
          onClick={() => onDigit("0")}
        >
          0
        </button>
        <button
          type="button"
          className={cn(keyClass, "border-brand bg-brand text-lg text-white active:bg-brand-hover")}
          disabled={disabled || length < 4}
          onClick={onSubmit}
        >
          Valider
        </button>
      </div>
    </div>
  );
}
