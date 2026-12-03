import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { clavePuesto } from "@/lib/catalogos/organizacion"
import type { TipoDesempeno } from "@/lib/catalogos/desempeno"
import type { Objetivo } from "@/lib/types/desempeno"

/**
 * Catálogo de objetivos SMART por puesto y año leído de Supabase (`position_objectives`).
 * Comparte el mismo patrón de caché por sesión e invalidación que `lib/catalogos/organizacion-base.ts`.
 */

export interface ObjetivoPuesto {
  id: string
  position_id: string
  anio: number
  numero: number
  descripcion: string
  resultado: string
}

export interface PuestoObjetivoMeta {
  id: string
  name: string
  department_id: string
  department_name: string
  tipo_desempeno: TipoDesempeno | null
}

export interface CatalogoObjetivos {
  puestos: PuestoObjetivoMeta[]
  /** position_id -> anio -> objetivos ordenados por numero */
  porPuestoId: Record<string, Record<number, ObjetivoPuesto[]>>
  /** clavePuesto(name) -> position_id */
  puestoIdPorClave: Record<string, string>
  /** Años presentes en la base, ordenados ascendentemente */
  anios: number[]
}

export const CATALOGO_OBJETIVOS_VACIO: CatalogoObjetivos = {
  puestos: [],
  porPuestoId: {},
  puestoIdPorClave: {},
  anios: [],
}

export const CATALOGO_OBJETIVOS_EVENT = "catalogo-objetivos:cambio"

export interface ResolucionObjetivos {
  objetivos: Objetivo[]
  filas: ObjetivoPuesto[]
  anioFuente: number | null
  heredado: boolean
  positionId: string | null
}

/** Extrae el año de un periodo de desempeño (p. ej. "DIC-MAY 2027" -> 2027). */
export function anioDePeriodo(periodo: string | null | undefined, respaldo = new Date().getFullYear()): number {
  if (!periodo) return respaldo
  const match = periodo.match(/\b(20\d{2})\b/)
  return match ? Number(match[1]) : respaldo
}

function filaAObjetivo(fila: ObjetivoPuesto): Objetivo {
  return {
    numero: fila.numero,
    descripcion: fila.descripcion,
    resultado: fila.resultado,
    porcentaje: "N/A",
    comentarios: "",
  }
}

/**
 * Resuelve los objetivos de un puesto (por id o por nombre) para un año dado.
 * Si el puesto aún no tiene objetivos propios para `anio`, hereda automáticamente
 * los del año anterior más reciente que sí tenga registros.
 */
export function resolverObjetivosDePuestoId(
  catalogo: CatalogoObjetivos,
  positionId: string | null,
  anio: number,
): ResolucionObjetivos {
  if (!positionId) {
    return { objetivos: [], filas: [], anioFuente: null, heredado: false, positionId: null }
  }
  const porAnio = catalogo.porPuestoId[positionId]
  if (!porAnio) {
    return { objetivos: [], filas: [], anioFuente: null, heredado: false, positionId }
  }
  const propios = porAnio[anio]
  if (propios && propios.length > 0) {
    return {
      objetivos: propios.map(filaAObjetivo),
      filas: propios,
      anioFuente: anio,
      heredado: false,
      positionId,
    }
  }
  const aniosAnteriores = Object.keys(porAnio)
    .map(Number)
    .filter(y => y < anio && (porAnio[y]?.length ?? 0) > 0)
    .sort((a, b) => b - a)
  if (aniosAnteriores.length > 0) {
    const anioFuente = aniosAnteriores[0]
    const filas = porAnio[anioFuente]
    return {
      objetivos: filas.map(filaAObjetivo),
      filas,
      anioFuente,
      heredado: true,
      positionId,
    }
  }
  return { objetivos: [], filas: [], anioFuente: null, heredado: false, positionId }
}

/** Resuelve los objetivos buscando el puesto por nombre normalizado (para evaluaciones). */
export function resolverObjetivosPorNombre(
  catalogo: CatalogoObjetivos,
  puestoNombre: string,
  anio: number,
): ResolucionObjetivos {
  const positionId = catalogo.puestoIdPorClave[clavePuesto(puestoNombre)] ?? null
  return resolverObjetivosDePuestoId(catalogo, positionId, anio)
}

/** Quita el sufijo de nivel final (" A", " B", " C", " D", " E") para agrupar puestos hermanos. */
function baseSinNivel(nombre: string): string | null {
  const clave = clavePuesto(nombre)
  const match = clave.match(/^(.+)\s+[A-E]$/)
  return match ? match[1] : null
}

/** Otros niveles (A/B/C/D/E) del mismo puesto dentro del mismo departamento. */
export function puestosHermanos(
  puestos: readonly PuestoObjetivoMeta[],
  actual: PuestoObjetivoMeta,
): PuestoObjetivoMeta[] {
  const base = baseSinNivel(actual.name)
  if (!base) return []
  return puestos
    .filter(p => p.id !== actual.id && p.department_id === actual.department_id && baseSinNivel(p.name) === base)
    .sort((a, b) => a.name.localeCompare(b.name, "es"))
}

type FilaDepto = { id: string; name: string }
type FilaPuesto = { id: string; name: string; department_id: string; tipo_desempeno: TipoDesempeno | null }

async function descargar(): Promise<CatalogoObjetivos> {
  const [departamentos, puestosRaw, objetivosRaw] = await Promise.all([
    fetchAllRows<FilaDepto>((from, to) => supabase
      .from("departments")
      .select("id, name")
      .eq("activo", true)
      .order("name")
      .range(from, to)),
    fetchAllRows<FilaPuesto>((from, to) => supabase
      .from("positions")
      .select("id, name, department_id, tipo_desempeno")
      .eq("activo", true)
      .order("name")
      .range(from, to)),
    fetchAllRows<ObjetivoPuesto>((from, to) => supabase
      .from("position_objectives")
      .select("id, position_id, anio, numero, descripcion, resultado")
      .order("anio", { ascending: true })
      .order("numero", { ascending: true })
      .range(from, to)),
  ])

  const nombreDepto = new Map(departamentos.map(d => [d.id, d.name]))
  const puestos: PuestoObjetivoMeta[] = []
  const puestoIdPorClave: Record<string, string> = {}

  for (const p of puestosRaw) {
    const deptName = nombreDepto.get(p.department_id)
    if (!deptName) continue
    puestos.push({
      id: p.id,
      name: p.name,
      department_id: p.department_id,
      department_name: deptName,
      tipo_desempeno: p.tipo_desempeno,
    })
    const clave = clavePuesto(p.name)
    if (!(clave in puestoIdPorClave)) puestoIdPorClave[clave] = p.id
  }

  puestos.sort((a, b) =>
    a.department_name.localeCompare(b.department_name, "es") || a.name.localeCompare(b.name, "es"),
  )

  const porPuestoId: Record<string, Record<number, ObjetivoPuesto[]>> = {}
  const aniosSet = new Set<number>()

  for (const obj of objetivosRaw) {
    aniosSet.add(obj.anio)
    const porAnio = (porPuestoId[obj.position_id] ??= {})
    const lista = (porAnio[obj.anio] ??= [])
    lista.push(obj)
  }

  for (const porAnio of Object.values(porPuestoId)) {
    for (const lista of Object.values(porAnio)) {
      lista.sort((a, b) => a.numero - b.numero)
    }
  }

  return {
    puestos,
    porPuestoId,
    puestoIdPorClave,
    anios: Array.from(aniosSet).sort((a, b) => a - b),
  }
}

const VIGENCIA_MS = 5 * 60_000
let enCache: CatalogoObjetivos | null = null
let guardadoEn = 0
let enCurso: Promise<CatalogoObjetivos> | null = null

export function catalogoObjetivosEnCache(): CatalogoObjetivos | null {
  return enCache && Date.now() - guardadoEn < VIGENCIA_MS ? enCache : null
}

export function cargarCatalogoObjetivos(forzar = false): Promise<CatalogoObjetivos> {
  const vigente = forzar ? null : catalogoObjetivosEnCache()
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

export function invalidarCatalogoObjetivos(): void {
  enCache = null
  guardadoEn = 0
  enCurso = null
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CATALOGO_OBJETIVOS_EVENT))
}

// ─── Escritura (dev, admin y analista) ─────────────────────────────────────

export async function crearObjetivoPuesto(input: {
  position_id: string
  anio: number
  descripcion: string
  resultado: string
}): Promise<ObjetivoPuesto> {
  const descripcion = input.descripcion.trim()
  const resultado = input.resultado.trim() || "100%"
  if (!descripcion) throw new Error("Escribe la descripción del objetivo.")

  const { data: existentes, error: readError } = await supabase
    .from("position_objectives")
    .select("numero")
    .eq("position_id", input.position_id)
    .eq("anio", input.anio)
    .order("numero", { ascending: false })
    .limit(1)
  if (readError) throw readError

  const siguiente = ((existentes?.[0] as { numero: number } | undefined)?.numero ?? 0) + 1
  const { data, error } = await supabase
    .from("position_objectives")
    .insert({
      position_id: input.position_id,
      anio: input.anio,
      numero: siguiente,
      descripcion,
      resultado,
    })
    .select("id, position_id, anio, numero, descripcion, resultado")
    .single()
  if (error) throw error

  invalidarCatalogoObjetivos()
  return data as ObjetivoPuesto
}

export async function actualizarObjetivoPuesto(
  id: string,
  patch: { descripcion: string; resultado: string },
): Promise<void> {
  const descripcion = patch.descripcion.trim()
  const resultado = patch.resultado.trim() || "100%"
  if (!descripcion) throw new Error("Escribe la descripción del objetivo.")

  const { error } = await supabase
    .from("position_objectives")
    .update({ descripcion, resultado })
    .eq("id", id)
  if (error) throw error

  invalidarCatalogoObjetivos()
}

export async function eliminarObjetivoPuesto(positionId: string, anio: number, id: string): Promise<void> {
  const { error: delError } = await supabase
    .from("position_objectives")
    .delete()
    .eq("id", id)
  if (delError) throw delError

  // Recompacta la numeración 1..N en orden ascendente (sin colisionar con el índice único).
  const { data: restantes, error: listError } = await supabase
    .from("position_objectives")
    .select("id, numero")
    .eq("position_id", positionId)
    .eq("anio", anio)
    .order("numero", { ascending: true })
  if (listError) throw listError

  const filas = (restantes ?? []) as { id: string; numero: number }[]
  for (let i = 0; i < filas.length; i++) {
    const deseado = i + 1
    if (filas[i].numero !== deseado) {
      const { error: updError } = await supabase
        .from("position_objectives")
        .update({ numero: deseado })
        .eq("id", filas[i].id)
      if (updError) throw updError
    }
  }

  invalidarCatalogoObjetivos()
}

export async function reordenarObjetivoPuesto(
  positionId: string,
  anio: number,
  id: string,
  direccion: "arriba" | "abajo",
): Promise<void> {
  const { data, error } = await supabase
    .from("position_objectives")
    .select("id, numero")
    .eq("position_id", positionId)
    .eq("anio", anio)
    .order("numero", { ascending: true })
  if (error) throw error

  const filas = (data ?? []) as { id: string; numero: number }[]
  const index = filas.findIndex(f => f.id === id)
  const destino = direccion === "arriba" ? index - 1 : index + 1
  if (index < 0 || destino < 0 || destino >= filas.length) return

  const a = filas[index]
  const b = filas[destino]
  const temporal = (filas[filas.length - 1]?.numero ?? 0) + 1000

  const step1 = await supabase.from("position_objectives").update({ numero: temporal }).eq("id", a.id)
  if (step1.error) throw step1.error
  const step2 = await supabase.from("position_objectives").update({ numero: a.numero }).eq("id", b.id)
  if (step2.error) throw step2.error
  const step3 = await supabase.from("position_objectives").update({ numero: b.numero }).eq("id", a.id)
  if (step3.error) throw step3.error

  invalidarCatalogoObjetivos()
}

/** Copia los objetivos de un puesto desde `anioOrigen` hacia `anioDestino` (solo si el destino está vacío). */
export async function copiarObjetivosDeAnio(
  positionId: string,
  anioOrigen: number,
  anioDestino: number,
): Promise<number> {
  const { data: origen, error: readError } = await supabase
    .from("position_objectives")
    .select("numero, descripcion, resultado")
    .eq("position_id", positionId)
    .eq("anio", anioOrigen)
    .order("numero", { ascending: true })
  if (readError) throw readError

  const filas = (origen ?? []) as { numero: number; descripcion: string; resultado: string }[]
  if (filas.length === 0) return 0

  const payload = filas.map((f, index) => ({
    position_id: positionId,
    anio: anioDestino,
    numero: index + 1,
    descripcion: f.descripcion,
    resultado: f.resultado,
  }))

  const { error: insertError } = await supabase
    .from("position_objectives")
    .upsert(payload, { onConflict: "position_id,anio,numero", ignoreDuplicates: true })
  if (insertError) throw insertError

  invalidarCatalogoObjetivos()
  return payload.length
}

/** Copia masivamente los objetivos de `anioOrigen` a `anioDestino` para los puestos que aún no tienen `anioDestino`. */
export async function prepararAnioMasivo(
  anioOrigen: number,
  anioDestino: number,
): Promise<{ puestosCopiados: number; objetivosCopiados: number }> {
  if (anioOrigen === anioDestino) return { puestosCopiados: 0, objetivosCopiados: 0 }

  const [origen, destinoExistente] = await Promise.all([
    fetchAllRows<{ position_id: string; numero: number; descripcion: string; resultado: string }>((from, to) =>
      supabase
        .from("position_objectives")
        .select("position_id, numero, descripcion, resultado")
        .eq("anio", anioOrigen)
        .order("position_id")
        .order("numero")
        .range(from, to),
    ),
    fetchAllRows<{ position_id: string }>((from, to) =>
      supabase
        .from("position_objectives")
        .select("position_id")
        .eq("anio", anioDestino)
        .range(from, to),
    ),
  ])

  const yaTienenDestino = new Set(destinoExistente.map(r => r.position_id))
  const porCopiar = origen.filter(r => !yaTienenDestino.has(r.position_id))
  if (porCopiar.length === 0) return { puestosCopiados: 0, objetivosCopiados: 0 }

  const puestosCopiados = new Set(porCopiar.map(r => r.position_id)).size
  const CHUNK = 200
  for (let i = 0; i < porCopiar.length; i += CHUNK) {
    const bloque = porCopiar.slice(i, i + CHUNK).map(r => ({
      position_id: r.position_id,
      anio: anioDestino,
      numero: r.numero,
      descripcion: r.descripcion,
      resultado: r.resultado,
    }))
    const { error } = await supabase
      .from("position_objectives")
      .upsert(bloque, { onConflict: "position_id,anio,numero", ignoreDuplicates: true })
    if (error) throw error
  }

  invalidarCatalogoObjetivos()
  return { puestosCopiados, objetivosCopiados: porCopiar.length }
}

/** Reemplaza los objetivos del año en los puestos hermanos seleccionados con los del puesto origen. */
export async function aplicarObjetivosAHermanos(
  sourcePositionId: string,
  targetPositionIds: readonly string[],
  anio: number,
): Promise<number> {
  const destinos = targetPositionIds.filter(id => id !== sourcePositionId)
  if (destinos.length === 0) return 0

  const { data: origen, error: readError } = await supabase
    .from("position_objectives")
    .select("numero, descripcion, resultado")
    .eq("position_id", sourcePositionId)
    .eq("anio", anio)
    .order("numero", { ascending: true })
  if (readError) throw readError

  const filas = (origen ?? []) as { numero: number; descripcion: string; resultado: string }[]

  const { error: delError } = await supabase
    .from("position_objectives")
    .delete()
    .in("position_id", destinos)
    .eq("anio", anio)
  if (delError) throw delError

  if (filas.length > 0) {
    const payload = destinos.flatMap(position_id =>
      filas.map((f, index) => ({
        position_id,
        anio,
        numero: index + 1,
        descripcion: f.descripcion,
        resultado: f.resultado,
      })),
    )
    const { error: insError } = await supabase.from("position_objectives").insert(payload)
    if (insError) throw insError
  }

  invalidarCatalogoObjetivos()
  return destinos.length
}
