import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { leerReporte, type PlantillaDelReporte, type ReporteFila, type ReporteResumen, type ReporteTotales } from "@/lib/reclutamiento/reporte-diario"

const COLUMNAS_RESUMEN = "id, mes, total_empleados, total_incidencias, tasa_asistencia, dias_disponibles, total_ausentismo, pct_ausentismo, created_at"

/** Meses guardados, el más reciente primero (sin las filas). */
export async function listarReportes(): Promise<ReporteResumen[]> {
  const { data, error } = await supabase.from("reportes_diarios").select(COLUMNAS_RESUMEN).order("mes", { ascending: false })
  if (error) throw error
  // numeric llega como texto desde PostgREST.
  return (data ?? []).map(fila => ({ ...fila, tasa_asistencia: Number(fila.tasa_asistencia), pct_ausentismo: Number(fila.pct_ausentismo) }))
}

/** Filas guardadas de un mes; null si el mes no tiene reporte. */
export async function cargarReporte(mes: string): Promise<ReporteFila[] | null> {
  const { data, error } = await supabase.from("reportes_diarios").select("data").eq("mes", mes).maybeSingle()
  if (error) throw error
  if (!data) return null
  return leerReporte(Array.isArray(data.data) ? data.data : []).filas
}

/** Guarda o reemplaza el reporte del mes. */
export async function guardarReporte(totales: ReporteTotales, filas: ReporteFila[]) {
  const { error } = await supabase
    .from("reportes_diarios")
    .upsert({ ...totales, data: filas, updated_at: new Date().toISOString() }, { onConflict: "mes" })
  if (error) throw error
}

export async function borrarReporte(id: string) {
  const { error } = await supabase.from("reportes_diarios").delete().eq("id", id)
  if (error) throw error
}

/** Plantilla autorizada sumada por área y el área de cada empleado en Plantilla. */
export async function cargarPlantillaDelReporte(): Promise<PlantillaDelReporte> {
  const [plantilla, areas, departamentos, empleados] = await Promise.all([
    fetchAllRows<{ area_id: string; autorizados: number; respaldo: number }>("plantilla_autorizada", "area_id, autorizados, respaldo"),
    fetchAllRows<{ id: string; name: string; department_id: string }>("areas", "id, name, department_id"),
    fetchAllRows<{ id: string; name: string }>("departments", "id, name"),
    fetchAllRows<{ numero: string | null; departamento: string | null; area: string | null }>("employees", "numero, departamento, area"),
  ])
  const llave = (texto: string) => texto.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleUpperCase("es-MX")
  const departamentoDe = new Map(departamentos.map(d => [d.id, d.name]))
  const porArea = new Map<string, PlantillaDelReporte["areas"][number]>()
  const claveDe = new Map<string, string>()
  for (const area of areas) {
    const departamento = departamentoDe.get(area.department_id)
    if (!departamento) continue
    const clave = `${departamento}|${area.name}`
    claveDe.set(`${llave(departamento)}|${llave(area.name)}`, clave)
    porArea.set(area.id, { clave, area: area.name, departamento, autorizados: 0, respaldo: 0 })
  }
  for (const fila of plantilla) {
    const area = porArea.get(fila.area_id)
    if (!area) continue
    area.autorizados += fila.autorizados
    area.respaldo += fila.respaldo
  }
  const areaPorEmpleado = new Map<string, string>()
  for (const empleado of empleados) {
    if (!empleado.numero || !empleado.departamento || !empleado.area) continue
    const clave = claveDe.get(`${llave(empleado.departamento)}|${llave(empleado.area)}`)
    if (clave) areaPorEmpleado.set(empleado.numero.trim(), clave)
  }
  return { areas: [...porArea.values()].filter(area => area.autorizados || area.respaldo), areaPorEmpleado }
}
