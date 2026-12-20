import type { DeviceStaffMember } from "@cx/contracts";
import { formatGnf } from "@cx/domain";
import { Alert, Button, cn, Field, Input } from "@cx/ui";
import { ArrowLeft, Printer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { errorMessage } from "../lib/api.ts";
import type { ClosedSession } from "../lib/local/day.ts";
import { useCaisse } from "../lib/local/store.ts";
import { attemptsLeft, recordFailure, recordSuccess, remainingLock } from "../lib/lockout.ts";
import { PinCheckError, verifyPin } from "../lib/pin.ts";
import { printClosing } from "../lib/printing/queue.ts";
import { usePrinterSettings } from "../lib/printing/settings.ts";
import { useSession } from "../lib/session.ts";
import { Dialog } from "./dialog.tsx";
import { PinPad } from "./pin-pad.tsx";

const digitsOf = (value: string) => Number(value.replace(/\D/g, "") || "0");
const isManager = (member: DeviceStaffMember | null) =>
  member?.role === "manager" || member?.role === "owner";

/** Libellé d'un écart : « Juste », « Manque 5 000 GNF », « Excédent 2 000 GNF ». */
function varianceLabel(variance: number): string {
  if (variance === 0) {
    return "Juste";
  }
  return variance < 0 ? `Manque ${formatGnf(-variance)}` : `Excédent ${formatGnf(variance)}`;
}

/**
 * Clôture de caisse (docs/09) : on compte les espèces du tiroir, la caisse montre l'écart avec
 * ce qui est attendu. Un écart demande un motif et le PIN d'un manager. Le rapport de clôture
 * s'imprime ensuite ; la caisse revient à l'écran « Ouvrir la caisse ».
 */
export function CloseSessionDialog({ onClose }: { onClose: () => void }) {
  const staff = useSession((state) => state.staff);
  const caisse = useCaisse((store) => store.caisse);
  const day = useCaisse((store) => store.state?.day);
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("");
  const [approving, setApproving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState<ClosedSession | null>(null);

  if (closed !== null) {
    return <ClosingReport closed={closed} onDone={onClose} />;
  }
  const summary = day?.summary ?? null;
  if (day === undefined || summary === null || staff === null || caisse === null) {
    return null;
  }

  const openOrders = day.orders.filter((order) => order.status === "open").length;
  const countedCash = digitsOf(counted);
  const variance = countedCash - summary.expectedCash;
  const needsReason = counted !== "" && variance !== 0;

  function close(approvedBy: string | null) {
    if (caisse === null || staff === null) {
      return;
    }
    setBusy(true);
    setError(null);
    caisse
      .closeSession({
        id: uuidv7(),
        staffMemberId: staff.id,
        countedCash,
        varianceReason: variance === 0 ? null : reason,
        approvedBy,
      })
      .then((result) => {
        if (result !== null) {
          setClosed(result);
        }
      })
      .catch((failure: unknown) => {
        setApproving(false);
        setError(errorMessage(failure));
      })
      .finally(() => setBusy(false));
  }

  if (approving) {
    return (
      <Dialog title="Validation du manager" onClose={() => setApproving(false)}>
        <ManagerApproval
          variance={variance}
          onBack={() => setApproving(false)}
          onApproved={(manager) => close(manager.id)}
        />
      </Dialog>
    );
  }

  return (
    <Dialog title="Clôturer la caisse" onClose={onClose} wide>
      {openOrders > 0 ? (
        <Alert>
          {openOrders === 1
            ? "Une vente n'est pas encore encaissée."
            : `${openOrders} ventes ne sont pas encore encaissées.`}{" "}
          Encaissez-les ou annulez-les avant la clôture.
        </Alert>
      ) : null}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-[var(--radius-field)] bg-background p-4 tabular-nums">
        <dt>Fond de caisse</dt>
        <dd className="text-right">{formatGnf(summary.openingFloat)}</dd>
        <dt>Espèces encaissées</dt>
        <dd className="text-right">{formatGnf(summary.cashSales)}</dd>
        <dt className="font-semibold">Espèces attendues</dt>
        <dd className="text-right font-semibold">{formatGnf(summary.expectedCash)}</dd>
        <dt className="text-ink-muted">Orange Money</dt>
        <dd className="text-right text-ink-muted">
          {formatGnf(summary.totalsByMethod.orange_money)}
        </dd>
        <dt className="text-ink-muted">MTN MoMo</dt>
        <dd className="text-right text-ink-muted">{formatGnf(summary.totalsByMethod.mtn_momo)}</dd>
      </dl>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (counted === "") {
            setError("Saisissez les espèces comptées dans le tiroir.");
          } else if (variance !== 0 && reason.trim() === "") {
            setError("Expliquez l'écart avant de clôturer.");
          } else if (variance !== 0 && !isManager(staff)) {
            setError(null);
            setApproving(true);
          } else {
            close(variance === 0 ? null : staff.id);
          }
        }}
      >
        <Field id="counted-cash" label="Espèces comptées dans le tiroir (GNF)">
          <Input
            id="counted-cash"
            inputMode="numeric"
            autoComplete="off"
            className="h-14 text-2xl tabular-nums"
            value={counted === "" ? "" : formatGnf(countedCash, { withCurrency: false })}
            onChange={(event) => {
              setCounted(event.target.value);
              setError(null);
            }}
          />
        </Field>
        {counted !== "" ? (
          <p
            className={cn(
              "text-center font-display text-3xl font-semibold tabular-nums",
              variance === 0 ? "text-success" : "text-danger",
            )}
          >
            {varianceLabel(variance)}
          </p>
        ) : null}
        {needsReason ? (
          <Field id="variance-reason" label="Motif de l'écart">
            <Input
              id="variance-reason"
              autoComplete="off"
              maxLength={200}
              placeholder="Ex. : erreur de rendu sur une vente"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setError(null);
              }}
            />
          </Field>
        ) : null}
        {error !== null ? <Alert>{error}</Alert> : null}
        <Button type="submit" size="pos" disabled={busy || openOrders > 0}>
          {needsReason && !isManager(staff) ? "Faire valider par un manager" : "Clôturer la caisse"}
        </Button>
      </form>
    </Dialog>
  );
}

/** Un manager choisit son nom et saisit son PIN, vérifié sur la caisse comme à la connexion. */
function ManagerApproval({
  variance,
  onBack,
  onApproved,
}: {
  variance: number;
  onBack: () => void;
  onApproved: (manager: DeviceStaffMember) => void;
}) {
  const staffList = useCaisse((store) => store.state?.staff ?? null);
  const { lockout, setLockout } = useSession();
  const managers = (staffList ?? []).filter((member) => isManager(member));
  const [manager, setManager] = useState<DeviceStaffMember | null>(
    managers.length === 1 ? (managers[0] ?? null) : null,
  );
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const locked = remainingLock(lockout, Date.now()) > 0;

  const submit = useCallback(async () => {
    if (manager === null || pin.length < 4 || checking || remainingLock(lockout, Date.now()) > 0) {
      return;
    }
    setChecking(true);
    setProblem(null);
    try {
      const ok = await verifyPin(pin, manager.pinHash);
      setPin("");
      if (ok) {
        setLockout(recordSuccess());
        onApproved(manager);
      } else {
        const next = recordFailure(lockout, Date.now());
        setLockout(next);
        setProblem(`PIN incorrect. Encore ${attemptsLeft(next)} essai(s) avant le blocage.`);
      }
    } catch (error) {
      setPin("");
      setProblem(error instanceof PinCheckError ? error.message : String(error));
    } finally {
      setChecking(false);
    }
  }, [manager, pin, checking, lockout, setLockout, onApproved]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (manager === null || checking) {
        return;
      }
      if (/^\d$/.test(event.key)) {
        setPin((value) => (value.length < 6 ? value + event.key : value));
      } else if (event.key === "Backspace") {
        setPin((value) => value.slice(0, -1));
      } else if (event.key === "Enter") {
        void submit();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [manager, checking, submit]);

  return (
    <div className="flex flex-col gap-5">
      <p>
        Écart de caisse : <strong className="tabular-nums">{varianceLabel(variance)}</strong>. Un
        manager doit le valider avec son PIN.
      </p>
      {managers.length === 0 ? (
        <Alert>
          Aucun manager sur cette caisse. Le propriétaire en ajoute dans le back-office.
        </Alert>
      ) : manager === null ? (
        <ul className="grid grid-cols-2 gap-3">
          {managers.map((member) => (
            <li key={member.id}>
              <Button
                variant="secondary"
                size="pos"
                className="w-full"
                onClick={() => setManager(member)}
              >
                {member.fullName}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="text-center text-lg font-semibold">{manager.fullName}</p>
          {locked ? <Alert>Trop d'essais ratés. Réessayez dans quelques minutes.</Alert> : null}
          {problem !== null ? <Alert>{problem}</Alert> : null}
          <PinPad
            length={pin.length}
            max={6}
            disabled={checking || locked}
            onDigit={(digit) => setPin((value) => value + digit)}
            onErase={() => setPin((value) => value.slice(0, -1))}
            onSubmit={() => void submit()}
          />
        </>
      )}
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true" /> Revenir au comptage
      </Button>
    </div>
  );
}

/** Rapport affiché après la clôture, imprimé une fois ; « Réimprimer » sort un duplicata. */
export function ClosingReport({
  closed,
  onDone,
  duplicate = false,
}: {
  closed: ClosedSession;
  onDone: () => void;
  duplicate?: boolean;
}) {
  const printing = usePrinterSettings((state) => state.connection.kind !== "none");
  const [error, setError] = useState<string | null>(null);
  // Imprimé dès la clôture ; un second appel ne le remet pas en file.
  useEffect(() => {
    if (!duplicate) {
      void printClosing(closed);
    }
  }, [closed, duplicate]);
  const paid = closed.orders.filter((order) => order.status === "paid");
  const revenue = paid.reduce((sum, order) => sum + order.total, 0);

  return (
    <Dialog title="Caisse clôturée" onClose={onDone}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-[var(--radius-field)] bg-background p-4 tabular-nums">
        <dt>Ventes ({paid.length})</dt>
        <dd className="text-right font-semibold">{formatGnf(revenue)}</dd>
        <dt>Espèces</dt>
        <dd className="text-right">{formatGnf(closed.summary.totalsByMethod.cash)}</dd>
        <dt>Orange Money</dt>
        <dd className="text-right">{formatGnf(closed.summary.totalsByMethod.orange_money)}</dd>
        <dt>MTN MoMo</dt>
        <dd className="text-right">{formatGnf(closed.summary.totalsByMethod.mtn_momo)}</dd>
        <dt>Espèces attendues</dt>
        <dd className="text-right">{formatGnf(closed.summary.expectedCash)}</dd>
        <dt>Espèces comptées</dt>
        <dd className="text-right">{formatGnf(closed.countedCash)}</dd>
        <dt className="font-semibold">Écart</dt>
        <dd
          className={cn(
            "text-right font-semibold",
            closed.variance === 0 ? "text-success" : "text-danger",
          )}
        >
          {varianceLabel(closed.variance)}
        </dd>
      </dl>
      {closed.varianceReason !== null ? (
        <p className="text-ink-muted">Motif : {closed.varianceReason}</p>
      ) : null}
      {error !== null ? <Alert>{error}</Alert> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          size="pos"
          disabled={!printing}
          onClick={() => {
            setError(null);
            printClosing(closed, { duplicate: true }).catch((failure: unknown) =>
              setError(errorMessage(failure)),
            );
          }}
        >
          <Printer size={20} aria-hidden="true" /> Réimprimer
        </Button>
        <Button size="pos" onClick={onDone}>
          Terminer
        </Button>
      </div>
    </Dialog>
  );
}
