import type { ComponentType, SVGProps } from "react";

/**
 * Dosage-form icons, drawn the way the medicine directory the user
 * showed (2026-12-04 18:16) draws them: colourful, solid, the thing
 * itself — a red-and-blue capsule, a syrup bottle with amber liquid,
 * a syringe with an orange plunger, a green inhaler — not the thin
 * single-colour line icons they replaced. Each icon is a small fixed
 * -colour SVG on a 24×24 viewBox, so it reads at the 20px size the
 * POS rows and the directory suggestions use. The tile around the
 * icon (soft brand background) stays as it was; only the drawing
 * inside it changed.
 *
 * Every icon takes the same props as a Lucide icon (className for
 * size, aria-hidden, …), so the call sites did not change.
 */
type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

function svgProps(props: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  return { viewBox: "0 0 24 24", width: 24, height: 24, fill: "none", ...props };
}

/** A red-and-blue capsule, tilted diagonally like the reference. */
export function CapsuleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <g transform="rotate(45 12 12)">
        <path
          d="M8.5 12V6a3.5 3.5 0 0 1 7 0v6Z"
          fill="#E53935"
        />
        <path
          d="M8.5 12h7v6a3.5 3.5 0 0 1-7 0Z"
          fill="#1E88E5"
        />
        <line x1="8.5" y1="12" x2="15.5" y2="12" stroke="#fff" strokeWidth="0.7" />
        <rect
          x="8.5"
          y="2.5"
          width="7"
          height="19"
          rx="3.5"
          stroke="#000"
          strokeOpacity="0.12"
          strokeWidth="0.6"
        />
      </g>
    </svg>
  );
}

/** A round tablet in three-quarter view: white top, blue side wall. */
export function TabletIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M4 9v5a8 4 0 0 0 16 0V9"
        fill="#90CAF9"
        stroke="#1565C0"
        strokeOpacity="0.35"
        strokeWidth="0.8"
      />
      <ellipse cx="12" cy="9" rx="8" ry="4" fill="#fff" stroke="#1565C0" strokeOpacity="0.35" strokeWidth="0.8" />
      <path d="M5.5 6.8 18.5 11.2" stroke="#1976D2" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** A syrup bottle: slate cap, amber liquid, white highlight. */
export function SyrupBottleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M10 4.5v3c0 2.5-3.5 2.5-3.5 5v6a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-6c0-2.5-3.5-2.5-3.5-5v-3Z"
        fill="#F5F5F5"
        stroke="#78909C"
        strokeWidth="0.8"
      />
      <path
        d="M6.5 14v4.5a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V14Z"
        fill="#E65100"
      />
      <rect x="9" y="1.5" width="6" height="3.2" rx="0.8" fill="#546E7A" />
      <rect x="7.6" y="13" width="1.2" height="6" rx="0.6" fill="#fff" opacity="0.55" />
    </svg>
  );
}

/** A single blue droplet — drops, clearly different from a bottle. */
export function DropletIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M12 2.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5Z"
        fill="#2196F3"
      />
      <circle cx="9.8" cy="13.5" r="1.3" fill="#fff" opacity="0.7" />
    </svg>
  );
}

/** A syringe, needle up-right, orange thumb rest at the bottom. */
export function SyringeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <g transform="rotate(45 12 12)">
        <rect x="11.6" y="1" width="0.8" height="4" fill="#90A4AE" />
        <rect x="8.5" y="5" width="7" height="10" rx="1" fill="#fff" stroke="#78909C" strokeWidth="0.8" />
        <rect x="9.3" y="9.5" width="5.4" height="4.7" fill="#BBDEFB" />
        <line x1="9.5" y1="7.5" x2="11" y2="7.5" stroke="#B0BEC5" strokeWidth="0.7" />
        <line x1="9.5" y1="12.5" x2="11" y2="12.5" stroke="#B0BEC5" strokeWidth="0.7" />
        <rect x="7" y="15" width="10" height="1.6" rx="0.8" fill="#78909C" />
        <rect x="11.2" y="16.6" width="1.6" height="3.5" fill="#90A4AE" />
        <rect x="8.5" y="20.1" width="7" height="1.9" rx="0.9" fill="#F57C00" />
      </g>
    </svg>
  );
}

/** A green inhaler puffer: canister, white dose window, mouthpiece. */
export function InhalerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <rect x="8.5" y="1.8" width="5" height="3" rx="1" fill="#43A047" />
      <path
        d="M6.5 4.5h9a1.5 1.5 0 0 1 1.5 1.5v9.5a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V6a1.5 1.5 0 0 1 1.5-1.5Z"
        fill="#66BB6A"
      />
      <rect x="9" y="8" width="4" height="2.5" rx="0.5" fill="#fff" opacity="0.9" />
      <path
        d="M13.5 13.5H18a1.5 1.5 0 0 1 1.5 1.5v1.5a1.5 1.5 0 0 1-1.5 1.5h-4.5Z"
        fill="#2E7D32"
      />
      <rect x="6.5" y="17.5" width="7" height="2.5" rx="1" fill="#2E7D32" />
    </svg>
  );
}

/** A spray can with a nozzle and three mist dots. */
export function SprayCanIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <rect x="9" y="3" width="6" height="1.8" rx="0.9" fill="#0277BD" />
      <rect x="10" y="4.8" width="4" height="3.2" fill="#0288D1" />
      <rect x="8" y="8" width="8" height="12" rx="1.5" fill="#4FC3F7" />
      <rect x="8" y="12" width="8" height="3" fill="#fff" opacity="0.85" />
      <circle cx="19" cy="4" r="1" fill="#81D4FA" />
      <circle cx="20.5" cy="7" r="0.8" fill="#81D4FA" />
      <circle cx="18" cy="8.5" r="0.7" fill="#81D4FA" />
    </svg>
  );
}

/** An eye with a blue iris — eye drops and ophthalmic forms. */
export function EyeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M2 12c3-5.5 7-7.5 10-7.5S19 6.5 22 12c-3 5.5-7 7.5-10 7.5S5 17.5 2 12Z"
        fill="#fff"
        stroke="#78909C"
        strokeWidth="0.8"
      />
      <circle cx="12" cy="12" r="4.2" fill="#1E88E5" />
      <circle cx="12" cy="12" r="2" fill="#1A1A1A" />
      <circle cx="13.5" cy="10.5" r="0.9" fill="#fff" />
    </svg>
  );
}

/** A cream jar: teal lid, white body, pale label band. */
export function CreamJarIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <rect x="6.5" y="6.5" width="11" height="3.5" rx="1.5" fill="#00897B" />
      <rect
        x="6"
        y="10"
        width="12"
        height="9.5"
        rx="2"
        fill="#fff"
        stroke="#B0BEC5"
        strokeWidth="0.7"
      />
      <rect x="8" y="13.5" width="8" height="3" rx="0.8" fill="#80CBC4" />
    </svg>
  );
}

/** A medicine carton with a red cross — the fallback for unknown forms. */
export function PackageIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4.5 8 8.5 5.5h11L15.5 8Z" fill="#BBDEFB" />
      <path d="M15.5 8l4-2.5v11l-4 2.5Z" fill="#90CAF9" />
      <rect x="4.5" y="8" width="11" height="11" rx="1" fill="#E3F2FD" stroke="#90CAF9" strokeWidth="0.7" />
      <rect x="9" y="11.5" width="2" height="6" fill="#E53935" />
      <rect x="7.5" y="13.5" width="5" height="2" fill="#E53935" />
    </svg>
  );
}

/**
 * Dosage-form icon: tablet, syrup, injection, inhaler… The match is
 * a substring on the lowercased form, so "Tablet" and "Tablets" both
 * get the tablet icon, and an unknown form falls back to the package.
 * Look-alikes get different icons on purpose: tablet vs capsule, and
 * syrup (a bottle) vs drops (a single droplet) — so the counter can
 * tell them apart at a glance (user, 2026-12-04). Used by the
 * directory search suggestions (MedEx shows one per row) and by the
 * POS medicine rows. "Liquid" is the catalog's second-biggest form
 * (7,602 rows) — it gets the bottle, not the package. "PFS" is a
 * pre-filled syringe, so it gets the syringe, not the package.
 */
export function dosageFormIcon(dosageForm: string | null): IconComponent {
  const form = (dosageForm ?? "").toLowerCase();
  if (form.includes("capsule") || form.includes("cap")) {
    return CapsuleIcon;
  }
  if (form.includes("tablet") || form.includes("tab")) {
    return TabletIcon;
  }
  if (form.includes("drop")) {
    return DropletIcon;
  }
  if (
    form.includes("syrup") ||
    form.includes("suspension") ||
    form.includes("solution") ||
    form.includes("liquid") ||
    form.includes("elixir")
  ) {
    return SyrupBottleIcon;
  }
  if (
    form.includes("inject") ||
    form.includes("infusion") ||
    form.includes("ampoule") ||
    form.includes("vial") ||
    form.includes("pfs")
  ) {
    return SyringeIcon;
  }
  if (
    form.includes("inhal") ||
    form.includes("aerosol") ||
    form.includes("nebul")
  ) {
    return InhalerIcon;
  }
  if (form.includes("spray")) {
    return SprayCanIcon;
  }
  if (form.includes("eye") || form.includes("ophthalmic")) {
    return EyeIcon;
  }
  if (
    form.includes("powder") ||
    form.includes("cream") ||
    form.includes("ointment") ||
    form.includes("gel") ||
    form.includes("lotion")
  ) {
    return CreamJarIcon;
  }
  return PackageIcon;
}
