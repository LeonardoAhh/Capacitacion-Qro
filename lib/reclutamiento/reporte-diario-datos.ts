import { supabase } from "@/lib/supabase/client"
import type { IncidenciaCategory } from "@/lib/hooks/useIncidencias"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { incidenciasDelMes, leerReporte, type PlantillaDelReporte, type ReporteFila, type ReporteResumen, type ReporteTotales } from "@/lib/reclutamiento/reporte-diario"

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

/** Guarda o reemplaza el reporte del mes y, con él, las incidencias del mes de cada empleado. */
export async function guardarReporte(totales: ReporteTotales, filas: ReporteFila[]) {
  const { error } = await supabase
    .from("reportes_diarios")
    .upsert({ ...totales, data: filas, updated_at: new Date().toISOString() }, { onConflict: "mes" })
  if (error) throw error
  try {
    await sincronizarIncidencias(filas, totales.mes)
  } catch (err) {
    // El reporte ya quedó; guardar otra vez recalcula todo el mes sin duplicar.
    console.error("No se pudieron actualizar las incidencias:", err)
    // cause "incidencias": la página lo explica en la descripción del aviso.
    throw new Error("El reporte se guardó sin incidencias", { cause: "incidencias" })
  }
}

const LOTE = 500

/**
 * Lleva los totales del reporte a la tabla incidencias (la que usan Desempeño, Recontratación y los
 * Registros del empleado), solo para los empleados del reporte. Un total mayor que 0 se guarda sin
 * tocar la nota; un 0 se borra, salvo que el renglón tenga nota (queda en 0 con su nota, como en la
 * captura manual). Volver a guardar el mes recalcula todo, sin duplicar.
 */
async function sincronizarIncidencias(filas: ReporteFila[], mes: string) {
  const totales = incidenciasDelMes(filas)
  const conValor = [...totales].flatMap(([numero_empleado, categorias]) =>
    [...categorias].map(([categoria, valor]) => ({ numero_empleado, mes, categoria, valor })))
  for (let inicio = 0; inicio < conValor.length; inicio += LOTE) {
    const { error } = await supabase.from("incidencias")
      .upsert(conValor.slice(inicio, inicio + LOTE), { onConflict: "numero_empleado,mes,categoria" })
    if (error) throw error
  }

  // Lo guardado antes que el reporte ya no trae: se borra o, si tiene nota, queda en 0.
  const guardadas = await fetchAllRows<{ id: string; numero_empleado: string; categoria: string; notas: string | null }>((from, to) =>
    supabase.from("incidencias").select("id, numero_empleado, categoria, notas").eq("mes", mes).range(from, to))
  const sobran = guardadas.filter(fila => totales.has(fila.numero_empleado)
    && !totales.get(fila.numero_empleado)!.has(fila.categoria as IncidenciaCategory))
  const borrar = sobran.filter(fila => !fila.notas?.trim()).map(fila => fila.id)
  const enCero = sobran.filter(fila => fila.notas?.trim()).map(fila => fila.id)
  for (let inicio = 0; inicio < borrar.length; inicio += LOTE) {
    const { error } = await supabase.from("incidencias").delete().in("id", borrar.slice(inicio, inicio + LOTE))
    if (error) throw error
  }
  for (let inicio = 0; inicio < enCero.length; inicio += LOTE) {
    const { error } = await supabase.from("incidencias").update({ valor: 0 }).in("id", enCero.slice(inicio, inicio + LOTE))
    if (error) throw error
  }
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
