import { supabase } from "@/lib/supabase/client"
import type { Ausencia, EstadoAusencia, TipoAusencia } from "@/lib/reclutamiento/ausencias"

const COLUMNAS = "id, solicitante_id, solicitante_nombre, tipo, inicio, fin, solicitada_en, requiere_excepcion, estado, revisada_en, dias_descontados"

/** Aviso en window cuando cambia una solicitud: la campana vuelve a contar. */
export const AUSENCIAS_EVENT = "ausencias:cambio"
const avisarCambio = () => window.dispatchEvent(new Event(AUSENCIAS_EVENT))

/** Mensaje claro para los errores que manda la base. */
function mensaje(error: { code?: string; message: string }, generico: string): Error {
  if (error.code === "23P01") return new Error("Esas fechas se cruzan con la solicitud de otro analista. Elige otro periodo.")
  if (error.code === "42501" || error.code === "22023" || error.code === "23505") return new Error(error.message)
  return new Error(generico)
}

/** Las que la cuenta puede ver (las suyas; dev, todas), la más reciente primero. */
export async function listarAusencias(pagina: number, porPagina: number): Promise<{ filas: Ausencia[]; total: number }> {
  const desde = (pagina - 1) * porPagina
  const { data, error, count } = await supabase.from("ausencias").select(COLUMNAS, { count: "exact" })
    .order("solicitada_en", { ascending: false }).order("id", { ascending: false })
    .range(desde, desde + porPagina - 1)
  if (error) throw mensaje(error, "No se pudieron cargar las solicitudes")
  return { filas: (data ?? []) as Ausencia[], total: count ?? 0 }
}

export async function solicitarAusencia(id: string, tipo: TipoAusencia, inicio: string, fin: string) {
  const { error } = await supabase.rpc("solicitar_ausencia", { p_id: id, p_tipo: tipo, p_inicio: inicio, p_fin: fin })
  if (error) throw mensaje(error, "No se pudo enviar la solicitud")
  avisarCambio()
}

export async function revisarAusencia(id: string, estado: Exclude<EstadoAusencia, "pendiente">) {
  const { error } = await supabase.rpc("revisar_ausencia", { p_id: id, p_estado: estado })
  if (error) throw mensaje(error, estado === "autorizada" ? "No se pudo autorizar" : "No se pudo rechazar")
  avisarCambio()
}

export async function eliminarAusencia(id: string) {
  const { error } = await supabase.rpc("eliminar_ausencia", { p_id: id })
  if (error) throw mensaje(error, "No se pudo eliminar la solicitud")
  avisarCambio()
}

/** Para la campana: pendientes por autorizar (dev) y las propias resueltas desde la última visita. */
export async function avisosAusencias(usuarioId: string, esDev: boolean, vistoHasta: string | null) {
  const [pendientes, resueltas] = await Promise.all([
    esDev
      ? supabase.from("ausencias").select("id", { count: "exact", head: true }).eq("estado", "pendiente")
      : Promise.resolve({ count: 0, error: null }),
    (() => {
      let consulta = supabase.from("ausencias").select(COLUMNAS).eq("solicitante_id", usuarioId)
        .in("estado", ["autorizada", "rechazada"]).order("revisada_en", { ascending: false }).limit(5)
      if (vistoHasta) consulta = consulta.gt("revisada_en", vistoHasta)
      return consulta
    })(),
  ])
  if (pendientes.error) throw mensaje(pendientes.error, "No se pudieron cargar los avisos de ausencias")
  if (resueltas.error) throw mensaje(resueltas.error, "No se pudieron cargar los avisos de ausencias")
  return { porAutorizar: pendientes.count ?? 0, resueltas: (resueltas.data ?? []) as Ausencia[] }
}

// Por navegador: hasta cuándo vio la cuenta los resultados de sus solicitudes.
const claveVistas = (usuarioId: string) => `ausencias-vistas-${usuarioId}`

export function ausenciasVistasHasta(usuarioId: string): string | null {
  try { return window.localStorage.getItem(claveVistas(usuarioId)) } catch { return null }
}

export function marcarAusenciasVistas(usuarioId: string) {
  try { window.localStorage.setItem(claveVistas(usuarioId), new Date().toISOString()) } catch { /* sin almacenamiento, la campana sigue contando */ }
  avisarCambio()
}
