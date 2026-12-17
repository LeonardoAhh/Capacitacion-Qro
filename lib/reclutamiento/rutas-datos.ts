import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { llave, type CatalogoRutas, type EmpleadoRuta, type ParadaItinerario } from "@/lib/reclutamiento/rutas"
import { COLUMNAS_INGRESO, type EmpleadoIngreso } from "@/lib/reclutamiento/ingresos"

export interface DatosRutas {
  catalogo: CatalogoRutas
  /** Empleados con ruta asignada en Plantilla (incluye "N/A"). */
  empleados: EmpleadoRuta[]
}

type FilaEmpleado = {
  numero: string | null; nombre: string; departamento: string | null; area: string | null; puesto: string | null
  turno: string | null; ruta: string; parada: string | null; colonia: string | null; clave_horario: string | null
}

export async function cargarRutas(): Promise<DatosRutas> {
  const [rutas, capacidades, paradas, claves, diasArea, areas, departamentos, viajes, empleados] = await Promise.all([
    fetchAllRows<{ id: string; nombre: string; orden: number }>("rutas_transporte", "id, nombre, orden"),
    fetchAllRows<{ ruta_id: string; turno: string; capacidad: number }>("rutas_capacidad", "ruta_id, turno, capacidad"),
    fetchAllRows<ParadaItinerario & { ruta_id: string }>("rutas_itinerario", "ruta_id, orden, colonia, referencia, horarios"),
    fetchAllRows<{ clave: string; turno: string; dias: number[] }>("claves_horario", "clave, turno, dias"),
    fetchAllRows<{ turno: string; area_id: string; dias: number[] }>("rutas_dias_area", "turno, area_id, dias"),
    fetchAllRows<{ id: string; name: string; department_id: string }>("areas", "id, name, department_id"),
    fetchAllRows<{ id: string; name: string }>("departments", "id, name"),
    fetchAllRows<{ turno: string; dia: number; turno_camion: string }>("turnos_viaje", "turno, dia, turno_camion"),
    fetchAllRows<FilaEmpleado>((from, to) => supabase.from("employees")
      .select("numero, nombre, departamento, area, puesto, turno, ruta, parada, colonia, clave_horario")
      .not("ruta", "is", null).order("nombre").range(from, to)),
  ])

  const departamentoDe = new Map(departamentos.map(d => [d.id, d.name]))
  const areaDe = new Map(areas.map(a => [a.id, `${llave(departamentoDe.get(a.department_id))}|${llave(a.name)}`]))
  const viajesPorTurno = new Map<string, Map<number, string>>()
  for (const viaje of viajes) {
    const dias = viajesPorTurno.get(viaje.turno) ?? new Map<number, string>()
    dias.set(viaje.dia, viaje.turno_camion)
    viajesPorTurno.set(viaje.turno, dias)
  }

  const catalogo: CatalogoRutas = {
    rutas: rutas.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es")).map(ruta => ({
      id: ruta.id,
      nombre: ruta.nombre,
      capacidades: Object.fromEntries(capacidades.filter(c => c.ruta_id === ruta.id).map(c => [c.turno, c.capacidad])),
      itinerario: paradas.filter(p => p.ruta_id === ruta.id).sort((a, b) => a.orden - b.orden)
        .map(({ orden, colonia, referencia, horarios }) => ({ orden, colonia, referencia, horarios })),
    })),
    claves: new Map(claves.map(c => [c.clave, { turno: c.turno, dias: c.dias }])),
    diasPorArea: new Map(diasArea.flatMap(d => {
      const area = areaDe.get(d.area_id)
      return area ? [[`${d.turno}|${area}`, d.dias] as const] : []
    })),
    viajes: viajesPorTurno,
  }

  return {
    catalogo,
    empleados: empleados.filter(e => e.numero).map(e => ({
      numero: e.numero!.trim(), nombre: e.nombre, departamento: e.departamento, area: e.area, puesto: e.puesto,
      turnoPlantilla: e.turno, ruta: e.ruta, parada: e.parada, colonia: e.colonia, clave_horario: e.clave_horario,
    })),
  }
}

/** Empleados que ingresaron desde `desde` (incluye ingresos con fecha futura), por fecha. */
/** Ingresos desde la fecha, con el locker de cada uno (sin permiso para ver lockers, llegan sin locker). */
export async function cargarIngresos(desde: string): Promise<EmpleadoIngreso[]> {
  const [empleados, lockers] = await Promise.all([
    fetchAllRows<EmpleadoIngreso & { id: string }>((from, to) => supabase.from("employees").select(`id, ${COLUMNAS_INGRESO}`)
      .gte("fecha_ingreso", desde).order("fecha_ingreso").order("nombre").range(from, to)),
    // Todos los ocupados (son pocos cientos): una lista de ids en la URL podría pasarse del largo.
    fetchAllRows<{ numero: string; employee_id: string }>((from, to) => supabase.from("lockers").select("numero, employee_id")
      .not("employee_id", "is", null).range(from, to)),
  ])
  const lockerDe = new Map(lockers.map(l => [l.employee_id, l.numero]))
  return empleados.map(({ id, ...empleado }) => ({ ...empleado, locker: lockerDe.get(id) ?? null }))
}

