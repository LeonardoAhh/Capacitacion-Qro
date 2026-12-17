/**
 * Preferencias personales del asistente (Darío), guardadas dentro de `profiles.theme_preferences.asistente`.
 * Sin dependencia de React ni cliente/servidor: compartidas por Ajustes, el chat y /api/asistente.
 */

export type EstiloAsistente = "directo" | "detallado" | "ejecutivo"
export type TratoAsistente = "tu" | "usted"
export type ModoPreferidoAsistente = "auto" | "rapido" | "equilibrado" | "profundo"

export interface PreferenciasAsistente {
  estilo: EstiloAsistente
  trato: TratoAsistente
  modo: ModoPreferidoAsistente
  /** Firma por defecto al redactar avisos o correos; si está vacía usa el nombre visible. */
  firma: string
  /** Indicaciones de formato o enfoque (ej. incluir número de empleado, priorizar un área). */
  instrucciones: string
  /** Consultas frecuentes que aparecen en la pantalla de inicio del chat para correr en 1 clic. */
  favoritas: string[]
}

export const MAX_FAVORITAS_ASISTENTE = 6
export const MAX_INSTRUCCIONES_ASISTENTE = 280
export const MAX_FIRMA_ASISTENTE = 60

export const DEFAULT_PREFERENCIAS_ASISTENTE: PreferenciasAsistente = {
  estilo: "directo",
  trato: "tu",
  modo: "auto",
  firma: "",
  instrucciones: "",
  favoritas: [],
}

export const ESTILO_ASISTENTE_LABELS: Record<EstiloAsistente, string> = {
  directo: "Directo",
  detallado: "Detallado",
  ejecutivo: "Ejecutivo",
}

export const TRATO_ASISTENTE_LABELS: Record<TratoAsistente, string> = {
  tu: "De tú",
  usted: "De usted",
}

export const MODO_ASISTENTE_LABELS: Record<ModoPreferidoAsistente, string> = {
  auto: "Automático",
  rapido: "Rápido",
  equilibrado: "Equilibrado",
  profundo: "Profundo",
}

const isEstilo = (v: unknown): v is EstiloAsistente => v === "directo" || v === "detallado" || v === "ejecutivo"
const isTrato = (v: unknown): v is TratoAsistente => v === "tu" || v === "usted"
const isModo = (v: unknown): v is ModoPreferidoAsistente =>
  v === "auto" || v === "rapido" || v === "equilibrado" || v === "profundo"

/** Valida y limpia cualquier JSONB guardado en `profiles.theme_preferences.asistente`. */
export function normalizarPreferenciasAsistente(raw: unknown): PreferenciasAsistente {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFERENCIAS_ASISTENTE, favoritas: [] }
  const obj = raw as Record<string, unknown>
  const favoritasRaw = Array.isArray(obj.favoritas) ? obj.favoritas : []
  const vistas = new Set<string>()
  const favoritas: string[] = []
  for (const item of favoritasRaw) {
    if (typeof item !== "string") continue
    const limpia = item.trim().slice(0, 140)
    if (!limpia || vistas.has(limpia.toLowerCase())) continue
    vistas.add(limpia.toLowerCase())
    favoritas.push(limpia)
    if (favoritas.length >= MAX_FAVORITAS_ASISTENTE) break
  }
  return {
    estilo: isEstilo(obj.estilo) ? obj.estilo : DEFAULT_PREFERENCIAS_ASISTENTE.estilo,
    trato: isTrato(obj.trato) ? obj.trato : DEFAULT_PREFERENCIAS_ASISTENTE.trato,
    modo: isModo(obj.modo) ? obj.modo : DEFAULT_PREFERENCIAS_ASISTENTE.modo,
    firma: typeof obj.firma === "string" ? obj.firma.trim().slice(0, MAX_FIRMA_ASISTENTE) : "",
    instrucciones: typeof obj.instrucciones === "string" ? obj.instrucciones.trim().slice(0, MAX_INSTRUCCIONES_ASISTENTE) : "",
    favoritas,
  }
}
