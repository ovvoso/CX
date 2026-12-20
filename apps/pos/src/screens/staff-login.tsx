import type { DeviceStaffMember, StaffRole } from "@cx/contracts";
import { Alert, Badge, Button, Card, Logo } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PinPad } from "../components/pin-pad.tsx";
import { SyncIndicator } from "../components/sync-indicator.tsx";
import { useCaisse } from "../lib/local/store.ts";
import { attemptsLeft, recordFailure, recordSuccess, remainingLock } from "../lib/lockout.ts";
import { PinCheckError, verifyPin } from "../lib/pin.ts";
import { useSession } from "../lib/session.ts";

const ROLES: Record<StaffRole, string> = {
  cashier: "Caissier",
  manager: "Manager",
  owner: "Propriétaire",
};

/** Choix de l'employé puis saisie de son PIN : changer d'utilisateur prend une seconde (docs/06). */
export function StaffLoginScreen() {
  const device = useSession((state) => state.device);
  const staff = useCaisse((store) => store.state?.staff);
  const failure = useCaisse((store) => store.failure);
  const [selected, setSelected] = useState<DeviceStaffMember | null>(null);

  return (
    <main className="mx-auto flex min-h-full max-w-4xl flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-3">
          <SyncIndicator />
          <span className="text-ink-muted">{device?.name}</span>
        </div>
      </header>
      {selected === null ? (
        <section className="flex flex-col gap-6">
          <h1 className="text-3xl">Qui êtes-vous ?</h1>
          {failure !== null ? <Alert>{failure}</Alert> : null}
          {staff === null ? (
            <Alert tone="info">
              La liste des employés n'est pas encore arrivée sur cette caisse. Elle arrive dès que
              la caisse a accès à internet.
            </Alert>
          ) : null}
          {staff?.length === 0 ? (
            <Alert tone="info">
              Aucun employé actif. Le propriétaire les ajoute dans le back-office, page Personnel.
            </Alert>
          ) : null}
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {staff?.map((member) => (
              <li key={member.id}>
                <button
                  type="button"
                  className="flex h-28 w-full flex-col items-start justify-center gap-2 rounded-[var(--radius-card)] border border-border bg-surface px-5 text-left active:bg-border/40"
                  onClick={() => setSelected(member)}
                >
                  <span className="text-lg font-semibold">{member.fullName}</span>
                  <Badge>{ROLES[member.role]}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <PinEntry member={selected} onBack={() => setSelected(null)} />
      )}
    </main>
  );
}

function PinEntry({ member, onBack }: { member: DeviceStaffMember; onBack: () => void }) {
  const navigate = useNavigate();
  const { lockout, setLockout, signIn } = useSession();
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const locked = remainingLock(lockout, now);
  const blocked = checking || locked > 0;

  // Décompte du blocage, rafraîchi chaque seconde.
  useEffect(() => {
    if (locked === 0) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [locked]);

  const submit = useCallback(async () => {
    if (pin.length < 4 || checking || remainingLock(lockout, Date.now()) > 0) {
      return;
    }
    setChecking(true);
    setProblem(null);
    let ok: boolean;
    try {
      ok = await verifyPin(pin, member.pinHash);
    } catch (error) {
      setChecking(false);
      setPin("");
      setProblem(error instanceof PinCheckError ? error.message : String(error));
      return;
    }
    setChecking(false);
    setPin("");
    if (ok) {
      setLockout(recordSuccess());
      signIn(member);
      await navigate({ to: "/vente" });
      return;
    }
    setWrong(true);
    setNow(Date.now());
    setLockout(recordFailure(lockout, Date.now()));
  }, [pin, checking, lockout, member, navigate, setLockout, signIn]);

  // Clavier physique (PC) : chiffres, retour arrière, Entrée.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onBack();
        return;
      }
      if (blocked) {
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
  }, [submit, onBack, blocked]);

  return (
    <Card className="mx-auto flex w-full max-w-sm flex-col gap-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" aria-label="Changer d'employé" onClick={onBack}>
          <ArrowLeft size={20} aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-2xl">{member.fullName}</h1>
          <p className="text-ink-muted">Saisissez votre PIN</p>
        </div>
      </div>
      {locked > 0 ? (
        <Alert>Trop d'essais ratés. Caisse bloquée encore {Math.ceil(locked / 1_000)} s.</Alert>
      ) : problem !== null ? (
        <Alert>{problem}. Prévenez le responsable.</Alert>
      ) : wrong ? (
        <Alert>
          PIN incorrect. Encore {attemptsLeft(lockout)} essai
          {attemptsLeft(lockout) > 1 ? "s" : ""} avant le blocage.
        </Alert>
      ) : null}
      <PinPad
        length={pin.length}
        max={6}
        disabled={blocked}
        onDigit={(digit) => {
          setWrong(false);
          setPin((value) => value + digit);
        }}
        onErase={() => setPin((value) => value.slice(0, -1))}
        onSubmit={() => void submit()}
      />
    </Card>
  );
}
