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

export const APROBADO_MIN = 7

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

/** Lee todas las filas de una tabla en páginas de 1000 usando la sesión autenticada (respeta RLS). */
export async function leerTodas<T>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  filtro?: (query: ReturnType<SupabaseClient["from"]>) => unknown,
): Promise<T[]> {
  const rows: T[] = []
  const pageSize = 1000
  for (let offset = 0; ; offset += pageSize) {
    let q = supabase.from(table).select(columns) as unknown as {
      range: (from: number, to: number) => Promise<{ data: unknown[] | null; error: { message: string } | null }>
    }
    if (filtro) {
      q = filtro(supabase.from(table)) as typeof q
    }
    const { data, error } = await q.range(offset, offset + pageSize - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < pageSize) break
  }
  return rows
}
