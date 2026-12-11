import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { COLUMNAS_CANDIDATO, type Candidato, type DatosCandidato, type Etapa } from "@/lib/reclutamiento/candidatos"

/** Nombre y textos del catálogo en mayúsculas, como el resto de cp. */
const limpiar = (datos: DatosCandidato) => ({
  ...datos,
  nombre: datos.nombre.trim().replace(/\s+/g, " ").toLocaleUpperCase("es-MX"),
  telefono: datos.telefono?.replace(/\D/g, "") || null,
  email: datos.email?.trim() || null,
})

export function cargarCandidatos(): Promise<Candidato[]> {
  return fetchAllRows<Candidato>((from, to) => supabase.from("candidatos").select(COLUMNAS_CANDIDATO)
    .order("fecha_cita", { ascending: false, nullsFirst: false }).order("nombre").range(from, to))
}

export async function crearCandidato(datos: DatosCandidato): Promise<Candidato> {
  const { data, error } = await supabase.from("candidatos").insert(limpiar(datos)).select(COLUMNAS_CANDIDATO).single()
  if (error) throw error
  return data as Candidato
}

export async function guardarCandidato(id: string, datos: DatosCandidato): Promise<Candidato> {
  const { data, error } = await supabase.from("candidatos").update(limpiar(datos)).eq("id", id).select(COLUMNAS_CANDIDATO).single()
  if (error) throw error
  return data as Candidato
}

/** Solo la etapa (el asistente la cambia sin tocar lo demás del expediente). Contratado va por contratarCandidato. */
export async function cambiarEtapa(id: string, etapa: Exclude<Etapa, "contratado">): Promise<void> {
  const { data, error } = await supabase.from("candidatos").update({ etapa }).eq("id", id).select("id")
  if (error) throw error
  if (!data?.length) throw new Error("No se encontró al candidato o tu cuenta no puede editarlo.")
}

/** Lo vincula con el empleado ya dado de alta: pasa a Contratado con su número y fecha de ingreso. */
export async function contratarCandidato(id: string, numero: string): Promise<Candidato> {
  const { data: empleado, error: errorEmpleado } = await supabase.from("employees").select("fecha_ingreso").eq("numero", numero).maybeSingle()
  if (errorEmpleado) throw errorEmpleado
  if (!empleado) throw new Error("Ese número no está en Plantilla.")
  const { data, error } = await supabase.from("candidatos")
    .update({ etapa: "contratado", numero_empleado: numero, fecha_contratacion: empleado.fecha_ingreso })
    .eq("id", id).select(COLUMNAS_CANDIDATO).single()
  if (error) throw error
  return data as Candidato
}

/** Solo dev (la base lo rechaza para los demás). */
export async function borrarCandidato(id: string) {
  const { data, error } = await supabase.from("candidatos").delete().eq("id", id).select("id")
  if (error) throw error
  if (!data?.length) throw new Error("No puedes eliminar candidatos")
}

/** Cómo aparece el reclutador en el pase de entrevista (null si no se ha capturado). */
export async function nombrePaseDe(reclutadorId: string): Promise<string | null> {
  const { data, error } = await supabase.from("reclutadores").select("nombre_pase").eq("id", reclutadorId).maybeSingle()
  if (error) throw error
  return data?.nombre_pase ?? null
}
