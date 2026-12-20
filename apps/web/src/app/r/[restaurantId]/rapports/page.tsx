"use client";

import type { DailyReport, PaymentMethod, ReportCashSession } from "@cx/contracts";
import { Alert, Badge, Button, Card, cn, Input } from "@cx/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../../../lib/api.ts";
import { formatLongDate, formatTime, shiftDate } from "../../../../lib/dates.ts";
import { formatGnf } from "../../../../lib/money.ts";
import { useDailyReport } from "../../../../lib/queries.ts";
import { useCurrentRestaurant } from "../../../../lib/restaurant.ts";

const METHODS: Record<PaymentMethod, string> = {
  cash: "Espèces",
  orange_money: "Orange Money",
  mtn_momo: "MTN MoMo",
};

/**
 * Rapport du jour (docs/00, « Rapports simples ») : ventes, moyens de paiement, produits et
 * sessions de caisse avec leurs écarts. Les chiffres arrivent dès que les caisses ont synchronisé.
 */
export default function ReportsPage() {
  const { restaurantId } = useCurrentRestaurant();
  const [date, setDate] = useState<string | null>(null);
  const report = useDailyReport(restaurantId, date);
  const shown = report.data?.date ?? date;
  // Sans date demandée, l'API répond avec la journée en cours du restaurant : c'est « aujourd'hui ».
  const [today, setToday] = useState<string | null>(null);
  if (today === null && date === null && report.data !== undefined) {
    setToday(report.data.date);
  }

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Rapport du jour</h1>
          <p className="mt-1 text-ink-muted first-letter:uppercase">
            {shown === null ? "Chargement…" : formatLongDate(shown)}
          </p>
        </div>
        {shown !== null ? (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              aria-label="Jour précédent"
              onClick={() => setDate(shiftDate(shown, -1))}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </Button>
            <Input
              type="date"
              aria-label="Choisir le jour"
              className="w-44"
              value={shown}
              max={today ?? undefined}
              onChange={(event) => {
                if (event.target.value !== "") {
                  setDate(event.target.value);
                }
              }}
            />
            <Button
              variant="secondary"
              aria-label="Jour suivant"
              disabled={today !== null && shown >= today}
              onClick={() => setDate(shiftDate(shown, 1))}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </Button>
            {today !== null && shown !== today ? (
              <Button variant="ghost" onClick={() => setDate(today)}>
                Aujourd'hui
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {report.error !== null ? <Alert>{errorMessage(report.error)}</Alert> : null}
      {report.data !== undefined ? <Report report={report.data} /> : null}
    </div>
  );
}

function Report({ report }: { report: DailyReport }) {
  const cashed = Object.values(report.byPaymentMethod).reduce((sum, amount) => sum + amount, 0);
  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-4">
        <Stat label="Chiffre d'affaires" value={formatGnf(report.revenue)} strong />
        <Stat label="Ventes payées" value={String(report.orders)} />
        <Stat label="Panier moyen" value={formatGnf(report.averageTicket)} />
        <Stat
          label="Remises"
          value={formatGnf(report.discounts)}
          note={
            report.cancelledOrders > 0
              ? `${report.cancelledOrders} vente${report.cancelledOrders > 1 ? "s" : ""} annulée${report.cancelledOrders > 1 ? "s" : ""}`
              : undefined
          }
        />
      </dl>
      {report.openOrders > 0 ? (
        <Alert tone="info">
          {report.openOrders === 1
            ? "Une vente de ce jour n'est pas encore payée (ou pas encore reçue)."
            : `${report.openOrders} ventes de ce jour ne sont pas encore payées.`}{" "}
          Elles ne comptent pas encore dans le chiffre d'affaires.
        </Alert>
      ) : null}
      {report.orders === 0 && report.cashSessions.length === 0 ? (
        <Alert tone="info">
          Aucune vente reçue pour ce jour. Si une caisse a vendu hors ligne, ses ventes arrivent dès
          qu'elle retrouve internet.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Card className="p-0">
          <h2 className="border-b border-border px-6 py-4 text-lg">Moyens de paiement</h2>
          <table className="w-full tabular-nums">
            <tbody>
              {(Object.keys(METHODS) as PaymentMethod[]).map((method) => (
                <tr key={method} className="border-b border-border last:border-0">
                  <th scope="row" className="px-6 py-3 text-left font-normal">
                    {METHODS[method]}
                  </th>
                  <td className="px-6 py-3 text-right">
                    {formatGnf(report.byPaymentMethod[method])}
                  </td>
                </tr>
              ))}
              <tr className="bg-background font-semibold">
                <th scope="row" className="px-6 py-3 text-left">
                  Total encaissé
                </th>
                <td className="px-6 py-3 text-right">{formatGnf(cashed)}</td>
              </tr>
            </tbody>
          </table>
        </Card>

        <Card className="p-0">
          <h2 className="border-b border-border px-6 py-4 text-lg">Produits vendus</h2>
          {report.byProduct.length === 0 ? (
            <p className="px-6 py-4 text-ink-muted">Aucun produit vendu.</p>
          ) : (
            <table className="w-full tabular-nums">
              <thead className="text-sm text-ink-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-6 py-2 text-left font-medium">
                    Produit
                  </th>
                  <th scope="col" className="px-6 py-2 text-right font-medium">
                    Quantité
                  </th>
                  <th scope="col" className="px-6 py-2 text-right font-medium">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.byProduct.map((product) => (
                  <tr key={product.productId} className="border-b border-border last:border-0">
                    <th scope="row" className="px-6 py-3 text-left font-normal">
                      {product.productName}
                    </th>
                    <td className="px-6 py-3 text-right">{product.quantity}</td>
                    <td className="px-6 py-3 text-right">{formatGnf(product.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {report.discounts > 0 ? (
            <p className="border-t border-border px-6 py-3 text-sm text-ink-muted">
              Montants avant remise : la remise porte sur la vente entière.
            </p>
          ) : null}
        </Card>
      </div>

      <Card className="p-0">
        <h2 className="border-b border-border px-6 py-4 text-lg">Sessions de caisse</h2>
        {report.cashSessions.length === 0 ? (
          <p className="px-6 py-4 text-ink-muted">Aucune caisse ouverte ce jour-là.</p>
        ) : (
          <ul>
            {report.cashSessions.map((session) => (
              <SessionRow key={session.id} session={session} timezone={report.timezone} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Stat({
  label,
  value,
  note,
  strong = false,
}: {
  label: string;
  value: string;
  note?: string | undefined;
  strong?: boolean;
}) {
  return (
    <Card className="flex flex-col gap-1">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd
        className={cn(
          "font-display text-2xl font-semibold tabular-nums",
          strong ? "text-brand" : undefined,
        )}
      >
        {value}
      </dd>
      {note !== undefined ? <dd className="text-sm text-ink-muted">{note}</dd> : null}
    </Card>
  );
}

function SessionRow({ session, timezone }: { session: ReportCashSession; timezone: string }) {
  const closed = session.closedAt !== null;
  const variance = session.variance ?? 0;
  return (
    <li className="flex flex-col gap-3 border-b border-border px-6 py-4 last:border-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">{session.deviceName}</span>
        <span className="text-ink-muted">
          Ouverte à {formatTime(session.openedAt, timezone)} par {session.openedBy}
          {session.closedAt !== null
            ? ` · clôturée à ${formatTime(session.closedAt, timezone)} par ${session.closedBy ?? "?"}`
            : ""}
        </span>
        <span className="ml-auto">
          {!closed ? (
            <Badge tone="info">Ouverte</Badge>
          ) : variance === 0 ? (
            <Badge tone="success">Caisse juste</Badge>
          ) : (
            <Badge tone="danger">
              {variance < 0 ? `Manque ${formatGnf(-variance)}` : `Excédent ${formatGnf(variance)}`}
            </Badge>
          )}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm tabular-nums sm:grid-cols-4">
        <div>
          <dt className="text-ink-muted">Fond de caisse</dt>
          <dd>{formatGnf(session.openingFloat)}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Espèces attendues</dt>
          <dd>
            {session.expectedCash === null ? "À la clôture" : formatGnf(session.expectedCash)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Espèces comptées</dt>
          <dd>{session.countedCash === null ? "À la clôture" : formatGnf(session.countedCash)}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Écart</dt>
          <dd className={cn(variance !== 0 && "font-semibold text-danger")}>
            {session.variance === null ? "—" : formatGnf(session.variance)}
          </dd>
        </div>
      </dl>
      {session.varianceReason !== null ? (
        <p className="text-sm text-ink-muted">Motif de l'écart : {session.varianceReason}</p>
      ) : null}
    </li>
  );
}
