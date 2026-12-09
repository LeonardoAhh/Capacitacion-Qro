/**
 * Tabulador de sueldos (Reclutamiento), como /overview/tabulador de rys: por año y tipo, cada puesto
 * con su área y sus sueldos diario y mensual tal como los da RH. Sin React ni Supabase.
 */

export const TIPOS_TABULADOR = [
  { value: "sindicalizado", label: "Sindicalizado" },
  { value: "no_sindicalizado", label: "No sindicalizado" },
] as const

export type TipoTabulador = (typeof TIPOS_TABULADOR)[number]["value"]

export interface PuestoTabulador {
  id: string
  anio: number
  tipo: TipoTabulador
  area: string
  puesto: string
  sueldo_diario: number
  sueldo_mensual: number
}

export type DatosPuestoTabulador = Omit<PuestoTabulador, "id">

export const COLUMNAS_TABULADOR = "id, anio, tipo, area, puesto, sueldo_diario, sueldo_mensual"

export const PESOS = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 })

const sinAcentos = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** Todas las palabras en el puesto o el área, sin acentos. */
export function coincide(puesto: PuestoTabulador, consulta: string): boolean {
  const texto = sinAcentos(`${puesto.puesto} ${puesto.area}`)
  return sinAcentos(consulta).split(/\s+/).filter(Boolean).every(p => texto.includes(p))
}

/** Por área (A-Z) y, dentro, del sueldo más alto al más bajo. */
export function porArea(puestos: readonly PuestoTabulador[]): [string, PuestoTabulador[]][] {
  const grupos = new Map<string, PuestoTabulador[]>()
  for (const p of puestos) grupos.set(p.area, [...(grupos.get(p.area) ?? []), p])
  return [...grupos].sort(([a], [b]) => a.localeCompare(b, "es"))
    .map(([area, lista]) => [area, lista.sort((a, b) => b.sueldo_diario - a.sueldo_diario || a.puesto.localeCompare(b.puesto, "es"))])
}

/** "1,316.50", "$1316" o "1316.5" → 1316.5; null si no es un monto válido (hasta 2 decimales). */
export function leerMonto(texto: string): number | null {
  const limpio = texto.replace(/[$,\s]/g, "")
  return /^\d+(\.\d{1,2})?$/.test(limpio) ? Number(limpio) : null
}
