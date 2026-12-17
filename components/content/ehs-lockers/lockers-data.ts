import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { clavePuesto } from "@/lib/catalogos/organizacion"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { motivoSinZona, zonaLocker, type ZonaLocker } from "@/lib/lockers-zonas"
import type { TipoDesempeno } from "@/lib/catalogos/desempeno"

export interface LockerEmployee {
  id: string
  numero: string | null
  nombre: string
  departamento: string | null
  /** Hombre / Mujer (Plantilla): decide su zona de lockers en Producción y Mantenimiento. */
  genero: EmployeeGender | null
  puesto: string | null
  area: string | null
  fecha_ingreso: string | null
}

export interface LockerRow {
  id: string
  numero: string
  /** Cada zona numera sus lockers; null = registrado antes de separarlos, falta asignarle una. */
  zona: ZonaLocker | null
  employee_id: string | null
  updated_at: string
}

const LOCKER_COLUMNS = "id, numero, zona, employee_id, updated_at"

export type UniformGender = "Hombre" | "Mujer" | "Unisex"
export type EmployeeGender = "Hombre" | "Mujer"
export type ShirtType = "Polo" | "Cuello redondo"
export type UniformStockPool = "ingreso" | "renovacion" | "venta_desgaste"

export const STOCK_POOL_LABELS: Record<UniformStockPool, string> = {
  ingreso: "Nuevo ingreso",
  renovacion: "Aniversario",
  venta_desgaste: "Ventas / Desgaste",
}

export function poolForMotivo(motivo: UniformDeliveryMotivo): UniformStockPool {
  if (motivo === "ingreso") return "ingreso"
  if (motivo === "renovacion") return "renovacion"
  return "venta_desgaste"
}

export interface EmployeeUniformSize {
  employee_id: string
  talla_playera: string | null
  talla_calzado: string | null
  genero: EmployeeGender | null
  locker_no_aplica: boolean
  ultima_entrega: string | null
  updated_at: string
}

export interface UniformStockRow {
  id: string
  inventario: UniformStockPool
  articulo: string
  tipo: string
  color: string
  genero: UniformGender
  talla: string
  cantidad: number
  minimo: number
  updated_at: string
}

export interface UniformDepartmentRule {
  departamento_key: string
  tipo_playera: ShirtType
  color_playera: string
}

export type UniformDeliveryMotivo = "ingreso" | "renovacion" | "desgaste" | "venta"

export interface UniformDeliveryRow {
  id: string
  employee_id: string | null
  employee_numero: string | null
  employee_nombre: string
  articulo: string
  tipo: string
  color: string
  genero: string
  talla: string
  cantidad: number
  motivo: UniformDeliveryMotivo
  ciclo: string | null
  firma: string | null
  delivered_at: string
}

export interface LockersWorkspaceData {
  employees: LockerEmployee[]
  lockers: LockerRow[]
  sizes: EmployeeUniformSize[]
  stock: UniformStockRow[]
  deliveries: UniformDeliveryRow[]
  departmentRules: UniformDepartmentRule[]
}

const EMPTY_MARKERS = new Set(["", "-", "--", "NINGUNO", "NINGUNA", "SIN LOCKER"])
const NO_APLICA_MARKERS = new Set(["N/A", "NA", "NO APLICA", "NOAPLICA"])
const VALID_SHIRT_SIZES = new Set(["XS", "CH", "S", "M", "G", "L", "XL", "XG", "XXL", "2XL", "3XL", "4XL"])
const LOCKER_MIN = 1
const LOCKER_MAX = 999
export const SHOE_MIN = 18
export const SHOE_MAX = 35

export function isNoAplicaValue(raw: unknown): boolean {
  if (raw == null) return false
  return NO_APLICA_MARKERS.has(String(raw).trim().toUpperCase())
}

export function cleanOptionalValue(raw: unknown): string | null {
  if (raw == null) return null
  const trimmed = String(raw).trim()
  const upper = trimmed.toUpperCase()
  if (EMPTY_MARKERS.has(upper) || NO_APLICA_MARKERS.has(upper)) return null
  return upper
}

export function validateLockerNumber(raw: unknown): { value: string | null; noAplica: boolean; error?: string } {
  if (isNoAplicaValue(raw)) return { value: null, noAplica: true }
  const cleaned = cleanOptionalValue(raw)
  if (!cleaned) return { value: null, noAplica: false }
  if (!/^\d+$/.test(cleaned)) {
    return { value: null, noAplica: false, error: `Locker inválido ("${cleaned}"). Usa un número del ${LOCKER_MIN} al ${LOCKER_MAX} o "No aplica".` }
  }
  const num = Number.parseInt(cleaned, 10)
  if (num < LOCKER_MIN || num > LOCKER_MAX) {
    return { value: null, noAplica: false, error: `El locker debe estar entre ${LOCKER_MIN} y ${LOCKER_MAX}.` }
  }
  return { value: String(num), noAplica: false }
}

export function validateShirtSize(raw: unknown): { value: string | null; error?: string } {
  const cleaned = cleanOptionalValue(raw)
  if (!cleaned) return { value: null }
  if (!VALID_SHIRT_SIZES.has(cleaned)) {
    return { value: null, error: `Talla de playera inválida ("${cleaned}"). Permitidas: XS, S, M, L, XL, XXL, 2XL, 3XL, 4XL (o CH, G, XG).` }
  }
  return { value: cleaned }
}

export function validateShoeSize(raw: unknown): { value: string | null; error?: string } {
  const cleaned = cleanOptionalValue(raw)
  if (!cleaned) return { value: null }
  if (!/^\d+$/.test(cleaned)) {
    return { value: null, error: `Talla de calzado inválida ("${cleaned}"). Usa un entero del ${SHOE_MIN} al ${SHOE_MAX}.` }
  }
  const num = Number.parseInt(cleaned, 10)
  if (num < SHOE_MIN || num > SHOE_MAX) {
    return { value: null, error: `La talla de calzado debe ser un entero entre ${SHOE_MIN} y ${SHOE_MAX}.` }
  }
  return { value: String(num) }
}

export function formatDateMask(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

export function isoToDisplayDate(iso: string | null): string {
  if (!iso) return ""
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  if (!match) return ""
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function parseDisplayDateToIso(raw: string): { iso: string | null; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === "-") return { iso: null }
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed)
  if (!match) {
    return { iso: null, error: `Fecha inválida ("${trimmed}"). Usa formato dd/mm/aaaa.` }
  }
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { iso: null, error: `Fecha fuera de rango ("${trimmed}").` }
  }
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return { iso: null, error: `La fecha "${trimmed}" no existe en el calendario.` }
  }
  return { iso: `${match[3]}-${match[2]}-${match[1]}` }
}

export function normalizeDepartmentKey(raw: string | null | undefined): string {
  if (!raw) return ""
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase()
}

export function resolveShirtRule(
  departamento: string | null | undefined,
  rules: readonly UniformDepartmentRule[],
  puesto?: string | null,
  tipoPorPuesto?: Record<string, TipoDesempeno>,
  cycleKind?: "ingreso" | "renovacion",
): { tipo: ShirtType; color: string } {
  const key = normalizeDepartmentKey(departamento)
  const exact = rules.find(r => r.departamento_key === key)
  const fallback = rules.find(r => r.departamento_key === "DEFAULT")
  const baseTipo: ShirtType = exact?.tipo_playera ?? fallback?.tipo_playera ?? "Polo"
  const color = exact?.color_playera ?? fallback?.color_playera ?? "Azul rey"

  // Cuello redondo solo aplica a nuevos ingresos; renovaciones y puestos administrativos/jefatura usan Polo.
  if (cycleKind && cycleKind !== "ingreso") {
    return { tipo: "Polo", color }
  }
  if (puesto && tipoPorPuesto) {
    const tipoPuesto = tipoPorPuesto[clavePuesto(puesto)]
    if (tipoPuesto === "administrativo" || tipoPuesto === "jefe") {
      return { tipo: "Polo", color }
    }
  }

  return { tipo: baseTipo, color }
}

export function uniformSkuKey(
  inventario: UniformStockPool,
  articulo: string,
  talla: string,
  tipo = "",
  color = "",
  genero: string = "Unisex",
): string {
  return [inventario, articulo, tipo, color, genero, talla]
    .map(v => v.trim().toLowerCase())
    .join("::")
}

export function formatVariantLabel(parts: {
  articulo?: string
  tipo?: string
  color?: string
  genero?: string
  talla?: string
}): string {
  const tokens = [
    parts.articulo,
    parts.tipo,
    parts.color,
    parts.genero && parts.genero !== "Unisex" ? parts.genero : "",
    parts.talla,
  ].filter((v): v is string => Boolean(v && v.trim()))
  return tokens.join(" ")
}

export function compareNumericText(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" })
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

/** Existencias de los tres stocks, por stock, artículo, tipo, color, género y talla (también el conteo en bodega). */
export function loadUniformStock(): Promise<UniformStockRow[]> {
  return fetchAllRows<UniformStockRow>((from, to, withCount) =>
    supabase
      .from("uniform_stock")
      .select("id, inventario, articulo, tipo, color, genero, talla, cantidad, minimo, updated_at", withCount ? { count: "exact" } : undefined)
      .order("inventario", { ascending: true })
      .order("articulo", { ascending: true })
      .order("tipo", { ascending: true })
      .order("color", { ascending: true })
      .order("genero", { ascending: true })
      .order("talla", { ascending: true })
      .range(from, to),
  )
}

export async function loadLockersWorkspaceData(): Promise<LockersWorkspaceData> {
  const [employees, lockers, sizes, stock, deliveries, departmentRules] = await Promise.all([
    fetchAllRows<LockerEmployee>((from, to, withCount) =>
      supabase
        .from("employees")
        .select("id, numero, nombre, departamento, genero, puesto, area, fecha_ingreso", withCount ? { count: "exact" } : undefined)
        .order("departamento", { ascending: true, nullsFirst: false })
        .order("nombre", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<LockerRow>((from, to, withCount) =>
      supabase
        .from("lockers")
        .select(LOCKER_COLUMNS, withCount ? { count: "exact" } : undefined)
        .order("numero", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<EmployeeUniformSize>(
      "employee_uniform_sizes",
      "employee_id, talla_playera, talla_calzado, genero, locker_no_aplica, ultima_entrega, updated_at",
    ),
    loadUniformStock(),
    fetchAllRows<UniformDeliveryRow>((from, to, withCount) =>
      supabase
        .from("uniform_deliveries")
        .select("id, employee_id, employee_numero, employee_nombre, articulo, tipo, color, genero, talla, cantidad, motivo, ciclo, firma, delivered_at", withCount ? { count: "exact" } : undefined)
        .order("delivered_at", { ascending: false })
        .range(from, to),
    ),
    fetchAllRows<UniformDepartmentRule>(
      "uniform_department_rules",
      "departamento_key, tipo_playera, color_playera",
    ),
  ])

  return { employees, lockers, sizes, stock, deliveries, departmentRules }
}

/** Locker de una zona con ese número (cada zona numera los suyos). */
type LockerDeZona = { id: string; employee_id: string | null }

/** El locker con ese número en la zona, o undefined si no existe. */
async function lockerEnZona(zona: ZonaLocker | null, numero: string): Promise<LockerDeZona | undefined> {
  const query = supabase.from("lockers").select("id, employee_id").eq("numero", numero)
  const { data, error } = await (zona ? query.eq("zona", zona) : query.is("zona", null)).maybeSingle()
  if (error) throw new Error(describeSupabaseError(error, "No se pudo verificar el locker."))
  return data ?? undefined
}

/**
 * Lockers ocupados que aún no tienen zona (registrados antes de separarlos) con ese número, cuyo
 * empleado es de la zona: son el mismo locker físico, aunque la tabla no lo sepa. Devuelve el
 * nombre de quien lo tiene, o null.
 */
async function ocupadoSinZona(zona: ZonaLocker, numero: string, salvo?: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("lockers")
    .select("employee_id, employees(nombre, departamento, genero)")
    .eq("numero", numero)
    .is("zona", null)
    .not("employee_id", "is", null)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo verificar el locker."))
  type Fila = { employee_id: string; employees: { nombre: string; departamento: string | null; genero: string | null } | null }
  const dueno = (data as unknown as Fila[]).find(f =>
    f.employee_id !== salvo && f.employees && zonaLocker(f.employees.departamento, f.employees.genero) === zona)
  return dueno?.employees?.nombre ?? null
}

const yaLoTiene = (numero: string, nombre: string) =>
  new Error(`Locker ${numero}: lo tiene ${nombrePropio(nombre)} sin zona. Corrígelo en su fila.`)

/** Zona del empleado según su departamento y género en Plantilla; error si no le toca locker. */
async function zonaDeEmpleado(employeeId: string): Promise<ZonaLocker> {
  const { data: empleado, error } = await supabase.from("employees").select("departamento, genero").eq("id", employeeId).maybeSingle()
  if (error) throw new Error(describeSupabaseError(error, "No se pudo leer la zona del empleado."))
  const zona = zonaLocker(empleado?.departamento, empleado?.genero)
  if (!zona) throw new Error(motivoSinZona(empleado?.departamento, empleado?.genero) ?? "No se pudo saber su zona de lockers.")
  return zona
}

/** Lockers libres de la zona, en orden numérico: los que se le pueden dar a alguien de ahí. */
export async function lockersDisponibles(zona: ZonaLocker): Promise<string[]> {
  const libres = await fetchAllRows<{ numero: string }>((from, to) =>
    supabase.from("lockers").select("numero").eq("zona", zona).is("employee_id", null).range(from, to))
  return libres.map(l => l.numero).sort(compareNumericText)
}

/** Quién ocupa el locker de la zona (número y nombre en Plantilla), o null si está libre o no existe. */
export async function ocupanteDeLocker(zona: ZonaLocker, numero: string): Promise<{ numero: string | null; nombre: string } | null> {
  const locker = await lockerEnZona(zona, numero)
  if (!locker?.employee_id) return null
  const { data: empleado, error: empleadoErr } = await supabase.from("employees").select("numero, nombre").eq("id", locker.employee_id).maybeSingle()
  if (empleadoErr) throw new Error(describeSupabaseError(empleadoErr, "No se pudo verificar el locker."))
  return empleado ?? { numero: null, nombre: "otro empleado" }
}

/**
 * Alta y ficha del empleado: le asigna el locker de su zona (y suelta el que tenía) sin tocar sus
 * tallas. La zona la da quien llama, desde el formulario: en el alta el corte aún no está guardado.
 */
export async function asignarLocker(employeeId: string, numero: string, zona: ZonaLocker): Promise<void> {
  await ocuparLocker(employeeId, numero, zona, await currentUserId(), new Date().toISOString())
}

export async function assignEmployeeLocker(
  employeeId: string,
  rawLocker: string,
): Promise<{ numero: string | null; noAplica: boolean }> {
  const checked = validateLockerNumber(rawLocker)
  if (checked.error) throw new Error(checked.error)
  const { value: numero, noAplica } = checked
  const zona = numero ? await zonaDeEmpleado(employeeId) : null
  const userId = await currentUserId()
  const now = new Date().toISOString()
  await ocuparLocker(employeeId, numero, zona, userId, now)

  const { error: flagErr } = await supabase
    .from("employee_uniform_sizes")
    .upsert(
      { employee_id: employeeId, locker_no_aplica: noAplica, updated_at: now, updated_by: userId },
      { onConflict: "employee_id" },
    )
  if (flagErr) throw new Error(describeSupabaseError(flagErr, "No se pudo actualizar el estado del locker."))

  return { numero, noAplica }
}

/**
 * Ocupa el locker con ese número de la zona (con numero null solo libera el que tenía). Si el número
 * no está registrado en la zona, lo registra ahí. Toca solo la tabla lockers.
 */
async function ocuparLocker(employeeId: string, numero: string | null, zona: ZonaLocker | null, userId: string | null, now: string): Promise<void> {
  const destino = numero ? await lockerEnZona(zona, numero) : undefined
  // Quién lo ocupa se ve en la tabla; el aviso solo cabe en una línea.
  if (destino?.employee_id && destino.employee_id !== employeeId) throw new Error(`El locker ${numero} de ${zona} ya está ocupado`)
  if (numero && zona) {
    const otro = await ocupadoSinZona(zona, numero, employeeId)
    if (otro) throw yaLoTiene(numero, otro)
  }

  // Libera el locker anterior del empleado (si tenía otro distinto) para respetar UNIQUE(employee_id).
  const releaseQuery = supabase
    .from("lockers")
    .update({ employee_id: null, updated_at: now, updated_by: userId })
    .eq("employee_id", employeeId)

  const { error: releaseErr } = destino
    ? await releaseQuery.neq("id", destino.id)
    : await releaseQuery

  if (releaseErr) throw new Error(describeSupabaseError(releaseErr, "No se pudo liberar el locker anterior."))

  if (!numero) return
  const { error } = destino
    ? await supabase.from("lockers").update({ employee_id: employeeId, updated_at: now, updated_by: userId }).eq("id", destino.id)
    : await supabase.from("lockers").insert({ numero, zona, employee_id: employeeId, updated_at: now, updated_by: userId })
  if (error) {
    if (error.code === "23505") throw new Error(`El locker ${numero} de ${zona} ya está ocupado`)
    throw new Error(describeSupabaseError(error, "No se pudo asignar el locker."))
  }
}

/** Registra un locker libre en la zona; el mismo número puede existir en otra zona. */
export async function addAvailableLocker(rawLocker: string, zona: ZonaLocker): Promise<LockerRow> {
  const checked = validateLockerNumber(rawLocker)
  if (checked.error) throw new Error(checked.error)
  if (!checked.value || checked.noAplica) throw new Error(`Usa un locker del ${LOCKER_MIN} al ${LOCKER_MAX}`)
  const numero = checked.value
  const otro = await ocupadoSinZona(zona, numero)
  if (otro) throw yaLoTiene(numero, otro)

  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from("lockers")
    .insert({ numero, zona, employee_id: null, updated_at: now, updated_by: userId })
    .select(LOCKER_COLUMNS)
    .single()

  if (error) {
    if (error.code === "23505") throw new Error(`El locker ${numero} ya existe en ${zona}.`)
    throw new Error(describeSupabaseError(error, "No se pudo registrar el locker."))
  }
  return data as LockerRow
}

/** Pone zona a un locker libre que no tenía (los registrados antes de separar por zona). */
export async function setLockerZone(locker: LockerRow, zona: ZonaLocker): Promise<void> {
  const otro = await ocupadoSinZona(zona, locker.numero)
  if (otro) throw yaLoTiene(locker.numero, otro)
  const { error } = await supabase
    .from("lockers")
    .update({ zona, updated_at: new Date().toISOString(), updated_by: await currentUserId() })
    .eq("id", locker.id)
    .is("employee_id", null)
  if (error) {
    if (error.code === "23505") throw new Error(`El locker ${locker.numero} ya existe en ${zona}.`)
    throw new Error(describeSupabaseError(error, "No se pudo cambiar la zona del locker."))
  }
}

export async function deleteAvailableLocker(id: string): Promise<void> {
  const { error } = await supabase
    .from("lockers")
    .delete()
    .eq("id", id)
    .is("employee_id", null)

  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar el locker."))
}

export async function saveEmployeeUniformSizes(
  employeeId: string,
  tallaPlayera: string | null,
  tallaCalzado: string | null,
  genero?: EmployeeGender | null,
): Promise<EmployeeUniformSize> {
  const checkedShirt = validateShirtSize(tallaPlayera)
  if (checkedShirt.error) throw new Error(checkedShirt.error)
  const checkedShoe = validateShoeSize(tallaCalzado)
  if (checkedShoe.error) throw new Error(checkedShoe.error)

  const userId = await currentUserId()
  const now = new Date().toISOString()
  const payload: Record<string, unknown> = {
    employee_id: employeeId,
    talla_playera: checkedShirt.value,
    talla_calzado: checkedShoe.value,
    updated_at: now,
    updated_by: userId,
  }
  if (genero !== undefined) payload.genero = genero

  const { data, error } = await supabase
    .from("employee_uniform_sizes")
    .upsert(payload, { onConflict: "employee_id" })
    .select("employee_id, talla_playera, talla_calzado, genero, locker_no_aplica, ultima_entrega, updated_at")
    .single()

  if (error) throw new Error(describeSupabaseError(error, "No se pudieron guardar las tallas."))
  return data as EmployeeUniformSize
}

export async function saveEmployeeGender(
  employeeId: string,
  genero: EmployeeGender | null,
): Promise<void> {
  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { error } = await supabase
    .from("employee_uniform_sizes")
    .upsert(
      {
        employee_id: employeeId,
        genero,
        updated_at: now,
        updated_by: userId,
      },
      { onConflict: "employee_id" },
    )
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar el corte."))
}

export async function saveEmployeeLastDeliveryDate(
  employeeId: string,
  isoDate: string | null,
): Promise<void> {
  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { error } = await supabase
    .from("employee_uniform_sizes")
    .upsert(
      {
        employee_id: employeeId,
        ultima_entrega: isoDate,
        updated_at: now,
        updated_by: userId,
      },
      { onConflict: "employee_id" },
    )
  if (error) throw new Error(describeSupabaseError(error, "No se pudo guardar la fecha de última entrega."))
}

export async function createUniformStockItem(params: {
  inventario: UniformStockPool
  articulo: string
  tipo: string
  color: string
  genero: UniformGender
  talla: string
  cantidad: number
  minimo: number
}): Promise<UniformStockRow> {
  const rawArt = params.articulo.trim().toLowerCase()
  const cleanArticulo = rawArt === "playera" ? "Playera" : rawArt === "calzado" ? "Calzado" : ""
  if (!cleanArticulo) throw new Error('Solo se permite "Playera" o "Calzado".')

  const isCalzado = cleanArticulo === "Calzado"
  const cleanTipo = isCalzado ? "" : params.tipo.trim()
  const cleanColor = isCalzado ? "" : params.color.trim()
  const cleanGenero: UniformGender =
    isCalzado || cleanTipo === "Cuello redondo" ? "Unisex" : params.genero

  if (!isCalzado && cleanTipo !== "Polo" && cleanTipo !== "Cuello redondo") {
    throw new Error('Elige el tipo de playera')
  }
  if (!isCalzado && !cleanColor) {
    throw new Error("Selecciona el color de la playera.")
  }

  const sizeCheck = isCalzado ? validateShoeSize(params.talla) : validateShirtSize(params.talla)
  if (sizeCheck.error || !sizeCheck.value) {
    throw new Error(sizeCheck.error ?? "Escribe una talla válida.")
  }
  const cleanTalla = sizeCheck.value

  if (!Number.isInteger(params.cantidad) || params.cantidad < 0) throw new Error("La existencia debe ser 0 o más")
  if (!Number.isInteger(params.minimo) || params.minimo < 0) throw new Error("El stock debe ser 0 o más")

  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from("uniform_stock")
    .insert({
      inventario: params.inventario,
      articulo: cleanArticulo,
      tipo: cleanTipo,
      color: cleanColor,
      genero: cleanGenero,
      talla: cleanTalla,
      cantidad: params.cantidad,
      minimo: params.minimo,
      updated_at: now,
      updated_by: userId,
    })
    .select("id, inventario, articulo, tipo, color, genero, talla, cantidad, minimo, updated_at")
    .single()

  if (error) {
    if (error.code === "23505") {
      throw new Error(
        `Ya existe ${formatVariantLabel({ articulo: cleanArticulo, tipo: cleanTipo, color: cleanColor, genero: cleanGenero, talla: cleanTalla })} en ${STOCK_POOL_LABELS[params.inventario]}.`,
      )
    }
    throw new Error(describeSupabaseError(error, "No se pudo agregar al stock."))
  }
  return data as UniformStockRow
}

export async function updateUniformStockItem(
  id: string,
  patch: { cantidad?: number; minimo?: number },
): Promise<UniformStockRow> {
  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from("uniform_stock")
    .update({ ...patch, updated_at: now, updated_by: userId })
    .eq("id", id)
    .select("id, inventario, articulo, tipo, color, genero, talla, cantidad, minimo, updated_at")
    .single()

  if (error) throw new Error(describeSupabaseError(error, "No se pudo actualizar el stock."))
  return data as UniformStockRow
}

export async function deleteUniformStockItem(id: string): Promise<void> {
  const { error } = await supabase.from("uniform_stock").delete().eq("id", id)
  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar el registro de stock."))
}

export async function deliverUniformItem(
  employeeId: string,
  articulo: string,
  talla: string,
  cantidad = 1,
  motivo: UniformDeliveryMotivo = "renovacion",
  ciclo: string | null = null,
  firma: string | null = null,
  variant: { tipo?: string; color?: string; genero?: UniformGender } = {},
): Promise<number> {
  const { data, error } = await supabase.rpc("deliver_uniform_item", {
    p_employee_id: employeeId,
    p_articulo: articulo,
    p_talla: talla,
    p_cantidad: cantidad,
    p_motivo: motivo,
    p_ciclo: ciclo,
    p_firma: firma,
    p_tipo: variant.tipo ?? "",
    p_color: variant.color ?? "",
    p_genero: variant.genero ?? "Unisex",
  })
  if (error) throw new Error(describeSupabaseError(error, "No se pudo registrar la entrega."))
  return typeof data === "number" ? data : 0
}

export async function cancelUniformDelivery(deliveryId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_uniform_delivery", {
    p_delivery_id: deliveryId,
  })
  if (error) throw new Error(describeSupabaseError(error, "No se pudo anular la entrega."))
}
