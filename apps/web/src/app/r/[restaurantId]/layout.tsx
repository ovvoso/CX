"use client";

import { Alert, Badge, cn, Logo } from "@cx/ui";
import { BarChart3, Home, MonitorSmartphone, Settings, Users, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SignOutButton } from "../../../components/sign-out-button.tsx";
import { errorMessage } from "../../../lib/api.ts";
import { useCurrentRestaurant } from "../../../lib/restaurant.ts";

const NAV = [
  { href: "", label: "Accueil", icon: Home, ready: true },
  { href: "/rapports", label: "Rapports", icon: BarChart3, ready: true },
  { href: "/menu", label: "Menu", icon: UtensilsCrossed, ready: true },
  { href: "/personnel", label: "Personnel", icon: Users, ready: true },
  { href: "/caisses", label: "Caisses", icon: MonitorSmartphone, ready: true },
  { href: "/reglages", label: "Réglages", icon: Settings, ready: true },
] as const;

/** Cadre du back-office : navigation à gauche, contenu à droite. */
export default function RestaurantLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { restaurantId, restaurant, isPending, error } = useCurrentRestaurant();
  const base = `/r/${restaurantId}`;

  return (
    <div className="flex min-h-dvh">
      <aside className="flex w-64 shrink-0 flex-col gap-6 border-r border-border bg-surface p-4">
        <Link href="/restaurants" className="flex items-center gap-3 px-2">
          <Logo size={32} />
          <span className="truncate font-display text-lg font-semibold">
            {restaurant?.name ?? "CX"}
          </span>
        </Link>
        <nav aria-label="Navigation principale" className="flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon, ready }) => {
            const target = `${base}${href}`;
            const active = href === "" ? pathname === base : pathname.startsWith(target);
            if (!ready) {
              return (
                <span key={label} className="flex h-12 items-center gap-3 px-3 text-ink-muted/70">
                  <Icon size={20} aria-hidden="true" />
                  {label}
                  <Badge className="ml-auto">bientôt</Badge>
                </span>
              );
            }
            return (
              <Link
                key={label}
                href={target}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-12 items-center gap-3 rounded-[var(--radius-button)] px-3 font-medium",
                  active ? "bg-brand-soft text-brand" : "text-ink hover:bg-background",
                )}
              >
                <Icon size={20} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto">
          <SignOutButton />
        </div>
      </aside>
      <main className="flex-1 px-8 py-8">
        {error !== null ? <Alert>{errorMessage(error)}</Alert> : null}
        {!isPending && error === null && restaurant === undefined ? (
          <Alert>Vous n'avez pas accès à ce restaurant.</Alert>
        ) : null}
        {restaurant !== undefined ? children : null}
      </main>
    </div>
  );
}
