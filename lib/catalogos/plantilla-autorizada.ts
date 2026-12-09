/**
 * Plantilla autorizada con cuántos empleados ocupan hoy cada puesto en su área. Sin cliente de
 * Supabase propio: Catálogos y Vacantes la leen desde el navegador y el asistente desde el servidor.
 */

export type LeerTabla = <T>(tabla: string, columnas: string) => Promise<T[]>

export interface EmpleadoPlantilla {
  id: string
  numero: string | null
  nombre: string
  puesto: string | null
  turno: string | null
}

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
  /** Personas que hoy ocupan este puesto en el área, por número de empleado de mayor a menor. */
  personas: EmpleadoPlantilla[]
}

/** Llave sin acentos ni mayúsculas, como clave_catalogo() en la base. */
export const llave = (texto: string | null | undefined) =>
  (texto ?? "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleUpperCase("es-MX")
/** Nombre sin el nivel final (" A", " B"…), como clave_puesto_base() en la base. */
export const sinNivel = (texto: string | null | undefined) => (texto ?? "").trim().replace(/\s+[A-Za-z]$/, "")

/** Número de empleado de mayor a menor (los más recientes primero); sin número, al final por nombre. */
const porNumeroDesc = (a: EmpleadoPlantilla, b: EmpleadoPlantilla) => {
  if (a.numero && b.numero) return b.numero.localeCompare(a.numero, "es", { numeric: true })
  if (a.numero || b.numero) return a.numero ? -1 : 1
  return a.nombre.localeCompare(b.nombre, "es")
}

export async function leerPlantillaOcupada(leer: LeerTabla): Promise<PlantillaOcupada[]> {
  const [filas, departamentos, areas, empleados] = await Promise.all([
    leer<{ id: string; area_id: string; puesto: string; autorizados: number; respaldo: number }>("plantilla_autorizada", "id, area_id, puesto, autorizados, respaldo"),
    leer<{ id: string; name: string }>("departments", "id, name"),
    leer<{ id: string; name: string; department_id: string }>("areas", "id, name, department_id"),
    leer<{ id: string; numero: string | null; nombre: string; departamento: string | null; area: string | null; puesto: string | null; turno: string | null }>(
      "employees", "id, numero, nombre, departamento, area, puesto, turno",
    ),
  ])
  const personasPorClave = new Map<string, EmpleadoPlantilla[]>()
  for (const empleado of empleados) {
    const clave = `${llave(empleado.departamento)}|${llave(empleado.area)}|${llave(sinNivel(empleado.puesto))}`
    const lista = personasPorClave.get(clave) ?? []
    lista.push({ id: empleado.id, numero: empleado.numero, nombre: empleado.nombre, puesto: empleado.puesto, turno: empleado.turno })
    personasPorClave.set(clave, lista)
  }
  const departamentoDe = new Map(departamentos.map(d => [d.id, d.name]))
  const areaDe = new Map(areas.map(a => [a.id, a]))

  return filas.flatMap(fila => {
    const area = areaDe.get(fila.area_id)
    const departamento = area && departamentoDe.get(area.department_id)
    if (!area || !departamento) return []
    const personas = [...(personasPorClave.get(`${llave(departamento)}|${llave(area.name)}|${llave(fila.puesto)}`) ?? [])]
      .sort(porNumeroDesc)
    return [{
      id: fila.id,
      departamento,
      area: { id: area.id, name: area.name },
      puesto: fila.puesto,
      autorizados: fila.autorizados,
      respaldo: fila.respaldo,
      ocupados: personas.length,
      personas,
    }]
  })
}
