"use client";

import { Alert, Card, Logo } from "@cx/ui";
import { ChevronRight, Store } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SignOutButton } from "../../components/sign-out-button.tsx";
import { errorMessage } from "../../lib/api.ts";
import { useMyRestaurants } from "../../lib/queries.ts";

const ROLE: Record<string, string> = { owner: "Propriétaire", manager: "Manager" };

/** Choix du restaurant. Avec un seul restaurant (cas du MVP), on y entre directement. */
export default function RestaurantsPage() {
  const router = useRouter();
  const { data, error, isPending } = useMyRestaurants();

  useEffect(() => {
    if (data?.length === 1 && data[0] !== undefined) {
      router.replace(`/r/${data[0].id}`);
    }
  }, [data, router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 px-4 py-12">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <h1 className="text-2xl">Vos restaurants</h1>
        </div>
        <SignOutButton />
      </header>
      {isPending ? <p className="text-ink-muted">Chargement…</p> : null}
      {error !== null ? <Alert>{errorMessage(error)}</Alert> : null}
      {data?.length === 0 ? (
        <Card>
          <p>Votre compte n'est rattaché à aucun restaurant pour l'instant.</p>
          <p className="mt-2 text-sm text-ink-muted">
            Communiquez l'e-mail de ce compte à l'équipe CX : elle crée votre restaurant et vous en
            donne l'accès.
          </p>
        </Card>
      ) : null}
      <ul className="flex flex-col gap-3">
        {data?.map((restaurant) => (
          <li key={restaurant.id}>
            <Link
              href={`/r/${restaurant.id}`}
              className="flex items-center gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 hover:border-brand"
            >
              <Store aria-hidden="true" className="text-brand" />
              <span className="flex-1">
                <span className="block font-semibold">{restaurant.name}</span>
                <span className="text-sm text-ink-muted">{ROLE[restaurant.role]}</span>
              </span>
              <ChevronRight aria-hidden="true" className="text-ink-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
