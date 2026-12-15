import { getPeriodoActual, mesesDePeriodo } from "@/lib/catalogo"
import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { SIN_RECLUTADOR } from "@/lib/reclutamiento/indicadores"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"

/** Promedio de cumplimiento del Perfil de Puesto que se espera en el semestre. */
export const META_PERFIL_PUESTO = 70

/** Semestre de desempeño (DIC-MAY / JUN-NOV) al que pertenece un mes "AAAA-MM", con su primer y último día. */
export function semestreDelMes(mes: string) {
  const [anio, numero] = mes.split("-").map(Number)
  const periodo = getPeriodoActual("semestrales", new Date(anio, numero - 1, 1))
  const meses = mesesDePeriodo(periodo)
  const [ultimoAnio, ultimoMes] = meses[meses.length - 1].split("-").map(Number)
  const fin = `${meses[meses.length - 1]}-${String(new Date(ultimoAnio, ultimoMes, 0).getDate()).padStart(2, "0")}`
  return { periodo, desde: `${meses[0]}-01`, hasta: fin }
}

export interface PerfilIngreso {
  reclutador_id: string | null
  /** % de cumplimiento capturado; null si aún no tiene perfil. */
  porcentaje: number | null
}

/** Ingresos del semestre (vigentes y bajas, por fecha de ingreso) con el % de su perfil capturado. */
export async function cargarPerfilesDelSemestre(desde: string, hasta: string): Promise<PerfilIngreso[]> {
  const [empleados, bajas, capturas] = await Promise.all([
    fetchAllRows<{ numero: string | null; reclutador_id: string | null }>((from, to) =>
      supabase.from("employees").select("numero, reclutador_id").gte("fecha_ingreso", desde).lte("fecha_ingreso", hasta).range(from, to)),
    fetchAllRows<{ numero: string | null; reclutador_id: string | null }>((from, to) =>
      supabase.from("bajas").select("numero, reclutador_id").gte("fecha_ingreso", desde).lte("fecha_ingreso", hasta).range(from, to)),
    fetchAllRows<{ numero_empleado: string; porcentaje: number }>((from, to) =>
      supabase.from("perfil_puesto_capturas").select("numero_empleado, porcentaje").range(from, to)),
  ])
  const porNumero = new Map(capturas.map(c => [c.numero_empleado, c.porcentaje]))
  return [...empleados, ...bajas].map(i => ({ reclutador_id: i.reclutador_id, porcentaje: i.numero ? porNumero.get(i.numero) ?? null : null }))
}

export interface PerfilPorReclutador {
  id: string
  nombre: string
  ingresos: number
  capturados: number
  /** Promedio de % de sus perfiles capturados; null sin capturas. */
  promedio: number | null
}

const promedio = (valores: number[]) => valores.length ? Math.round(valores.reduce((s, v) => s + v, 0) / valores.length) : null

/** Promedio general y por reclutador; como los demás indicadores, omite a quien no cuenta en métricas. */
export function calcularPerfilPuesto(ingresos: PerfilIngreso[], reclutadores: Reclutador[], soloReclutador: string | null) {
  const catalogo = new Map(reclutadores.map(r => [r.id, r]))
  const idDe = (i: PerfilIngreso) => i.reclutador_id && catalogo.has(i.reclutador_id) ? i.reclutador_id : SIN_RECLUTADOR
  const cuentan = ingresos.filter(i => {
    const reclutador = i.reclutador_id ? catalogo.get(i.reclutador_id) : null
    if (reclutador && !reclutador.en_metricas) return false
    return !soloReclutador || idDe(i) === soloReclutador
  })

  const grupos = new Map<string, PerfilIngreso[]>()
  for (const ingreso of cuentan) grupos.set(idDe(ingreso), [...(grupos.get(idDe(ingreso)) ?? []), ingreso])
  const porReclutador: PerfilPorReclutador[] = [...grupos].map(([id, suyos]) => {
    const capturados = suyos.flatMap(i => i.porcentaje === null ? [] : [i.porcentaje])
    return { id, nombre: id === SIN_RECLUTADOR ? "Sin reclutador" : catalogo.get(id)!.nombre_corto, ingresos: suyos.length, capturados: capturados.length, promedio: promedio(capturados) }
  }).sort((a, b) => Number(a.id === SIN_RECLUTADOR) - Number(b.id === SIN_RECLUTADOR) || a.nombre.localeCompare(b.nombre, "es"))

  const capturados = cuentan.flatMap(i => i.porcentaje === null ? [] : [i.porcentaje])
  return { ingresos: cuentan.length, capturados: capturados.length, promedio: promedio(capturados), porReclutador }
}

if (process.env.NODE_ENV === "development") {
  const r = semestreDelMes("2026-12")
  console.assert(r.periodo === "DIC-MAY 2027" && r.desde === "2026-12-01" && r.hasta === "2027-05-31", "semestreDelMes diciembre")
  console.assert(semestreDelMes("2026-07").desde === "2026-06-01" && semestreDelMes("2026-07").hasta === "2026-11-30", "semestreDelMes julio")
}
