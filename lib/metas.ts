import type { SupabaseClient } from "@supabase/supabase-js"

/** Metas de los tableros; se editan en Catálogos › Parámetros y cualquier cuenta las puede leer. */
export interface Metas {
  meta_capacitacion: number
  /** Debajo de la meta, desde aquí el cumplimiento sale en ámbar; abajo, en rojo. */
  alerta_capacitacion: number
  meta_rg: number
  meta_incidentes_mes: number
  limite_en_progreso: number
}

const CLAVES = ["meta_capacitacion", "alerta_capacitacion", "meta_rg", "meta_incidentes_mes", "limite_en_progreso"] as const satisfies readonly (keyof Metas)[]

/** Lee las metas con el cliente que toque (navegador o servidor). */
export async function leerMetas(cliente: SupabaseClient): Promise<Metas> {
  const { data, error } = await cliente.from("parametros_reclutamiento").select("clave, valor").in("clave", CLAVES)
  if (error) throw error
  const valores = new Map((data ?? []).map(fila => [fila.clave as string, Number(fila.valor)]))
  const faltan = CLAVES.filter(clave => !Number.isFinite(valores.get(clave)))
  if (faltan.length) throw new Error(`Faltan metas en la base: ${faltan.join(", ")}`)
  return Object.fromEntries(CLAVES.map(clave => [clave, valores.get(clave)])) as unknown as Metas
}
