import type { CSSProperties, ReactNode } from "react"
import { cn } from "@/lib/utils"

/*
 * Adornos navideños. Se montan siempre y el CSS (globals.css, .navidad-efecto) los muestra solo con el
 * acento Navidad del modo actual, o dentro de .temporada-navidad (login en temporada).
 */

// Posición, tamaño, duración, retraso y deriva de cada copo: fijos para que servidor y cliente coincidan.
const COPOS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  t: 8 + ((i * 5) % 9),
  d: 14 + ((i * 7) % 12),
  r: -((i * 13) % 24),
  w: ((i % 5) - 2) * 14,
}))

/** Copos que caen despacio sobre el fondo, detrás de las tarjetas. Con movimiento reducido no aparecen. */
export function Nieve({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("navidad-efecto nieve pointer-events-none overflow-hidden", className)}>
      {COPOS.map((copo, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          className="nieve-copo"
          style={{ "--x": `${copo.x}%`, "--t": `${copo.t}px`, "--d": `${copo.d}s`, "--r": `${copo.r}s`, "--w": `${copo.w}px` } as CSSProperties}
        >
          <g strokeLinecap="round" fill="none">
            <path className="nieve-halo" d={COPO} />
            <path className="nieve-trazo" d={COPO} />
          </g>
        </svg>
      ))}
    </div>
  )
}

// Copo de seis brazos con ramitas, en trazo.
const COPO =
  "M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M12 5.5l-2-2M12 5.5l2-2M12 18.5l-2 2M12 18.5l2 2" +
  "M6.4 8.8l-2.8.7M6.4 8.8l-.7-2.8M17.6 15.2l2.8-.7M17.6 15.2l.7 2.8M6.4 15.2l-2.8-.7M6.4 15.2l-.7 2.8" +
  "M17.6 8.8l2.8.7M17.6 8.8l.7-2.8"

const PRIMARIO = "hsl(var(--primary))"
const PAPEL = "hsl(var(--card))"

/** Cordón con bota, bastón de dulce, regalo, esfera y dulce colgando; en tinta con detalles del acento. */
export function Guirnalda({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("navidad-efecto", className)}>
      <svg viewBox="0 0 200 40" className="guirnalda block h-auto w-full text-muted-foreground" fill="none" stroke="currentColor"
        strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 6Q50 22 100 6Q150 22 200 6" />
        {/* Cada adorno cuelga de su punto de amarre en el cordón y se mece desde ahí. */}
        <Adorno x={20} y={11} i={0}>
          <path d="M20 11v4" />
          <path d="M16 18v10.5q0 3.5 3.5 3.5h7q2 0 2-2t-3-2.5h-3.5V18Z" fill={PRIMARIO} />
          <rect x="15" y="15" width="9" height="4" rx="1" fill={PAPEL} />
        </Adorno>

        {/* Bastón de dulce: base clara con franjas del acento. */}
        <Adorno x={60} y={13.7} i={1}>
          <path d="M60 13.7v2.3" />
          <path d="M63 34V22q0-6-4-6t-4 4" strokeWidth="4.6" />
          <path d="M63 34V22q0-6-4-6t-4 4" strokeWidth="3.2" stroke={PAPEL} />
          <path d="M63 34V22q0-6-4-6t-4 4" strokeWidth="3.2" stroke={PRIMARIO} strokeDasharray="2.2 2.2" strokeLinecap="butt" />
        </Adorno>

        <Adorno x={100} y={6} i={2}>
          <path d="M100 6v9" />
          <rect x="93" y="19" width="14" height="13" rx="1" fill={PAPEL} />
          <rect x="92" y="15.5" width="16" height="4" rx="1" fill={PAPEL} />
          <path d="M100 15.5V32M93 25.5h14" stroke={PRIMARIO} strokeWidth="2.2" strokeLinecap="butt" />
          <path d="M100 15.5q-5-5-6.5-1.5t6.5 1.5q5-5 6.5-1.5t-6.5 1.5" />
        </Adorno>

        <Adorno x={140} y={13.7} i={3}>
          <path d="M140 13.7v2.3" />
          <rect x="138" y="16" width="4" height="3" rx=".6" fill={PAPEL} />
          <circle cx="140" cy="26" r="7" fill={PRIMARIO} />
          <path d="M136.2 23.5q1.2-2 3.3-2.4" stroke={PAPEL} />
        </Adorno>

        {/* Dulce envuelto */}
        <Adorno x={180} y={11} i={4}>
          <path d="M180 11v10.5" />
          <path d="M175 25.5l-5-3.5v7ZM185 25.5l5-3.5v7Z" fill={PAPEL} />
          <ellipse cx="180" cy="25.5" rx="5" ry="4" fill={PAPEL} />
          <path d="M177.5 22.5l2.5 6M180.5 22l2.5 6" stroke={PRIMARIO} strokeWidth="1.6" />
        </Adorno>
      </svg>
    </div>
  )
}

/**
 * Adorno que se mece despacio desde su amarre (x, y) y se sacude al pasar el mouse. El grupo de
 * fuera lleva el vaivén y el de dentro la sacudida, para que una no corte a la otra.
 */
function Adorno({ x, y, i, children }: { x: number; y: number; i: number; children: ReactNode }) {
  return (
    <g className="guirnalda-adorno" style={{ "--ox": `${x}px`, "--oy": `${y}px`, "--i": i } as CSSProperties}>
      <g className="guirnalda-sacude">{children}</g>
    </g>
  )
}
