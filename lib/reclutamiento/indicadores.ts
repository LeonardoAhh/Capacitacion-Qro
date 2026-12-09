/**
 * Indicadores del reclutador (traídos de rys): contrataciones del mes por reclutador y semana,
 * meta mensual, retención y permanencia de quienes ingresaron en el mes y ya se dieron de baja.
 * Sin React ni Supabase: los datos llegan de lib/reclutamiento/indicadores-datos.ts.
 */
import { deISO, inicioSemana, semanaIso } from "@/lib/fechas"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"

export const SIN_RECLUTADOR = "sin-reclutador"

/** Un ingreso: empleado vigente o dado de baja (entonces trae fecha de baja). */
export interface Ingreso {
  numero: string | null
  nombre: string
  fecha_ingreso: string
  reclutador_id: string | null
  fecha_baja: string | null
}

export interface Meta {
  desde: string
  meta_mensual: number
  meta_semanal: number | null
}

/** Meta vigente para un mes ("AAAA-MM"): la de fecha `desde` más reciente que no lo pase. */
export function metaDelMes(metas: Meta[], mes: string): Meta | null {
  return metas.filter(m => m.desde <= `${mes}-01`).sort((a, b) => b.desde.localeCompare(a.desde))[0] ?? null
}

export interface IndicadoresReclutador {
  id: string
  nombre: string
  ingresos: number
  bajas: number
  /** % que sigue activo; null sin ingresos. */
  retencion: number | null
  /** Días promedio entre ingreso y baja de sus bajas. */
  diasPromedio: number
}

export interface Indicadores {
  reclutadores: IndicadoresReclutador[]
  /** Semanas ISO con ingresos, en orden; por reclutador y total. */
  semanas: { semana: number; porReclutador: Record<string, number>; total: number }[]
  totalIngresos: number
  totalMesAnterior: number
  promedioSemanal: number
  /** Los de más ingresos (empate = varios). */
  lideres: IndicadoresReclutador[]
  meta: Meta | null
  enMeta: number
  totalBajas: number
  diasPromedio: number
  retencion: number | null
  bajas: (Ingreso & { reclutador: string; dias: number })[]
}

const dias = (desde: string, hasta: string) => Math.max(0, Math.round((deISO(hasta).getTime() - deISO(desde).getTime()) / 86_400_000))
const porcentaje = (parte: number, total: number) => (total ? Math.round((parte / total) * 100) : null)

/**
 * Indicadores de un mes ("AAAA-MM"), opcionalmente de un solo reclutador. Los reclutadores que no
 * cuentan en métricas se omiten; los ingresos sin reclutador van en "Sin reclutador".
 */
export function calcularIndicadores(ingresos: Ingreso[], reclutadores: Reclutador[], metas: Meta[], mes: string, soloReclutador: string | null): Indicadores {
  const catalogo = new Map(reclutadores.map(r => [r.id, r]))
  const cuenta = (ingreso: Ingreso) => {
    const reclutador = ingreso.reclutador_id ? catalogo.get(ingreso.reclutador_id) : null
    if (reclutador && !reclutador.en_metricas) return false
    return !soloReclutador || (ingreso.reclutador_id ?? SIN_RECLUTADOR) === soloReclutador
  }
  const anterior = mesAnterior(mes)
  const delMes = ingresos.filter(i => i.fecha_ingreso.startsWith(mes) && cuenta(i))
  const totalMesAnterior = ingresos.filter(i => i.fecha_ingreso.startsWith(anterior) && cuenta(i)).length

  const nombreDe = (id: string) => id === SIN_RECLUTADOR ? "Sin reclutador" : catalogo.get(id)?.nombre_corto ?? "Sin reclutador"
  const porReclutador = new Map<string, Ingreso[]>()
  for (const ingreso of delMes) {
    const id = ingreso.reclutador_id && catalogo.has(ingreso.reclutador_id) ? ingreso.reclutador_id : SIN_RECLUTADOR
    porReclutador.set(id, [...(porReclutador.get(id) ?? []), ingreso])
  }

  const filas: IndicadoresReclutador[] = [...porReclutador].map(([id, suyos]) => {
    const bajas = suyos.filter(i => i.fecha_baja)
    return {
      id,
      nombre: nombreDe(id),
      ingresos: suyos.length,
      bajas: bajas.length,
      retencion: porcentaje(suyos.length - bajas.length, suyos.length),
      diasPromedio: bajas.length ? Math.round(bajas.reduce((s, b) => s + dias(b.fecha_ingreso, b.fecha_baja!), 0) / bajas.length) : 0,
    }
  }).sort((a, b) => Number(a.id === SIN_RECLUTADOR) - Number(b.id === SIN_RECLUTADOR) || a.nombre.localeCompare(b.nombre, "es"))

  const semanas = new Map<number, { semana: number; porReclutador: Record<string, number>; total: number }>()
  for (const [id, suyos] of porReclutador) {
    for (const ingreso of suyos) {
      const { semana } = semanaIso(inicioSemana(ingreso.fecha_ingreso))
      const fila = semanas.get(semana) ?? { semana, porReclutador: {}, total: 0 }
      fila.porReclutador[id] = (fila.porReclutador[id] ?? 0) + 1
      fila.total++
      semanas.set(semana, fila)
    }
  }
  // Diciembre puede traer la semana 1 del año siguiente: se ordena por fecha, no por número.
  const ordenSemana = (semana: number) => Math.min(...delMes.filter(i => semanaIso(inicioSemana(i.fecha_ingreso)).semana === semana).map(i => deISO(i.fecha_ingreso).getTime()))
  const listaSemanas = [...semanas.values()].sort((a, b) => ordenSemana(a.semana) - ordenSemana(b.semana))

  const bajas = delMes.filter(i => i.fecha_baja).map(i => ({
    ...i,
    reclutador: nombreDe(i.reclutador_id && catalogo.has(i.reclutador_id) ? i.reclutador_id : SIN_RECLUTADOR),
    dias: dias(i.fecha_ingreso, i.fecha_baja!),
  })).sort((a, b) => a.fecha_baja!.localeCompare(b.fecha_baja!))
  const maximo = Math.max(0, ...filas.map(f => f.ingresos))
  const meta = metaDelMes(metas, mes)

  return {
    reclutadores: filas,
    semanas: listaSemanas,
    totalIngresos: delMes.length,
    totalMesAnterior,
    promedioSemanal: listaSemanas.length ? Math.round((delMes.length / listaSemanas.length) * 10) / 10 : 0,
    lideres: maximo ? filas.filter(f => f.ingresos === maximo && f.id !== SIN_RECLUTADOR) : [],
    meta,
    enMeta: meta ? filas.filter(f => f.id !== SIN_RECLUTADOR && f.ingresos >= meta.meta_mensual).length : 0,
    totalBajas: bajas.length,
    diasPromedio: bajas.length ? Math.round(bajas.reduce((s, b) => s + b.dias, 0) / bajas.length) : 0,
    retencion: porcentaje(delMes.length - bajas.length, delMes.length),
    bajas,
  }
}

/**
 * Eficiencia de una baja, como en rys: días que duró contra la meta de permanencia, con tope de
 * 100%; el tono sale de los cortes eficiencia_alta y eficiencia_media.
 */
export function eficienciaDeBaja(dias: number, p: { eficiencia_meta_dias: number; eficiencia_alta: number; eficiencia_media: number }) {
  const valor = Math.min(Math.round((dias / p.eficiencia_meta_dias) * 100), 100)
  const tono = valor >= p.eficiencia_alta ? "success" : valor >= p.eficiencia_media ? "warning" : "destructive"
  return { valor, tono } as const
}

export function mesAnterior(mes: string): string {
  const [anio, numero] = mes.split("-").map(Number)
  return numero === 1 ? `${anio - 1}-12` : `${anio}-${String(numero - 1).padStart(2, "0")}`
}
