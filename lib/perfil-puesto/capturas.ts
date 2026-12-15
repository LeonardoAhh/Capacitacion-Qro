import { supabase } from "@/lib/supabase/client"
import type { PerfilPuesto } from "./perfiles"

/** Requisito tal como quedó al capturar (con su peso de ese momento). */
export interface RequisitoCapturado {
  seccion: string
  requisito: string
  peso: number
  cumple: boolean
}

/** Perfil de Puesto capturado de un empleado (tabla perfil_puesto_capturas). */
export interface CapturaPerfil {
  id: string
  numero_empleado: string
  puesto: string
  perfil: string
  requisitos: RequisitoCapturado[]
  porcentaje: number
  aprobatorio: number
  comentarios: string
  capturado_en: string
}

const COLUMNAS = "id, numero_empleado, puesto, perfil, requisitos, porcentaje, aprobatorio, comentarios, capturado_en"

export async function leerCaptura(numeroEmpleado: string): Promise<CapturaPerfil | null> {
  const { data, error } = await supabase.from("perfil_puesto_capturas").select(COLUMNAS).eq("numero_empleado", numeroEmpleado).maybeSingle()
  if (error) throw error
  return data as CapturaPerfil | null
}

/** Solo se inserta una vez por empleado; corregir (update) lo permite la base solo al dev. */
export async function guardarCaptura(
  captura: Omit<CapturaPerfil, "id" | "capturado_en">,
  id?: string,
): Promise<CapturaPerfil> {
  const consulta = id
    ? supabase.from("perfil_puesto_capturas").update(captura).eq("id", id)
    : supabase.from("perfil_puesto_capturas").insert(captura)
  const { data, error } = await consulta.select(COLUMNAS).single()
  if (error) throw error
  return data as CapturaPerfil
}

/** Requisitos de una captura en forma de perfil, para dibujarlos con sus pesos de entonces. */
export function perfilDeCaptura(captura: CapturaPerfil): PerfilPuesto {
  const secciones: PerfilPuesto["secciones"] = []
  for (const { seccion, requisito, peso } of captura.requisitos) {
    const actual = secciones.find(s => s.titulo === seccion) ?? secciones[secciones.push({ titulo: seccion, requisitos: [] }) - 1]
    actual.requisitos.push({ requisito, peso })
  }
  return { secciones, aprobatorio: captura.aprobatorio }
}

/** % de cumplimiento: suma de pesos marcados entre el total. */
export function porcentajeCumplimiento(perfil: PerfilPuesto, cumple: (seccion: string, requisito: string) => boolean): number {
  const requisitos = perfil.secciones.flatMap(s => s.requisitos.map(r => ({ ...r, seccion: s.titulo })))
  const total = requisitos.reduce((suma, r) => suma + r.peso, 0)
  const marcados = requisitos.reduce((suma, r) => suma + (cumple(r.seccion, r.requisito) ? r.peso : 0), 0)
  return total ? Math.round(marcados / total * 100) : 0
}
