import { supabase } from "@/lib/supabase/client"
import type { Captura } from "./capturas"

/** Mismo bucket que los hallazgos: al usarse, la ruta de la foto pasa tal cual al hallazgo. */
const BUCKET = "safety-findings"
const URL_VIGENCIA_S = 3600

/** Foto pendiente en la bandeja del equipo, lista para mostrarse en la PC. */
export interface CapturaBandeja {
  id: string
  ruta: string
  url: string
  area: string
  tomadaEn: string
  tomadaPor: string
}

type FilaCaptura = {
  id: string
  photo_path: string
  department: string
  taken_at: string
  taken_by_name: string
}

/** Ya existe: la subida anterior llegó aunque la respuesta no (reintento sin duplicar). */
const yaExiste = (error: { message?: string; statusCode?: string } | null) =>
  Boolean(error && (error.statusCode === "409" || /exists|duplicate/i.test(error.message ?? "")))

/** Sube la foto y su fila. Idempotente: el id lo genera el teléfono, así que reintentar es seguro. */
export async function subirCaptura(captura: Captura): Promise<void> {
  const { data: usuario, error: errorUsuario } = await supabase.auth.getUser()
  if (errorUsuario || !usuario.user) throw errorUsuario ?? new Error("Inicia sesión para subir las fotos.")
  const ruta = `${usuario.user.id}/capturas/${captura.id}.jpg`
  const { error: errorArchivo } = await supabase.storage.from(BUCKET)
    .upload(ruta, captura.foto, { contentType: "image/jpeg", upsert: false })
  if (errorArchivo && !yaExiste(errorArchivo)) throw errorArchivo
  const { error } = await supabase.from("safety_captures").upsert({
    id: captura.id,
    photo_path: ruta,
    department: captura.area,
    taken_at: captura.tomadaEn,
  }, { onConflict: "id", ignoreDuplicates: true })
  if (error) throw error
}

/** Corrige el área de una foto que ya subió (solo mientras siga pendiente en la bandeja). */
export async function cambiarAreaEnBandeja(id: string, area: string): Promise<void> {
  const { error } = await supabase.from("safety_captures").update({ department: area }).eq("id", id).eq("status", "pendiente")
  if (error) throw error
}

/** Fotos pendientes de todo el equipo, de la más reciente a la más antigua, con URL firmada. */
export async function listarBandeja(): Promise<CapturaBandeja[]> {
  const { data, error } = await supabase.from("safety_captures")
    .select("id,photo_path,department,taken_at,taken_by_name")
    .eq("status", "pendiente")
    .order("taken_at", { ascending: false })
  if (error) throw error
  const filas = (data ?? []) as FilaCaptura[]
  if (!filas.length) return []
  const { data: firmadas, error: errorFirmas } = await supabase.storage.from(BUCKET)
    .createSignedUrls(filas.map(fila => fila.photo_path), URL_VIGENCIA_S)
  if (errorFirmas) throw errorFirmas
  const urls = new Map((firmadas ?? []).map(firmada => [firmada.path, firmada.signedUrl]))
  return filas.map(fila => ({
    id: fila.id,
    ruta: fila.photo_path,
    url: urls.get(fila.photo_path) ?? "",
    area: fila.department,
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
  const { error: errorArchivos } = await supabase.storage.from(BUCKET).remove(rutas)
  if (errorArchivos) console.error("No se pudieron borrar los archivos de las fotos descartadas.", errorArchivos)
}

/** Las fotos pasan al hallazgo: salen de la bandeja y quedan ligadas a él. */
export async function marcarCapturasUsadas(ids: string[], findingId: string): Promise<void> {
  const { error } = await supabase.from("safety_captures")
    .update({ status: "usada", finding_id: findingId }).in("id", ids)
  if (error) throw error
}
