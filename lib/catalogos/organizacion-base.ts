import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { clavePuesto, type CatalogoJerarquia } from "./organizacion"
import type { TipoDesempeno } from "./desempeno"

/**
 * Catálogos de la organización leídos de la base (departamentos, áreas, puestos, jefes y
 * evaluadores). Es la única fuente de estos catálogos. Solo incluye lo activo.
 */
export interface CatalogoOrganizacional {
  /** Departamento → sus áreas y puestos. */
  jerarquia: CatalogoJerarquia
  /** Departamento → nombres de sus jefes; el primero es el jefe directo. */
  jefesPorDepartamento: Record<string, string[]>
  /** Grupo → nombres de sus evaluadores, en el orden de los grupos. */
  gruposEvaluadores: Record<string, string[]>
  /** Grupo → departamento que evalúa; null = grupo general; sin entrada = su departamento está inactivo. */
  departamentoPorGrupo: Record<string, string | null>
  /** Evaluador → puesto con el que firma. */
  puestoPorEvaluador: Record<string, string>
  /** Evaluador → su número de empleado, si está ligado a Plantilla (para que nadie se evalúe a sí mismo). */
  numeroPorEvaluador: Record<string, string>
  /** Puesto (llave de clavePuesto) → tipo de evaluación guardado en el puesto. */
  tipoPorPuesto: Record<string, TipoDesempeno>
}

export const CATALOGO_VACIO: CatalogoOrganizacional = {
  jerarquia: {},
  jefesPorDepartamento: {},
  gruposEvaluadores: {},
  departamentoPorGrupo: {},
  puestoPorEvaluador: {},
  numeroPorEvaluador: {},
  tipoPorPuesto: {},
}

/** Aviso en window cuando cambia un catálogo: las pantallas abiertas lo vuelven a leer. */
export const CATALOGO_ORGANIZACIONAL_EVENT = "catalogo-organizacional:cambio"

type FilaDepartamento = { id: string; name: string }
type FilaArea = { department_id: string; name: string }
type FilaPuesto = { department_id: string; name: string; tipo_desempeno: TipoDesempeno | null }
type FilaJefe = { department_id: string; numero_empleado: string | null; nombre: string | null }
type FilaGrupo = { id: string; name: string; department_id: string | null }
type FilaEvaluador = { group_id: string; numero_empleado: string | null; nombre: string | null; puesto: string | null }

async function descargar(): Promise<CatalogoOrganizacional> {
  const [departamentos, areas, puestos, jefes, grupos, evaluadores] = await Promise.all([
    fetchAllRows<FilaDepartamento>((from, to) => supabase.from("departments")
      .select("id, name").eq("activo", true).order("name").range(from, to)),
    fetchAllRows<FilaArea>((from, to) => supabase.from("areas")
      .select("department_id, name").eq("activo", true).order("name").range(from, to)),
    fetchAllRows<FilaPuesto>((from, to) => supabase.from("positions")
      .select("department_id, name, tipo_desempeno").eq("activo", true).order("name").range(from, to)),
    fetchAllRows<FilaJefe>("department_heads", "department_id, numero_empleado, nombre"),
    fetchAllRows<FilaGrupo>((from, to) => supabase.from("evaluator_groups")
      .select("id, name, department_id").order("orden").order("name").range(from, to)),
    fetchAllRows<FilaEvaluador>((from, to) => supabase.from("evaluators")
      .select("group_id, numero_empleado, nombre, puesto").eq("activo", true).order("created_at").range(from, to)),
  ])

  // Jefes y evaluadores ligados por número muestran el nombre que tiene hoy en Plantilla;
  // los de otra planta traen su nombre guardado.
  // Por función y no leyendo employees: una cuenta de evaluador solo ve en Plantilla a quienes
  // tiene asignados y, sin el nombre, sus evaluadores desaparecían de la lista.
  const ligados = [...jefes, ...evaluadores].some(fila => fila.numero_empleado)
  const nombrePorNumero = new Map<string, string>()
  if (ligados) {
    const porFuncion = await supabase.rpc("catalogo_nombres_personas")
    // Sin la función (migración 202612031700 aún sin correr), lo que la cuenta alcance a ver.
    const { data, error } = porFuncion.error
      ? await supabase.from("employees").select("numero, nombre")
        .in("numero", [...new Set([...jefes, ...evaluadores].flatMap(fila => fila.numero_empleado ? [fila.numero_empleado] : []))])
      : porFuncion
    if (error) throw new Error(error.message)
    for (const empleado of (data ?? []) as { numero: string; nombre: string }[]) {
      nombrePorNumero.set(empleado.numero, empleado.nombre)
    }
  }
  const nombreDe = (fila: { numero_empleado: string | null; nombre: string | null }) =>
    fila.numero_empleado ? nombrePorNumero.get(fila.numero_empleado) ?? null : fila.nombre

  const nombreDepartamento = new Map(departamentos.map(d => [d.id, d.name]))
  const catalogo: CatalogoOrganizacional = {
    jerarquia: {},
    jefesPorDepartamento: {},
    gruposEvaluadores: {},
    departamentoPorGrupo: {},
    puestoPorEvaluador: {},
    numeroPorEvaluador: {},
    tipoPorPuesto: {},
  }

  for (const departamento of departamentos) {
    catalogo.jerarquia[departamento.name] = { areas: [], puestos: [] }
  }
  for (const area of areas) {
    const departamento = nombreDepartamento.get(area.department_id)
    if (departamento) catalogo.jerarquia[departamento].areas.push(area.name)
  }
  for (const puesto of puestos) {
    const departamento = nombreDepartamento.get(puesto.department_id)
    if (departamento) catalogo.jerarquia[departamento].puestos.push(puesto.name)
    if (puesto.tipo_desempeno) catalogo.tipoPorPuesto[clavePuesto(puesto.name)] = puesto.tipo_desempeno
  }

  for (const jefe of jefes) {
    const departamento = nombreDepartamento.get(jefe.department_id)
    const nombre = nombreDe(jefe)
    if (!departamento || !nombre) continue
    (catalogo.jefesPorDepartamento[departamento] ??= []).push(nombre)
  }

  const nombreGrupo = new Map(grupos.map(g => [g.id, g.name]))
  for (const grupo of grupos) {
    catalogo.gruposEvaluadores[grupo.name] = []
    // Un grupo de un departamento inactivo se queda sin destino (solo aparece cuando no se puede
    // filtrar); no pasa a ser general.
    const departamento = grupo.department_id ? nombreDepartamento.get(grupo.department_id) : null
    if (departamento !== undefined) catalogo.departamentoPorGrupo[grupo.name] = departamento
  }
  for (const evaluador of evaluadores) {
    const grupo = nombreGrupo.get(evaluador.group_id)
    const nombre = nombreDe(evaluador)
    if (!grupo || !nombre) continue
    catalogo.gruposEvaluadores[grupo].push(nombre)
    if (evaluador.numero_empleado) catalogo.numeroPorEvaluador[nombre] = evaluador.numero_empleado
    if (evaluador.puesto && !(nombre in catalogo.puestoPorEvaluador)) {
      catalogo.puestoPorEvaluador[nombre] = evaluador.puesto
    }
  }

  return catalogo
}

// Una copia por sesión del navegador: cambia poco y se lee en muchas pantallas.
const VIGENCIA_MS = 5 * 60_000
let enCache: CatalogoOrganizacional | null = null
let guardadoEn = 0
let enCurso: Promise<CatalogoOrganizacional> | null = null

/** Catálogo guardado, si aún está vigente. */
export function catalogoEnCache(): CatalogoOrganizacional | null {
  return enCache && Date.now() - guardadoEn < VIGENCIA_MS ? enCache : null
}

/**
 * Lee el catálogo de la base. Reutiliza la copia vigente y, si ya hay una lectura en curso,
 * espera esa misma en lugar de repetirla. `forzar` ignora la copia guardada.
 */
export function cargarCatalogoOrganizacional(forzar = false): Promise<CatalogoOrganizacional> {
  const vigente = forzar ? null : catalogoEnCache()
  if (vigente) return Promise.resolve(vigente)
  if (!forzar && enCurso) return enCurso
  const lectura = descargar()
    .then(catalogo => {
      if (enCurso === lectura) {
        enCache = catalogo
        guardadoEn = Date.now()
      }
      return catalogo
    })
    .finally(() => {
      if (enCurso === lectura) enCurso = null
    })
  enCurso = lectura
  return lectura
}

/**
 * Llamar después de crear, editar o borrar departamentos, áreas, puestos, jefes o evaluadores:
 * descarta la copia y avisa a las pantallas abiertas para que vuelvan a leer.
 */
export function invalidarCatalogoOrganizacional(): void {
  enCache = null
  guardadoEn = 0
  enCurso = null
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CATALOGO_ORGANIZACIONAL_EVENT))
}
