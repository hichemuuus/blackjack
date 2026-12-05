import React from "react";

export type BrandLogoVariant = "primary" | "symbol";
export type BrandLogoTheme = "dark" | "light";

type BrandLogoProps = {
  variant?: BrandLogoVariant;
  theme?: BrandLogoTheme;
  size?: number;
  className?: string;
  /** Accessible name for the standalone symbol. Pass null when decorative. */
  label?: string | null;
};

const SYMBOL_PATHS = [
  "M22 20L54 34L44 44L34 40L48 54L38 64L22 48L28 42L22 20Z",
  "M98 20L66 34L76 44L86 40L72 54L82 64L98 48L92 42L98 20Z",
  "M22 100L56 66L66 76L44 98L22 100Z",
  "M98 100L64 66L54 76L76 98L98 100Z",
  "M60 49L63 57L71 60L63 63L60 71L57 63L49 60L57 57L60 49Z",
];

function BrandSymbol({ size = 32 }: { size?: number }) {
  return (
    <svg
      className="brand-logo-glyph"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      fill="none"
      focusable="false"
      aria-hidden="true"
    >
      {SYMBOL_PATHS.map((path) => (
        <path key={path} d={path} fill="currentColor" />
      ))}
    </svg>
  );
}

/**
 * Official BLACKJACK lockup.
 *
 * variant="primary" — symbol + wordmark
 * variant="symbol"  — symbol only
 * theme="dark"      — white mark for black/charcoal surfaces
 * theme="light"     — black mark for off-white/white surfaces
 */
export function BrandLogo({
  variant = "primary",
  theme = "dark",
  size = 32,
  className,
  label = "BLACKJACK",
}: BrandLogoProps) {
  const classes = [
    "brand-logo",
    `brand-logo-${theme}`,
    `brand-logo-${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (variant === "symbol") {
    return (
      <span
        className={classes}
        role={label ? "img" : undefined}
        aria-label={label ?? undefined}
        aria-hidden={label ? undefined : true}
      >
        <BrandSymbol size={size} />
      </span>
    );
  }

  return (
    <span className={classes}>
      <BrandSymbol size={size} />
      <span className="brand-logo-wordmark">BLACKJACK</span>
    </span>
  );
}

export default BrandLogo;
