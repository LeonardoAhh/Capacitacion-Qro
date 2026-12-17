import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { canAccessRoute, type AppRole } from "@/lib/constants/roles"
import { getTodayInTimeZone } from "@/lib/cumpleanos"
import type { WidgetsAsistente } from "../conocimiento"

/**
 * Piezas comunes de las consultas del asistente: tipos de declaración para Gemini, contexto de
 * ejecución (sesión del usuario, que respeta RLS), lectura paginada y utilidades de texto y fecha.
 */
export interface GeminiSchemaProperty {
  type: string
  description?: string
  enum?: readonly string[]
  items?: {
    type: string
    properties?: Record<string, GeminiSchemaProperty>
    required?: string[]
  }
}

export interface GeminiFunctionDeclaration {
  name: string
  description: string
  parameters: {
    type: "OBJECT"
    properties: Record<string, GeminiSchemaProperty>
    required?: string[]
  }
}

export interface ToolContext {
  supabase: SupabaseClient
  userId: string
  role: AppRole
  widgets: WidgetsAsistente
}

export function rutaPermitida(role: AppRole, href: string): boolean {
  if (!href.startsWith("/") || href.startsWith("//")) return false
  const cleanPath = href.split("?")[0] || "/"
  return canAccessRoute(role, cleanPath)
}

export function agregarAccion(ctx: ToolContext, label: string, href: string) {
  if (!rutaPermitida(ctx.role, href)) return
  const lista = ctx.widgets.actions ?? []
  if (lista.some(a => a.href === href) || lista.length >= 4) return
  ctx.widgets.actions = [...lista, { label: label.trim().slice(0, 42), href }]
}

export interface ToolDefinition {
  declaration: GeminiFunctionDeclaration
  allowed: (role: AppRole) => boolean
  execute: (args: Record<string, unknown>, ctx: ToolContext) => Promise<Record<string, unknown>>
}

export { APROBADO_MIN } from "@/lib/capacitacion/utils"

export const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()

export const fechaHoyIso = () => {
  const hoy = getTodayInTimeZone()
  return `${hoy.year}-${String(hoy.month).padStart(2, "0")}-${String(hoy.day).padStart(2, "0")}`
}

export const diasEntre = (desdeIso: string, hastaIso: string) => {
  const [y1, m1, d1] = desdeIso.split("-").map(Number)
  const [y2, m2, d2] = hastaIso.split("-").map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}

export const sumarDiasIso = (iso: string, dias: number) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10)
}

/**
 * Lee todas las filas de una tabla con la sesión del usuario (respeta RLS), en páginas de 1000.
 * La primera página va sola; si la tabla es más grande, las siguientes se piden de cuatro en cuatro
 * en paralelo, en lugar de una tras otra.
 */
const TAM_PAGINA = 1000
const PAGINAS_EN_PARALELO = 4

/**
 * Caché por petición (clave: instancia de SupabaseClient de ese request). Deduplica lecturas
 * repetidas de la misma tabla+columnas entre herramientas en paralelo o en varias rondas; al
 * terminar la petición el cliente se libera y nunca se mezclan sesiones ni se sirve nada viejo.
 */
const cacheLectura = new WeakMap<SupabaseClient, Map<string, Promise<unknown[]>>>()

async function leerTodasSinCache<T>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  filtro?: (query: ReturnType<SupabaseClient["from"]>) => unknown,
): Promise<T[]> {
  type Paginable = { range: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> }
  const pagina = async (indice: number): Promise<T[]> => {
    const consulta = (filtro ? filtro(supabase.from(table)) : supabase.from(table).select(columns)) as Paginable
    const desde = indice * TAM_PAGINA
    const { data, error } = await consulta.range(desde, desde + TAM_PAGINA - 1)
    if (error) throw new Error(error.message)
    return (data ?? []) as T[]
  }

  const rows = await pagina(0)
  if (rows.length < TAM_PAGINA) return rows
  for (let siguiente = 1; ; siguiente += PAGINAS_EN_PARALELO) {
    const lote = await Promise.all(Array.from({ length: PAGINAS_EN_PARALELO }, (_, i) => pagina(siguiente + i)))
    for (const filas of lote) rows.push(...filas)
    if (lote.some(filas => filas.length < TAM_PAGINA)) return rows
  }
}

export async function leerTodas<T>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  filtro?: (query: ReturnType<SupabaseClient["from"]>) => unknown,
): Promise<T[]> {
  if (filtro) return leerTodasSinCache<T>(supabase, table, columns, filtro)
  let mapa = cacheLectura.get(supabase)
  if (!mapa) {
    mapa = new Map()
    cacheLectura.set(supabase, mapa)
  }
  const clave = `${table}|${columns.replace(/\s+/g, " ").trim()}`
  let promesa = mapa.get(clave) as Promise<T[]> | undefined
  if (!promesa) {
    promesa = leerTodasSinCache<T>(supabase, table, columns).catch(cause => {
      mapa?.delete(clave)
      throw cause
    })
    mapa.set(clave, promesa)
  }
  const filas = await promesa
  // Copia superficial para que un .sort() en una herramienta no altere la copia de otra.
  return [...filas]
}
