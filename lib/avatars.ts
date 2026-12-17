export type AvvvatarStyle = "shape" | "character"

export interface AvvvatarSpec {
  style: AvvvatarStyle
  seed: string
}

const PREFIJO_AVVVATAR = "avvvatar:"

/** Codifica un avatar de avvvatars-react para guardarlo en profiles.avatar_url. */
export function crearAvvvatar(style: AvvvatarStyle, seed: string): string {
  return `${PREFIJO_AVVVATAR}${style}:${seed}`
}

/** Interpreta un valor guardado en profiles.avatar_url si proviene de avvvatars-react. */
export function parsearAvvvatar(src: string | null | undefined): AvvvatarSpec | null {
  if (!src || !src.startsWith(PREFIJO_AVVVATAR)) return null
  const resto = src.slice(PREFIJO_AVVVATAR.length)
  const sep = resto.indexOf(":")
  if (sep <= 0) return null
  const style = resto.slice(0, sep)
  const seed = resto.slice(sep + 1)
  if ((style !== "shape" && style !== "character") || !seed) return null
  return { style, seed }
}

/** 5 lotes deterministas de 12 semillas (60 combinaciones) para explorar formas y colores de Avvvatars. */
const LOTES_SEMILLAS: readonly (readonly string[])[] = [
  ["planta-01", "planta-02", "planta-03", "planta-04", "planta-05", "planta-06", "planta-07", "planta-08", "planta-09", "planta-10", "planta-11", "planta-12"],
  ["molde-01", "molde-02", "molde-03", "molde-04", "molde-05", "molde-06", "molde-07", "molde-08", "molde-09", "molde-10", "molde-11", "molde-12"],
  ["linea-01", "linea-02", "linea-03", "linea-04", "linea-05", "linea-06", "linea-07", "linea-08", "linea-09", "linea-10", "linea-11", "linea-12"],
  ["turno-01", "turno-02", "turno-03", "turno-04", "turno-05", "turno-06", "turno-07", "turno-08", "turno-09", "turno-10", "turno-11", "turno-12"],
  ["equipo-01", "equipo-02", "equipo-03", "equipo-04", "equipo-05", "equipo-06", "equipo-07", "equipo-08", "equipo-09", "equipo-10", "equipo-11", "equipo-12"],
]

export const TOTAL_LOTES_AVVVATAR = LOTES_SEMILLAS.length

export function obtenerLoteAvvvatars(lote: number, style: AvvvatarStyle): {
  id: string
  label: string
  seed: string
  value: string
}[] {
  const indice = ((lote % LOTES_SEMILLAS.length) + LOTES_SEMILLAS.length) % LOTES_SEMILLAS.length
  const prefijoEtiqueta = style === "shape" ? "Forma" : "Iniciales"
  return LOTES_SEMILLAS[indice].map((seed, pos) => ({
    id: `${style}-${seed}`,
    label: `${prefijoEtiqueta} ${indice * 12 + pos + 1}`,
    seed,
    value: crearAvvvatar(style, seed),
  }))
}
