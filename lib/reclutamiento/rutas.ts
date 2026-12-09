/**
 * Rutas de transporte (Reclutamiento): qué días viaja cada empleado y ocupación por turno contra la
 * capacidad del camión. La ruta de cada empleado se captura en Plantilla. Sin React ni Supabase: los
 * catálogos llegan de la base (lib/reclutamiento/rutas-datos.ts).
 */

/** Días de la semana como Date.getDay(): 0 = domingo. Se muestran de lunes a domingo. */
export const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0] as const
export const NOMBRE_DIA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
/** Valor de ruta para quien no usa transporte. */
export const SIN_TRANSPORTE = "N/A"

export interface ParadaItinerario {
  orden: number
  colonia: string
  referencia: string
  /** Hora por turno ("04:40"); null o ausente = ese turno no pasa. */
  horarios: Record<string, string | null>
}

export interface Ruta {
  id: string
  nombre: string
  /** Asientos por turno. */
  capacidades: Record<string, number>
  itinerario: ParadaItinerario[]
}

export interface CatalogoRutas {
  rutas: Ruta[]
  /** Clave de horario → turno y días que trabaja. */
  claves: Map<string, { turno: string; dias: number[] }>
  /** Excepciones: turno en un área (llave sin acentos "DEPARTAMENTO|ÁREA") trabaja otros días. */
  diasPorArea: Map<string, number[]>
  /** Turno sin camión propio → día → turno del camión en que viaja. */
  viajes: Map<string, Map<number, string>>
}

export interface EmpleadoRuta {
  numero: string
  nombre: string
  departamento: string | null
  area: string | null
  puesto: string | null
  /** Turno de Plantilla; se usa si la clave de horario no está en el catálogo. */
  turnoPlantilla: string | null
  ruta: string
  parada: string | null
  colonia: string | null
  clave_horario: string | null
}

export const llave = (texto: string | null | undefined) =>
  (texto ?? "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleUpperCase("es-MX")

/** Mismo criterio que la base: sin espacios dobles ni diferencias de mayúsculas. */
export const mismaRuta = (a: string | null | undefined, b: string) =>
  (a ?? "").replace(/\s+/g, " ").trim().toUpperCase() === b.replace(/\s+/g, " ").trim().toUpperCase()

export function turnoDe(empleado: Pick<EmpleadoRuta, "clave_horario" | "turnoPlantilla">, catalogo: Pick<CatalogoRutas, "claves">): string {
  const clave = empleado.clave_horario ?? empleado.turnoPlantilla ?? ""
  return catalogo.claves.get(clave)?.turno ?? empleado.turnoPlantilla ?? clave
}

/** Días que trabaja: primero la excepción de su área para su turno, luego su clave de horario. */
function diasDe(empleado: EmpleadoRuta, catalogo: CatalogoRutas): number[] {
  const turno = turnoDe(empleado, catalogo)
  const porArea = catalogo.diasPorArea.get(`${turno}|${llave(empleado.departamento)}|${llave(empleado.area)}`)
  if (porArea) return porArea
  return catalogo.claves.get(empleado.clave_horario ?? empleado.turnoPlantilla ?? "")?.dias ?? []
}

/** Asientos de un turno; sin capacidad propia, el camión más chico de los que usa. */
function capacidadDe(ruta: Ruta, turno: string, catalogo: CatalogoRutas): number | null {
  if (ruta.capacidades[turno] !== undefined) return ruta.capacidades[turno]
  const camiones = [...new Set(catalogo.viajes.get(turno)?.values() ?? [])]
    .map(camion => ruta.capacidades[camion]).filter((c): c is number => c !== undefined)
  return camiones.length ? Math.min(...camiones) : null
}

const porTurno = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true })

export interface TurnoRuta {
  turno: string
  empleados: number
  capacidad: number | null
}

/** Ocupación por turno de una ruta. */
export function turnosDeRuta(ruta: Ruta, empleados: EmpleadoRuta[], catalogo: CatalogoRutas): TurnoRuta[] {
  const cuenta = new Map<string, number>()
  for (const empleado of empleados) {
    const turno = turnoDe(empleado, catalogo)
    cuenta.set(turno, (cuenta.get(turno) ?? 0) + 1)
  }
  return [...cuenta].sort(([a], [b]) => porTurno(a, b))
    .map(([turno, total]) => ({ turno, empleados: total, capacidad: capacidadDe(ruta, turno, catalogo) }))
}

/** Empleados que viajan un día (0 = domingo). */
export const empleadosDelDia = (empleados: EmpleadoRuta[], dia: number, catalogo: CatalogoRutas) =>
  empleados.filter(empleado => diasDe(empleado, catalogo).includes(dia))

interface ViajeDelDia {
  /** Turno del camión. */
  camion: string
  capacidad: number | null
  /** Turnos que viajan en ese camión ese día con cuántos empleados. */
  turnos: { turno: string; empleados: number }[]
}

/** Camiones de un día: cada turno va en el suyo, salvo los que viajan con otro ese día. */
export function viajesDelDia(ruta: Ruta, delDia: EmpleadoRuta[], dia: number, catalogo: CatalogoRutas): ViajeDelDia[] {
  const viajes = new Map<string, Map<string, number>>()
  for (const empleado of delDia) {
    const turno = turnoDe(empleado, catalogo)
    const camion = catalogo.viajes.get(turno)?.get(dia) ?? turno
    const turnos = viajes.get(camion) ?? new Map<string, number>()
    turnos.set(turno, (turnos.get(turno) ?? 0) + 1)
    viajes.set(camion, turnos)
  }
  return [...viajes].sort(([a], [b]) => porTurno(a, b)).map(([camion, turnos]) => ({
    camion,
    capacidad: ruta.capacidades[camion] ?? null,
    turnos: [...turnos].sort(([a], [b]) => porTurno(a, b)).map(([turno, empleados]) => ({ turno, empleados })),
  }))
}
