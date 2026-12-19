"use client";

import { Card } from "@cx/ui";
import { MonitorSmartphone, Users, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useCurrentRestaurant } from "../../../lib/restaurant.ts";

const STEPS = [
  {
    icon: UtensilsCrossed,
    title: "Créer le menu",
    text: "Catégories, produits, options et prix.",
    href: "/menu",
  },
  {
    icon: Users,
    title: "Ajouter le personnel",
    text: "Un PIN par employé pour la caisse.",
    href: "/personnel",
  },
  {
    icon: MonitorSmartphone,
    title: "Enregistrer la caisse",
    text: "Un code à saisir une fois sur le poste.",
    href: "/caisses",
  },
] as const;

/** Accueil : les trois étapes pour mettre le restaurant en service. */
export default function RestaurantHome() {
  const { restaurantId, restaurant } = useCurrentRestaurant();
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-3xl">Bonjour, {restaurant?.name}</h1>
      <p className="text-ink-muted">Trois étapes pour mettre votre restaurant en service.</p>
      <ol className="grid gap-4 sm:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text, href }, index) => (
          <li key={title}>
            <Card className="flex h-full flex-col gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-brand">
                <Icon size={20} aria-hidden="true" /> Étape {index + 1}
              </span>
              <h2 className="text-lg">{title}</h2>
              <p className="text-sm text-ink-muted">{text}</p>
              {href !== null ? (
                <Link
                  href={`/r/${restaurantId}${href}`}
                  className="mt-auto text-sm font-semibold text-brand hover:underline"
                >
                  Commencer
                </Link>
              ) : (
                <span className="mt-auto text-sm text-ink-muted">Bientôt disponible</span>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}
