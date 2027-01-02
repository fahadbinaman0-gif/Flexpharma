"use client";

/**
 * Scan icons (owner 2027-01-01: "aro mananshoi kore deo").
 * Custom inline SVG so each icon says what it does at a glance:
 * barcode = varying-width bars inside scan corners;
 * medicine photo = professional outline camera (owner 2027-01-01 Option 1).
 * Same stroke weight / round caps as lucide icons app-wide.
 */

type IconProps = {
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
};

export function BarcodeScanIcon({ className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      {/* Scan corners */}
      <path d="M3.5 8V5.5A2 2 0 0 1 5.5 3.5H8" />
      <path d="M16 3.5h2.5a2 2 0 0 1 2 2V8" />
      <path d="M20.5 16v2.5a2 2 0 0 1-2 2H16" />
      <path d="M8 20.5H5.5a2 2 0 0 1-2-2V16" />
      {/* Barcode bars, varying width */}
      <path d="M7.2 8.2v7.6" strokeWidth="1.6" />
      <path d="M10 8.2v7.6" strokeWidth="2.6" />
      <path d="M13.1 8.2v7.6" strokeWidth="1.4" />
      <path d="M15.6 8.2v7.6" strokeWidth="2.2" />
      <path d="M18 8.2v7.6" strokeWidth="1.3" />
    </svg>
  );
}

export function MedicinePhotoIcon({ className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      {/* Professional outline camera (owner Option 1, 2027-01-01):
          lucide geometry, stroke matches the barcode icon so the pair
          reads as one family. Lens ring + centre dot + flash dot. */}
      <path d="M14.5 4h-5L7.6 6.5H5a2.5 2.5 0 0 0-2.5 2.5v8A2.5 2.5 0 0 0 5 19.5h14a2.5 2.5 0 0 0 2.5-2.5V9A2.5 2.5 0 0 0 19 6.5h-2.6L14.5 4Z" />
      <circle cx="12" cy="13" r="3.6" />
      <circle cx="12" cy="13" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="18.2" cy="9.3" r="0.85" fill="currentColor" stroke="none" />
    </svg>
  );
}
