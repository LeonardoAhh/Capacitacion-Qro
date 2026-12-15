import { supabase } from "@/lib/supabase/client"

/**
 * Perfiles de puesto (tabla perfiles_puesto; los edita el dev en Catálogos › Perfiles de puesto).
 * Un perfil sirve para todas las categorías de su puesto: "Operador de Máquina" cubre A, B, C, D…
 */

/** Un requisito con su casilla; `valor` es lo esperado (p. ej. Edad → "Mayor de 18 años"), si aplica. */
export interface RequisitoPerfil {
  requisito: string
  valor?: string
  /** Puntos que suma al % de cumplimiento; los de un perfil suman 100. */
  peso: number
}

/** Secciones del perfil, en el orden del formato. */
export interface PerfilPuesto {
  secciones: { titulo: string; requisitos: RequisitoPerfil[] }[]
  /** % de cumplimiento mínimo para aprobar. */
  aprobatorio: number
}

/** Fila de perfiles_puesto. */
export interface PerfilCatalogo {
  id: string
  nombre: string
  clave: string
  requisitos: { requisito: string; peso: number }[]
  aprobatorio: number
  activo: boolean
}

export type DatosPerfil = Omit<PerfilCatalogo, "id" | "clave">

const COLUMNAS = "id, nombre, clave, requisitos, aprobatorio, activo"
/** Sección única con la que se muestran los requisitos de un perfil del catálogo. */
export const SECCION_REQUISITOS = "Requisitos del puesto"

/**
 * Puesto sin la categoría final, acentos ni guiones: "Operador de Máquina D" → "OPERADOR DE MAQUINA",
 * "Operador de Acabados - GP12 D" → "OPERADOR DE ACABADOS GP12".
 */
export function puestoBase(puesto: string): string {
  return puesto.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/-/g, " ").replace(/\s+/g, " ").trim().replace(/ [A-Z]$/, "")
}

/** Perfil activo del puesto de un empleado, o null si su puesto no tiene. */
export async function leerPerfilDePuesto(puesto: string): Promise<PerfilPuesto | null> {
  const { data, error } = await supabase.from("perfiles_puesto").select(COLUMNAS)
    .eq("clave", puestoBase(puesto)).eq("activo", true).maybeSingle()
  if (error) throw error
  const perfil = data as PerfilCatalogo | null
  return perfil && { secciones: [{ titulo: SECCION_REQUISITOS, requisitos: perfil.requisitos }], aprobatorio: perfil.aprobatorio }
}

/** Todos los perfiles, activos e inactivos, para Catálogos. */
export async function cargarPerfilesCatalogo(): Promise<PerfilCatalogo[]> {
  const { data, error } = await supabase.from("perfiles_puesto").select(COLUMNAS).order("nombre")
  if (error) throw error
  return (data ?? []) as PerfilCatalogo[]
}

export const sumaPesos = (requisitos: { peso: number }[]) => requisitos.reduce((total, r) => total + r.peso, 0)

/** Qué le falta a un perfil para guardarse; null si está completo. La base aplica las mismas reglas. */
export function validarPerfil(datos: DatosPerfil): string | null {
  if (!datos.nombre.trim()) return "Falta el nombre del puesto"
  if (datos.requisitos.length === 0) return "Agrega al menos un requisito"
  if (datos.requisitos.some(r => !r.requisito.trim())) return "Hay un requisito sin texto"
  if (datos.requisitos.some(r => !Number.isInteger(r.peso) || r.peso <= 0)) return "Cada requisito necesita un peso mayor a 0"
  const suma = sumaPesos(datos.requisitos)
  if (suma !== 100) return `Los pesos suman ${suma}%; deben sumar 100%`
  if (!Number.isInteger(datos.aprobatorio) || datos.aprobatorio < 1 || datos.aprobatorio > 100) return "El aprobatorio debe ser de 1 a 100"
  return null
}

/** Crea (id null) o actualiza un perfil; la clave sale del nombre. Devuelve el error, o null. */
export async function guardarPerfil(id: string | null, datos: DatosPerfil): Promise<string | null> {
  const fila = {
    ...datos,
    nombre: datos.nombre.trim(),
    clave: puestoBase(datos.nombre),
    requisitos: datos.requisitos.map(r => ({ requisito: r.requisito.trim(), peso: r.peso })),
  }
  const { error } = id
    ? await supabase.from("perfiles_puesto").update(fila).eq("id", id)
    : await supabase.from("perfiles_puesto").insert(fila)
  if (!error) return null
  return error.code === "23505" ? "Ya existe un perfil para ese puesto" : error.message
}

if (process.env.NODE_ENV === "development") {
  console.assert(puestoBase("Operador de Máquina D") === "OPERADOR DE MAQUINA" && puestoBase("OPERADOR DE MAQUINA") === "OPERADOR DE MAQUINA"
    && puestoBase("Operador de Acabados - GP12 D") === "OPERADOR DE ACABADOS GP12", "puestoBase")
  console.assert(validarPerfil({ nombre: "X", requisitos: [{ requisito: "a", peso: 60 }, { requisito: "b", peso: 40 }], aprobatorio: 70, activo: true }) === null
    && validarPerfil({ nombre: "X", requisitos: [{ requisito: "a", peso: 60 }], aprobatorio: 70, activo: true }) !== null, "validarPerfil")
}
