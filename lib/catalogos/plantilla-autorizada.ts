/**
 * Plantilla autorizada con cuántos empleados ocupan hoy cada puesto en su área. Sin cliente de
 * Supabase propio: Catálogos y Vacantes la leen desde el navegador y el asistente desde el servidor.
 */

export type LeerTabla = <T>(tabla: string, columnas: string) => Promise<T[]>

export interface PlantillaOcupada {
  id: string
  departamento: string
  area: { id: string; name: string }
  /** Puesto base: cubre todos sus niveles. */
  puesto: string
  autorizados: number
  respaldo: number
  /** Empleados de Plantilla con ese departamento, área y puesto (en cualquier nivel). */
  ocupados: number
}

/** Llave sin acentos ni mayúsculas, como clave_catalogo() en la base. */
export const llave = (texto: string | null | undefined) =>
  (texto ?? "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleUpperCase("es-MX")
/** Nombre sin el nivel final (" A", " B"…), como clave_puesto_base() en la base. */
export const sinNivel = (texto: string | null | undefined) => (texto ?? "").trim().replace(/\s+[A-Za-z]$/, "")

export async function leerPlantillaOcupada(leer: LeerTabla): Promise<PlantillaOcupada[]> {
  const [filas, departamentos, areas, empleados] = await Promise.all([
    leer<{ id: string; area_id: string; puesto: string; autorizados: number; respaldo: number }>("plantilla_autorizada", "id, area_id, puesto, autorizados, respaldo"),
    leer<{ id: string; name: string }>("departments", "id, name"),
    leer<{ id: string; name: string; department_id: string }>("areas", "id, name, department_id"),
    leer<{ departamento: string | null; area: string | null; puesto: string | null }>("employees", "departamento, area, puesto"),
  ])
  const ocupados = new Map<string, number>()
  for (const empleado of empleados) {
    const clave = `${llave(empleado.departamento)}|${llave(empleado.area)}|${llave(sinNivel(empleado.puesto))}`
    ocupados.set(clave, (ocupados.get(clave) ?? 0) + 1)
  }
  const departamentoDe = new Map(departamentos.map(d => [d.id, d.name]))
  const areaDe = new Map(areas.map(a => [a.id, a]))

  return filas.flatMap(fila => {
    const area = areaDe.get(fila.area_id)
    const departamento = area && departamentoDe.get(area.department_id)
    if (!area || !departamento) return []
    return [{
      id: fila.id,
      departamento,
      area: { id: area.id, name: area.name },
      puesto: fila.puesto,
      autorizados: fila.autorizados,
      respaldo: fila.respaldo,
      ocupados: ocupados.get(`${llave(departamento)}|${llave(area.name)}|${llave(fila.puesto)}`) ?? 0,
    }]
  })
}
