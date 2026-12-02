import { aISO } from "@/lib/fechas"
import { supabase } from "@/lib/supabase/client"
import { comprimirImagen, MINIATURA_CALIDAD_JPEG, MINIATURA_LADO_MAXIMO, rutaMiniatura } from "@/lib/imagen/comprimir"
import { firmarRutas } from "@/lib/storage/firmas"
import { MAX_NOTA_CAPTURA, type Captura } from "./capturas"

/** Mismo bucket que los hallazgos: al usarse, la ruta de la foto pasa tal cual al hallazgo. */
const BUCKET = "safety-findings"
/** Los nombres son únicos y nunca cambian: el navegador puede guardarlos una semana. */
const CACHE_ARCHIVO = "604800"

/** Foto pendiente en la bandeja del equipo, lista para mostrarse en la PC. */
export interface CapturaBandeja {
  id: string
  ruta: string
  url: string
  /** Miniatura para la cuadrícula; la foto completa si no tiene (fotos anteriores). */
  miniatura: string
  area: string
  nota: string
  tomadaEn: string
  tomadaPor: string
}

type FilaCaptura = {
  id: string
  photo_path: string
  department: string
  note?: string | null
  taken_at: string
  taken_by_name: string
}

/** Ya existe: la subida anterior llegó aunque la respuesta no (reintento sin duplicar). */
const yaExiste = (error: { message?: string; statusCode?: string } | null) =>
  Boolean(error && (error.statusCode === "409" || /exists|duplicate/i.test(error.message ?? "")))

/** Permite operar sin romperse si aún no se aplica la migración de safety_captures.note. */
const faltaColumnaNota = (error: { code?: string; message?: string } | null) =>
  Boolean(error && (error.code === "42703" || error.code === "PGRST204" || /column.*note|schema cache.*note/i.test(error.message ?? "")))

const limpiarNota = (nota?: string) => (nota ?? "").trim().slice(0, MAX_NOTA_CAPTURA)

/** Resuelve el id del usuario una vez por lote para evitar repetir getUser() en cada foto. */
export async function obtenerUsuarioBandeja(): Promise<string> {
  const { data: usuario, error: errorUsuario } = await supabase.auth.getUser()
  if (errorUsuario || !usuario.user) throw errorUsuario ?? new Error("Inicia sesión para subir las fotos.")
  return usuario.user.id
}

/** Sube la foto y su fila. Idempotente: el id lo genera el teléfono, así que reintentar es seguro. */
export async function subirCaptura(captura: Captura, userId?: string): Promise<void> {
  const uid = userId ?? await obtenerUsuarioBandeja()
  const ruta = `${uid}/capturas/${captura.id}.jpg`
  const { error: errorArchivo } = await supabase.storage.from(BUCKET)
    .upload(ruta, captura.foto, { contentType: "image/jpeg", upsert: false, cacheControl: CACHE_ARCHIVO })
  if (errorArchivo && !yaExiste(errorArchivo)) throw errorArchivo
  // La miniatura es un extra: si falla, la cuadrícula usa la foto completa.
  try {
    const miniatura = await comprimirImagen(captura.foto, MINIATURA_LADO_MAXIMO, MINIATURA_CALIDAD_JPEG)
    const { error: errorMiniatura } = await supabase.storage.from(BUCKET)
      .upload(rutaMiniatura(ruta), miniatura, { contentType: "image/jpeg", upsert: false, cacheControl: CACHE_ARCHIVO })
    if (errorMiniatura && !yaExiste(errorMiniatura)) console.warn("No se pudo subir la miniatura de la foto:", errorMiniatura)
  } catch (causa) {
    console.warn("No se pudo preparar la miniatura de la foto:", causa)
  }
  const base = {
    id: captura.id,
    photo_path: ruta,
    department: captura.area,
    taken_at: captura.tomadaEn,
  }
  const { error } = await supabase.from("safety_captures").upsert(
    { ...base, note: limpiarNota(captura.nota) },
    { onConflict: "id", ignoreDuplicates: true },
  )
  if (error && faltaColumnaNota(error)) {
    const fallback = await supabase.from("safety_captures").upsert(base, { onConflict: "id", ignoreDuplicates: true })
    if (fallback.error) throw fallback.error
    return
  }
  if (error) throw error
}

/** Corrige el área de una foto que ya subió (solo mientras siga pendiente en la bandeja). */
export async function cambiarAreaEnBandeja(id: string, area: string): Promise<void> {
  const { error } = await supabase.from("safety_captures").update({ department: area }).eq("id", id).eq("status", "pendiente")
  if (error) throw error
}

/** Guarda o corrige la nota corta de una foto que ya subió (solo mientras siga pendiente). */
export async function cambiarNotaEnBandeja(id: string, nota: string): Promise<void> {
  const { error } = await supabase.from("safety_captures")
    .update({ note: limpiarNota(nota) })
    .eq("id", id)
    .eq("status", "pendiente")
  if (error && !faltaColumnaNota(error)) throw error
}

/** Fotos pendientes de todo el equipo, de la más reciente a la más antigua, con URL firmada. */
/** Cuántas fotos esperan clasificación, sin traerlas ni firmar sus URLs. */
export async function contarBandeja(): Promise<number> {
  const { count, error } = await supabase.from("safety_captures")
    .select("id", { count: "exact", head: true })
    .eq("status", "pendiente")
  if (error) throw error
  return count ?? 0
}

export async function listarBandeja(): Promise<CapturaBandeja[]> {
  let { data, error } = await supabase.from("safety_captures")
    .select("id,photo_path,department,note,taken_at,taken_by_name")
    .eq("status", "pendiente")
    .order("taken_at", { ascending: false })
  if (error && faltaColumnaNota(error)) {
    const fallback = await supabase.from("safety_captures")
      .select("id,photo_path,department,taken_at,taken_by_name")
      .eq("status", "pendiente")
      .order("taken_at", { ascending: false })
    data = fallback.data as typeof data
    error = fallback.error
  }
  if (error) throw error
  const filas = (data ?? []) as FilaCaptura[]
  if (!filas.length) return []
  // Firmas reutilizadas mientras sigan vigentes: el navegador no vuelve a descargar lo que ya tiene.
  const rutas = filas.map(fila => fila.photo_path)
  const urls = await firmarRutas(BUCKET, [...rutas, ...rutas.map(rutaMiniatura)])
  return filas.map(fila => ({
    id: fila.id,
    ruta: fila.photo_path,
    url: urls.get(fila.photo_path) ?? "",
    miniatura: urls.get(rutaMiniatura(fila.photo_path)) ?? urls.get(fila.photo_path) ?? "",
    area: fila.department,
    nota: (fila.note ?? "").trim(),
    tomadaEn: fila.taken_at,
    tomadaPor: fila.taken_by_name,
  }))
}

/**
 * Descartar: borra la fila y el archivo (no se recuperan). Solo fotos aún pendientes: una ya
 * usada es evidencia de un hallazgo.
 */
export async function descartarCapturas(ids: string[]): Promise<void> {
  if (!ids.length) return
  const { data, error } = await supabase.from("safety_captures")
    .delete().in("id", ids).eq("status", "pendiente").select("photo_path")
  if (error) throw error
  const rutas = (data ?? []).map(fila => (fila as { photo_path: string }).photo_path)
  if (!rutas.length) return
  const { error: errorArchivos } = await supabase.storage.from(BUCKET).remove([...rutas, ...rutas.map(rutaMiniatura)])
  if (errorArchivos) console.error("No se pudieron borrar los archivos de las fotos descartadas.", errorArchivos)
}

/** Resumen mínimo de capturas (pendientes y usadas) para marcar días con recorrido en Indicadores. */
export interface CapturaResumen {
  /** Día local en formato AAAA-MM-DD. */
  fecha: string
  area: string
  estado: "pendiente" | "usada"
}

export async function listarResumenCapturas(): Promise<CapturaResumen[]> {
  const { data, error } = await supabase.from("safety_captures")
    .select("department,taken_at,status")
    .order("taken_at", { ascending: false })
  if (error) throw error
  return (data ?? []).map(fila => ({
    fecha: aISO(new Date(fila.taken_at as string)),
    area: fila.department as string,
    estado: fila.status === "usada" ? "usada" : "pendiente",
  }))
}

/**
 * Cierra un hallazgo con fotos del recorrido como evidencia de cumplimiento: sus rutas pasan
 * tal cual (sin copiar el archivo) y las fotos salen de la bandeja ligadas a ese hallazgo.
 */
export async function cerrarHallazgoConCapturas(findingId: string, capturas: Pick<CapturaBandeja, "id" | "ruta">[], maxEvidencias: number): Promise<void> {
  if (!capturas.length) throw new Error("Elige al menos una foto")
  const { data: actual, error: errorLectura } = await supabase.from("safety_findings")
    .select("completion_evidence_paths,status").eq("id", findingId).single()
  if (errorLectura) throw errorLectura
  if (actual.status === "Cerrado") throw new Error("Ese hallazgo ya está cerrado.")
  const existentes = actual.completion_evidence_paths as string[]
  if (existentes.length + capturas.length > maxEvidencias) {
    throw new Error(`El hallazgo ya tiene ${existentes.length} evidencias; el máximo es ${maxEvidencias}.`)
  }
  const { data, error } = await supabase.from("safety_findings")
    .update({ completion_evidence_paths: [...existentes, ...capturas.map(captura => captura.ruta)], status: "Cerrado" })
    .eq("id", findingId).select("id").single()
  if (error || !data) throw error ?? new Error("No se pudo cerrar el hallazgo")
  await marcarCapturasUsadas(capturas.map(captura => captura.id), findingId)
}

/** Las fotos pasan al hallazgo: salen de la bandeja y quedan ligadas a él. */
export async function marcarCapturasUsadas(ids: string[], findingId: string): Promise<void> {
  const { error } = await supabase.from("safety_captures")
    .update({ status: "usada", finding_id: findingId }).in("id", ids)
  if (error) throw error
}
