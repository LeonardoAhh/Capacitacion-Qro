import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { invalidarCatalogoOrganizacional } from "./organizacion-base"
import { leerPlantillaOcupada, llave, sinNivel, type PlantillaOcupada } from "./plantilla-autorizada"

/**
 * Altas, cambios y bajas de los catálogos de la organización (página Catálogos, solo dev).
 * Cada función devuelve { success, error } como las de useCapacitacion y, si guardó, invalida la
 * copia compartida para que las demás pantallas vuelvan a leer.
 */

export type Resultado = { success: true } | { success: false; error: string }

/** Persona ligada por número (está en Plantilla) o por nombre (otra planta); nunca ambos. */
export type Persona = { numero_empleado: string; nombre: null } | { numero_empleado: null; nombre: string }

export interface AreaAdmin { id: string; name: string }
export interface JefeAdmin { id: string; numero_empleado: string | null; nombre: string }
export interface DepartamentoAdmin {
  id: string
  name: string
  areas: AreaAdmin[]
  jefes: JefeAdmin[]
}
export interface EvaluadorAdmin { id: string; numero_empleado: string | null; nombre: string; puesto: string | null }
export interface GrupoAdmin {
  id: string
  name: string
  /** null = grupo general: evalúa a todos los departamentos. */
  department_id: string | null
  orden: number
  evaluadores: EvaluadorAdmin[]
}
export interface CatalogoAdmin { departamentos: DepartamentoAdmin[]; grupos: GrupoAdmin[] }

type FilaPersona = { id: string; numero_empleado: string | null; nombre: string | null }

const mayusculas = (texto: string) => texto.trim().toLocaleUpperCase("es-MX")

/** Mensaje claro para los errores conocidos de la base; si no, el genérico. */
function fallo(error: unknown, generico: string, repetido = "Ya existe uno con ese nombre"): Resultado {
  const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: string }).code : undefined
  if (code === "23505") return { success: false, error: repetido }
  return { success: false, error: describeSupabaseError(error, generico) }
}

/** Ejecuta una escritura; si sale bien, avisa a las pantallas abiertas. */
async function escribir(
  accion: () => PromiseLike<{ error: unknown }>,
  generico: string,
  repetido?: string,
): Promise<Resultado> {
  try {
    const { error } = await accion()
    if (error) return fallo(error, generico, repetido)
    invalidarCatalogoOrganizacional()
    return { success: true }
  } catch (err) {
    return fallo(err, generico, repetido)
  }
}

async function nombresDeEmpleados(numeros: string[]): Promise<Map<string, string>> {
  const nombres = new Map<string, string>()
  if (numeros.length === 0) return nombres
  const { data, error } = await supabase.from("employees").select("numero, nombre").in("numero", numeros)
  if (error) throw error
  for (const fila of (data ?? []) as { numero: string; nombre: string }[]) nombres.set(fila.numero, fila.nombre)
  return nombres
}

/** Todo el catálogo con sus ids, incluidos los departamentos sin jefe y los grupos vacíos. */
export async function cargarCatalogoAdmin(): Promise<CatalogoAdmin> {
  const [departamentos, areas, jefes, grupos, evaluadores] = await Promise.all([
    fetchAllRows<{ id: string; name: string }>("departments", "id, name"),
    fetchAllRows<AreaAdmin & { department_id: string }>("areas", "id, name, department_id"),
    fetchAllRows<FilaPersona & { department_id: string }>("department_heads", "id, department_id, numero_empleado, nombre"),
    fetchAllRows<Omit<GrupoAdmin, "evaluadores">>("evaluator_groups", "id, name, department_id, orden"),
    fetchAllRows<FilaPersona & { group_id: string; puesto: string | null }>("evaluators", "id, group_id, numero_empleado, nombre, puesto"),
  ])
  const numeros = [...new Set([...jefes, ...evaluadores].flatMap(fila => fila.numero_empleado ? [fila.numero_empleado] : []))]
  const nombres = await nombresDeEmpleados(numeros)
  // Ligado por número: el nombre que tiene hoy en Plantilla (o el número si ya no está).
  const nombreDe = (fila: FilaPersona) => fila.numero_empleado
    ? nombres.get(fila.numero_empleado) ?? `#${fila.numero_empleado}`
    : fila.nombre ?? ""
  const porNombre = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "es")
  const porPersona = <T extends { nombre: string }>(a: T, b: T) => a.nombre.localeCompare(b.nombre, "es")

  return {
    departamentos: departamentos.sort(porNombre).map(departamento => ({
      ...departamento,
      areas: areas.filter(area => area.department_id === departamento.id).map(({ id, name }) => ({ id, name })).sort(porNombre),
      jefes: jefes.filter(jefe => jefe.department_id === departamento.id)
        .map(jefe => ({ id: jefe.id, numero_empleado: jefe.numero_empleado, nombre: nombreDe(jefe) })).sort(porPersona),
    })),
    grupos: grupos.sort((a, b) => a.orden - b.orden || porNombre(a, b)).map(grupo => ({
      ...grupo,
      evaluadores: evaluadores.filter(evaluador => evaluador.group_id === grupo.id)
        .map(evaluador => ({ id: evaluador.id, numero_empleado: evaluador.numero_empleado, nombre: nombreDe(evaluador), puesto: evaluador.puesto }))
        .sort(porPersona),
    })),
  }
}

// ─── Departamentos ───────────────────────────────────────────────

export function crearDepartamento(nombre: string): Promise<Resultado> {
  return escribir(() => supabase.from("departments").insert({ name: mayusculas(nombre) }),
    "No se pudo crear el departamento", "Ya existe un departamento con ese nombre")
}

/** Renombra en cascada: empleados, nuevo ingreso, exámenes, cuentas y hallazgos pasan al nombre nuevo. */
export function renombrarDepartamento(id: string, nombre: string): Promise<Resultado> {
  return escribir(() => supabase.rpc("renombrar_departamento", { p_id: id, p_nombre: nombre }),
    "No se pudo renombrar el departamento", "Ya existe un departamento con ese nombre")
}

/**
 * Elimina un departamento con sus áreas y jefes. No se puede si algún empleado lo tiene, si tiene
 * puestos (se borrarían con él) o si un grupo de evaluadores lo evalúa.
 */
export async function eliminarDepartamento(departamento: { id: string; name: string }): Promise<Resultado> {
  try {
    const [empleados, puestos] = await Promise.all([
      supabase.from("employees").select("id", { count: "exact", head: true }).eq("departamento", departamento.name),
      supabase.from("positions").select("id", { count: "exact", head: true }).eq("department_id", departamento.id),
    ])
    const error = empleados.error ?? puestos.error
    if (error) return fallo(error, "No se pudo eliminar el departamento")
    if (empleados.count) {
      return { success: false, error: `${empleados.count === 1 ? "Un empleado tiene" : `${empleados.count} empleados tienen`} este departamento. Cámbialos antes de eliminarlo.` }
    }
    if (puestos.count) {
      return { success: false, error: `Tiene ${puestos.count === 1 ? "un puesto" : `${puestos.count} puestos`}. Muévelos a otro departamento o elimínalos en Plantilla › Puestos.` }
    }
  } catch (err) {
    return fallo(err, "No se pudo eliminar el departamento")
  }
  return escribir(async () => {
    const { error } = await supabase.from("departments").delete().eq("id", departamento.id)
    // evaluator_groups lo referencia con ON DELETE RESTRICT.
    if (error?.code === "23503") {
      return { error: new Error("Un grupo de evaluadores evalúa a este departamento. Cámbialo en Evaluadores antes de eliminarlo.") }
    }
    return { error }
  }, "No se pudo eliminar el departamento")
}

// ─── Áreas ───────────────────────────────────────────────────────

export function crearArea(departamentoId: string, nombre: string): Promise<Resultado> {
  return escribir(() => supabase.from("areas").insert({ department_id: departamentoId, name: mayusculas(nombre) }),
    "No se pudo agregar el área", "El departamento ya tiene un área con ese nombre")
}

/** Renombra en cascada: los empleados del departamento con esa área pasan al nombre nuevo. */
export function renombrarArea(id: string, nombre: string): Promise<Resultado> {
  return escribir(() => supabase.rpc("renombrar_area", { p_id: id, p_nombre: nombre }),
    "No se pudo renombrar el área", "El departamento ya tiene un área con ese nombre")
}

/** Elimina un área que ningún empleado del departamento tiene. */
export async function eliminarArea(area: AreaAdmin, departamento: string): Promise<Resultado> {
  const { count, error } = await supabase.from("employees").select("id", { count: "exact", head: true })
    .eq("departamento", departamento).eq("area", area.name)
  if (error) return fallo(error, "No se pudo eliminar el área")
  if (count) return { success: false, error: `${count === 1 ? "Un empleado tiene" : `${count} empleados tienen`} esta área. Cámbialos antes de eliminarla.` }
  return escribir(() => supabase.from("areas").delete().eq("id", area.id), "No se pudo eliminar el área")
}

// ─── Jefes ───────────────────────────────────────────────────────

export function agregarJefe(departamentoId: string, persona: Persona): Promise<Resultado> {
  return escribir(() => supabase.from("department_heads").insert({ department_id: departamentoId, ...persona }),
    "No se pudo agregar al jefe", "Ya es jefe de este departamento")
}

export function quitarJefe(id: string): Promise<Resultado> {
  return escribir(() => supabase.from("department_heads").delete().eq("id", id), "No se pudo quitar al jefe")
}

// ─── Grupos de evaluadores ───────────────────────────────────────

/** Crea un grupo al final de la lista. */
export function crearGrupo(nombre: string, departamentoId: string | null, orden: number): Promise<Resultado> {
  return escribir(() => supabase.from("evaluator_groups").insert({ name: nombre.trim(), department_id: departamentoId, orden }),
    "No se pudo crear el grupo", "Ya existe un grupo con ese nombre")
}

export function actualizarGrupo(id: string, cambios: { name: string; department_id: string | null }): Promise<Resultado> {
  return escribir(() => supabase.from("evaluator_groups").update({ name: cambios.name.trim(), department_id: cambios.department_id }).eq("id", id),
    "No se pudo guardar el grupo", "Ya existe un grupo con ese nombre")
}

/** Elimina el grupo con sus evaluadores. Las evaluaciones ya hechas conservan el nombre del evaluador. */
export function eliminarGrupo(id: string): Promise<Resultado> {
  return escribir(() => supabase.from("evaluator_groups").delete().eq("id", id), "No se pudo eliminar el grupo")
}

// ─── Evaluadores ─────────────────────────────────────────────────

export function agregarEvaluador(grupoId: string, persona: Persona, puesto: string | null): Promise<Resultado> {
  return escribir(() => supabase.from("evaluators").insert({ group_id: grupoId, ...persona, puesto: puesto ? mayusculas(puesto) : null }),
    "No se pudo agregar al evaluador", "Ya está en este grupo")
}

/** Puesto con el que firma; se copia a las evaluaciones nuevas, no a las ya hechas. */
export function actualizarPuestoEvaluador(id: string, puesto: string): Promise<Resultado> {
  return escribir(() => supabase.from("evaluators").update({ puesto: puesto.trim() ? mayusculas(puesto) : null }).eq("id", id),
    "No se pudo guardar el puesto del evaluador")
}

export function quitarEvaluador(id: string): Promise<Resultado> {
  return escribir(() => supabase.from("evaluators").delete().eq("id", id), "No se pudo quitar al evaluador")
}

// ─── Plantilla autorizada ────────────────────────────────────────

/** Puesto sin nivel ("OPERADOR DE MÁQUINA" para A, B, C y D), por departamento. */
export interface PuestoBase { department_id: string; name: string }
export type PlantillaAdmin = PlantillaOcupada

/** Renglones de plantilla autorizada con cuántos empleados ocupan hoy cada puesto en su área. */
export async function cargarPlantillaAutorizada(): Promise<{ filas: PlantillaAdmin[]; puestos: PuestoBase[] }> {
  const [filas, puestos] = await Promise.all([
    leerPlantillaOcupada((tabla, columnas) => fetchAllRows(tabla, columnas)),
    fetchAllRows<{ name: string; department_id: string }>("positions", "name, department_id"),
  ])
  const bases = new Map<string, PuestoBase>()
  for (const puesto of puestos) {
    const name = sinNivel(puesto.name)
    bases.set(`${puesto.department_id}|${llave(name)}`, { department_id: puesto.department_id, name })
  }

  return {
    puestos: [...bases.values()].sort((a, b) => a.name.localeCompare(b.name, "es")),
    filas: filas.sort((a, b) => a.puesto.localeCompare(b.puesto, "es") || a.area.name.localeCompare(b.area.name, "es") || a.departamento.localeCompare(b.departamento, "es")),
  }
}

export function agregarPlantilla(areaId: string, puesto: string, cantidades: { autorizados: number; respaldo: number }): Promise<Resultado> {
  return escribir(() => supabase.from("plantilla_autorizada").insert({ area_id: areaId, puesto, ...cantidades }),
    "No se pudo agregar el puesto", "Ese puesto ya está en el área")
}

export function actualizarPlantilla(id: string, cantidades: { autorizados: number; respaldo: number }): Promise<Resultado> {
  return escribir(() => supabase.from("plantilla_autorizada").update(cantidades).eq("id", id), "No se pudo guardar la cantidad")
}

/** Quita el puesto de la plantilla del área; el puesto sigue en el catálogo. */
export function quitarPlantilla(id: string): Promise<Resultado> {
  return escribir(() => supabase.from("plantilla_autorizada").delete().eq("id", id), "No se pudo quitar el puesto")
}
