/**
 * Vérifie que la documentation suit le code (règle « documentation vivante », AGENTS.md § 4).
 *
 * Si une PR modifie une zone suivie sans toucher au document correspondant, le contrôle échoue,
 * sauf si la description de la PR coche « Aucun impact sur la documentation ».
 *
 * Usage : node scripts/check-docs-impact.ts <fichier-liste-des-changements> <fichier-description-pr>
 */
import { readFileSync } from "node:fs";

interface Rule {
  readonly zone: RegExp;
  readonly docs: readonly string[];
  readonly label: string;
}

const RULES: readonly Rule[] = [
  {
    zone: /^packages\/(db|db-local)\//,
    docs: ["docs/04-base-de-donnees.md"],
    label: "base de données",
  },
  {
    zone: /^packages\/sync\/|^apps\/api\/src\/modules\/sync\//,
    docs: ["docs/07-synchronisation-hors-ligne.md"],
    label: "synchronisation",
  },
  { zone: /^packages\/printing\//, docs: ["docs/08-impression-materiel.md"], label: "impression" },
  { zone: /^packages\/ui\//, docs: ["docs/10-design-system.md"], label: "design system" },
  {
    zone: /^apps\/api\/src\/modules\/payments\//,
    docs: ["docs/09-paiements.md"],
    label: "paiements",
  },
  {
    zone: /^apps\/api\/src\/(auth|modules\/(staff|devices))\//,
    docs: ["docs/06-securite.md"],
    label: "sécurité",
  },
  {
    zone: /^\.dependency-cruiser\.cjs$/,
    docs: ["docs/01-architecture.md", "docs/adr/"],
    label: "architecture",
  },
  {
    zone: /^pnpm-workspace\.yaml$|^turbo\.json$|^\.github\/workflows\//,
    docs: ["docs/02-stack-technique.md", "docs/11-tests-qualite.md", "docs/adr/"],
    label: "outillage et CI",
  },
];

const NO_IMPACT = /-\s*\[x\]\s*Aucun impact sur la documentation/i;

const [changesPath, bodyPath] = process.argv.slice(2);
if (changesPath === undefined || bodyPath === undefined) {
  console.error("Usage : node scripts/check-docs-impact.ts <changements> <description>");
  process.exit(2);
}

const changed = readFileSync(changesPath, "utf8")
  .split("\n")
  .filter((line) => line.length > 0);
const body = readFileSync(bodyPath, "utf8");

const missing = RULES.filter(
  (rule) =>
    changed.some((file) => rule.zone.test(file)) &&
    !changed.some((file) => rule.docs.some((doc) => file.startsWith(doc))),
);

if (missing.length === 0) {
  console.log("Documentation à jour pour les zones modifiées.");
} else if (NO_IMPACT.test(body)) {
  console.log(
    `Zones modifiées sans changement de doc (${missing.map((r) => r.label).join(", ")}), justifié dans la PR.`,
  );
} else {
  for (const rule of missing) {
    console.error(
      `Zone « ${rule.label} » modifiée sans mise à jour de : ${rule.docs.join(" ou ")}`,
    );
  }
  console.error(
    "Mettez la documentation à jour, ou cochez « Aucun impact sur la documentation » en expliquant pourquoi.",
  );
  process.exit(1);
}
