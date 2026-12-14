import type { SupabaseClient } from "@supabase/supabase-js"
import { getPeriodoActual } from "@/lib/catalogo"
import type { DiaMes } from "@/lib/temporada-navidad"

/**
 * Recepción de físicos de las evaluaciones semestrales. Es también la única
 * ventana en la que se capturan; fuera de ella, la captura pasa a Regularización.
 * Las fechas se editan en Catálogos › Parámetros (día y mes, sin año): el inicio
 * cae en el año del periodo y, si el fin es antes que el inicio, en el siguiente.
 * La fecha límite de Regularización en SQL (desempeno_fin_recepcion) usa la misma regla.
 */
export type Semestre = "DIC-MAY" | "JUN-NOV"
export type RecepcionFisicos = Record<Semestre, { inicio: DiaMes; fin: DiaMes }>

const CLAVES = {
  "DIC-MAY": { inicio: "recepcion_dic_may_inicio", fin: "recepcion_dic_may_fin" },
  "JUN-NOV": { inicio: "recepcion_jun_nov_inicio", fin: "recepcion_jun_nov_fin" },
} as const

/** Lee las fechas con el cliente que toque (navegador o servidor). */
export async function leerRecepcionFisicos(cliente: SupabaseClient): Promise<RecepcionFisicos> {
  const claves = Object.values(CLAVES).flatMap(c => [c.inicio, c.fin])
  const { data, error } = await cliente.from("parametros_reclutamiento").select("clave, valor").in("clave", claves)
  if (error) throw error
  const valores = new Map((data ?? []).map(fila => [fila.clave as string, fila.valor as DiaMes]))
  const faltan = claves.filter(clave => !valores.has(clave))
  if (faltan.length) throw new Error(`Faltan las fechas de recepción de físicos en la base: ${faltan.join(", ")}`)
  const semestre = (s: Semestre) => ({ inicio: valores.get(CLAVES[s].inicio)!, fin: valores.get(CLAVES[s].fin)! })
  return { "DIC-MAY": semestre("DIC-MAY"), "JUN-NOV": semestre("JUN-NOV") }
}

const orden = ({ mes, dia }: DiaMes) => mes * 100 + dia
const soloFecha = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())

export function getVentanaEntrega(periodo: string, recepcion: RecepcionFisicos, fecha = new Date()) {
  const match = /^(DIC-MAY|JUN-NOV) (\d{4})$/.exec(periodo)
  if (!match) return null

  const { inicio: desde, fin: hasta } = recepcion[match[1] as Semestre]
  const year = Number(match[2])
  const inicio = new Date(year, desde.mes - 1, desde.dia)
  const fin = new Date(year + (orden(hasta) < orden(desde) ? 1 : 0), hasta.mes - 1, hasta.dia)
  const hoy = soloFecha(fecha)
  const estado = hoy < inicio ? "Próxima" : hoy > fin ? "Concluida" : "En curso"

  return { inicio, fin, estado }
}

/** Semestre cuya recepción está en curso, o null fuera de las ventanas. */
export function semestreEnEntrega(recepcion: RecepcionFisicos, fecha = new Date()): string | null {
  const year = fecha.getFullYear()
  // El JUN-NOV del año anterior cuenta si su recepción se extiende hasta enero.
  const candidatos = [`DIC-MAY ${year}`, `JUN-NOV ${year}`, `JUN-NOV ${year - 1}`]
  return candidatos.find(periodo => getVentanaEntrega(periodo, recepcion, fecha)?.estado === "En curso") ?? null
}

/**
 * Semestre que corresponde evaluar: durante la recepción, el que acaba de cerrar;
 * fuera de ella, el que está en curso (se entregará en su próxima recepción).
 */
export function semestreAEvaluar(recepcion: RecepcionFisicos, fecha = new Date()): string {
  return semestreEnEntrega(recepcion, fecha) ?? getPeriodoActual("semestrales", fecha)
}

// Comprobación rápida, también del cierre en enero (corre al importar en desarrollo).
if (process.env.NODE_ENV === "development") {
  const r: RecepcionFisicos = { "DIC-MAY": { inicio: { mes: 6, dia: 1 }, fin: { mes: 6, dia: 15 } }, "JUN-NOV": { inicio: { mes: 12, dia: 1 }, fin: { mes: 1, dia: 15 } } }
  console.assert(semestreEnEntrega(r, new Date(2026, 5, 15)) === "DIC-MAY 2026" && semestreEnEntrega(r, new Date(2026, 5, 16)) === null, "recepción: junio")
  console.assert(semestreEnEntrega(r, new Date(2027, 0, 15)) === "JUN-NOV 2026" && semestreEnEntrega(r, new Date(2027, 0, 16)) === null, "recepción: cruza el año")
}
