import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { COLUMNAS_TABULADOR, type DatosPuestoTabulador, type PuestoTabulador } from "@/lib/reclutamiento/tabulador"

const mayusculas = (texto: string) => texto.trim().replace(/\s+/g, " ").toLocaleUpperCase("es-MX")

function mensaje(error: { code?: string } | null, generico: string): string {
  return error?.code === "23505" ? "Ese puesto ya está en esa área para ese año y tipo" : describeSupabaseError(error, generico)
}

export function cargarTabulador(): Promise<PuestoTabulador[]> {
  return fetchAllRows<PuestoTabulador>("tabulador_sueldos", COLUMNAS_TABULADOR)
}

/** Alta (sin id) o cambio, solo dev; devuelve el error para mostrarlo en el diálogo. */
export async function guardarPuestoTabulador(id: string | null, datos: DatosPuestoTabulador): Promise<string | null> {
  const fila = { ...datos, area: mayusculas(datos.area), puesto: mayusculas(datos.puesto) }
  const { data, error } = id
    ? await supabase.from("tabulador_sueldos").update(fila).eq("id", id).select("id")
    : await supabase.from("tabulador_sueldos").insert(fila).select("id")
  if (error) return mensaje(error, "No se pudo guardar el puesto")
  return data?.length ? null : "Tu cuenta no puede editar el tabulador"
}

export async function borrarPuestoTabulador(id: string): Promise<string | null> {
  const { data, error } = await supabase.from("tabulador_sueldos").delete().eq("id", id).select("id")
  if (error) return mensaje(error, "No se pudo quitar el puesto")
  return data?.length ? null : "Tu cuenta no puede editar el tabulador"
}

/** Copia todos los puestos de un año al siguiente (para actualizar sus montos ahí). */
export async function copiarTabulador(puestos: readonly PuestoTabulador[], anio: number): Promise<string | null> {
  const filas = puestos.filter(p => p.anio === anio).map(({ id: _id, ...p }) => ({ ...p, anio: anio + 1 }))
  if (!filas.length) return "Ese año no tiene puestos"
  const { error } = await supabase.from("tabulador_sueldos").insert(filas)
  return error ? mensaje(error, "No se pudo copiar el tabulador") : null
}
