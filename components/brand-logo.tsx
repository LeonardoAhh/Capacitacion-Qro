"use client"

import { useId, type CSSProperties } from "react"

const BLADES = Array.from({ length: 22 }, (_, i) => {
  const x = 110 + Math.floor(i / 2) * 23 + (i % 2) * 12
  const w = i % 2 === 0 ? 11 : 9
  return { i, points: `${x},93 ${x + w},93 ${x + w - 6},115 ${x - 6},115`, cyan: i % 2 === 0 }
})

const LOGO_FONT = "'Arial Black', var(--font-sans), sans-serif"

/**
 * Logo de ViñoPlastic que se arma al montarse (clases brand-splash-* en globals.css). Lo usan la
 * bienvenida, Novedades y, `quieto` (ya armado), las pantallas de carga (AppTransition).
 */
export function BrandLogo({ className, quieto = false }: { className?: string; quieto?: boolean }) {
  // useId trae caracteres que no sirven dentro de url(#...).
  const id = `vp-logo-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  const clipIno = `${id}-ino`
  const clipPlastic = `${id}-plastic`
  const navy = "var(--brand-logo-navy)"
  const red = "var(--brand-logo-red)"

  return (
    <svg
      role="img"
      aria-label="ViñoPlastic"
      viewBox="0 0 420 175"
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
      data-logo-quieto={quieto || undefined}
      className={className}
    >
      <defs>
        <clipPath id={clipIno}>
          <rect x="172" y="34" width="210" height="46" />
        </clipPath>
        <clipPath id={clipPlastic}>
          <rect x="12" y="80" width="398" height="82" />
        </clipPath>
      </defs>

      {/* Tolva de extrusión: forma la V. */}
      <g className="brand-splash-hopper">
        <path
          d="M 78 14 L 78 44 L 106 86 L 134 86 L 162 44 L 162 14"
          fill="none"
          stroke={navy}
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      <g clipPath={`url(#${clipIno})`}>
        <text
          x="176"
          y="74"
          className="brand-splash-ino"
          fill={navy}
          fontFamily={LOGO_FONT}
          fontWeight="900"
          fontSize="40"
          letterSpacing="2"
          textLength="155"
          lengthAdjust="spacingAndGlyphs"
        >
          IÑO
        </text>
      </g>

      {/* Tornillo helicoidal: eje y álabes alternados. */}
      <g>
        <rect x="104" y="101" width="268" height="6" rx="2" fill={navy} className="brand-splash-shaft" />
        {BLADES.map(blade => (
          <polygon
            key={blade.i}
            points={blade.points}
            fill={blade.cyan ? "var(--brand-logo-cyan)" : navy}
            className="brand-splash-blade"
            style={{ "--i": blade.i } as CSSProperties}
          />
        ))}
      </g>

      {/* Cilindro extrusor y boquilla. */}
      <g>
        <path
          className="brand-splash-barrel"
          d="M 106 87 L 86 87 L 86 121 L 376 121 L 376 87 L 134 87"
          fill="none"
          stroke={red}
          strokeWidth="4.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <g className="brand-splash-nozzle">
          <rect x="376" y="91" width="12" height="26" rx="1.5" fill="none" stroke={red} strokeWidth="4" />
          <path d="M 388 96 L 398 98 L 398 110 L 388 112" fill="none" stroke={red} strokeWidth="4" strokeLinejoin="round" />
        </g>
      </g>

      <g clipPath={`url(#${clipPlastic})`}>
        <g className="brand-splash-plastic">
          <text x="16" y="156" fill={navy} fontFamily={LOGO_FONT} fontWeight="900" fontSize="84">
            P
          </text>
          <text
            x="86"
            y="156"
            fill={navy}
            fontFamily={LOGO_FONT}
            fontWeight="900"
            fontSize="36"
            textLength="312"
            lengthAdjust="spacingAndGlyphs"
          >
            LASTIC
          </text>
        </g>
      </g>
    </svg>
  )
}
