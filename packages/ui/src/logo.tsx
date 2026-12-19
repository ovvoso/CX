/** Monogramme CX, version couleur (docs/10, « Logo »). Taille minimale 16 px. */
export function Logo({ size = 32, title = "CX" }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={title}>
      <rect width="120" height="120" rx="30" className="fill-brand" />
      <path
        d="M66 40.5 A26 26 0 1 0 66 79.5"
        fill="none"
        className="stroke-white"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M73 47 L97 73 M97 47 L73 73"
        className="stroke-white"
        strokeWidth="12"
        strokeLinecap="round"
      />
    </svg>
  );
}
