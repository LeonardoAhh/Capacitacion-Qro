import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { describeSupabaseError } from "@/lib/supabase/errors"

export interface LockerEmployee {
  id: string
  numero: string | null
  nombre: string
  departamento: string | null
  puesto: string | null
  area: string | null
  fecha_ingreso: string | null
}

export interface LockerRow {
  numero: string
  employee_id: string | null
  updated_at: string
}

export interface EmployeeUniformSize {
  employee_id: string
  talla_playera: string | null
  talla_calzado: string | null
  locker_no_aplica: boolean
  ultima_entrega: string | null
  updated_at: string
}

export interface UniformStockRow {
  id: string
  articulo: string
  talla: string
  cantidad: number
  minimo: number
  updated_at: string
}

export type UniformDeliveryMotivo = "ingreso" | "renovacion" | "desgaste" | "venta"

export interface UniformDeliveryRow {
  id: string
  employee_id: string | null
  employee_numero: string | null
  employee_nombre: string
  articulo: string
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
}

const EMPTY_MARKERS = new Set(["", "-", "--", "NINGUNO", "NINGUNA", "SIN LOCKER"])
const NO_APLICA_MARKERS = new Set(["N/A", "NA", "NO APLICA", "NOAPLICA"])
const VALID_SHIRT_SIZES = new Set(["XS", "CH", "S", "M", "G", "L", "XL", "XG", "XXL", "2XL", "3XL"])
const LOCKER_MIN = 1
const LOCKER_MAX = 999
const SHOE_MIN = 18
const SHOE_MAX = 35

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
    return { value: null, error: `Talla de playera inválida ("${cleaned}"). Permitidas: XS, S, M, L, XL, XXL, 2XL, 3XL (o CH, G, XG).` }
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

export function compareNumericText(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" })
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

export async function loadLockersWorkspaceData(): Promise<LockersWorkspaceData> {
  const [employees, lockers, sizes, stock, deliveries] = await Promise.all([
    fetchAllRows<LockerEmployee>(
      "employees",
      "id, numero, nombre, departamento, puesto, area, fecha_ingreso",
      query => query.order("departamento", { ascending: true, nullsFirst: false }).order("nombre", { ascending: true }),
    ),
    fetchAllRows<LockerRow>(
      "lockers",
      "numero, employee_id, updated_at",
      query => query.order("numero", { ascending: true }),
    ),
    fetchAllRows<EmployeeUniformSize>(
      "employee_uniform_sizes",
      "employee_id, talla_playera, talla_calzado, locker_no_aplica, ultima_entrega, updated_at",
    ),
    fetchAllRows<UniformStockRow>(
      "uniform_stock",
      "id, articulo, talla, cantidad, minimo, updated_at",
      query => query.order("articulo", { ascending: true }).order("talla", { ascending: true }),
    ),
    fetchAllRows<UniformDeliveryRow>(
      "uniform_deliveries",
      "id, employee_id, employee_numero, employee_nombre, articulo, talla, cantidad, motivo, ciclo, firma, delivered_at",
      query => query.order("delivered_at", { ascending: false }),
    ),
  ])

  return { employees, lockers, sizes, stock, deliveries }
}

export async function assignEmployeeLocker(
  employeeId: string,
  rawLocker: string,
): Promise<{ numero: string | null; noAplica: boolean }> {
  const checked = validateLockerNumber(rawLocker)
  if (checked.error) throw new Error(checked.error)
  const { value: numero, noAplica } = checked
  const userId = await currentUserId()
  const now = new Date().toISOString()

  if (numero) {
    const { data: existing, error: checkErr } = await supabase
      .from("lockers")
      .select("numero, employee_id")
      .eq("numero", numero)
      .maybeSingle()

    if (checkErr) throw new Error(describeSupabaseError(checkErr, "No se pudo verificar el locker."))
    if (existing?.employee_id && existing.employee_id !== employeeId) {
      const { data: holder } = await supabase
        .from("employees")
        .select("numero, nombre")
        .eq("id", existing.employee_id)
        .maybeSingle()
      const holderLabel = holder
        ? `${holder.numero ? `${holder.numero} · ` : ""}${holder.nombre}`
        : "otro empleado"
      throw new Error(`El locker ${numero} ya está ocupado por ${holderLabel}.`)
    }
  }

  // Libera el locker anterior del empleado (si tenía otro distinto) para respetar UNIQUE(employee_id).
  const releaseQuery = supabase
    .from("lockers")
    .update({ employee_id: null, updated_at: now, updated_by: userId })
    .eq("employee_id", employeeId)

  const { error: releaseErr } = numero
    ? await releaseQuery.neq("numero", numero)
    : await releaseQuery

  if (releaseErr) throw new Error(describeSupabaseError(releaseErr, "No se pudo liberar el locker anterior."))

  if (numero) {
    const { error: upsertErr } = await supabase
      .from("lockers")
      .upsert(
        { numero, employee_id: employeeId, updated_at: now, updated_by: userId },
        { onConflict: "numero" },
      )
    if (upsertErr) throw new Error(describeSupabaseError(upsertErr, "No se pudo asignar el locker."))
  }

  const { error: flagErr } = await supabase
    .from("employee_uniform_sizes")
    .upsert(
      { employee_id: employeeId, locker_no_aplica: noAplica, updated_at: now, updated_by: userId },
      { onConflict: "employee_id" },
    )
  if (flagErr) throw new Error(describeSupabaseError(flagErr, "No se pudo actualizar el estado del locker."))

  return { numero, noAplica }
}

export async function addAvailableLocker(rawLocker: string): Promise<LockerRow> {
  const checked = validateLockerNumber(rawLocker)
  if (checked.error) throw new Error(checked.error)
  if (!checked.value || checked.noAplica) throw new Error(`Escribe un número de locker del ${LOCKER_MIN} al ${LOCKER_MAX}.`)
  const numero = checked.value

  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from("lockers")
    .insert({ numero, employee_id: null, updated_at: now, updated_by: userId })
    .select("numero, employee_id, updated_at")
    .single()

  if (error) {
    if (error.code === "23505") throw new Error(`El locker ${numero} ya existe.`)
    throw new Error(describeSupabaseError(error, "No se pudo registrar el locker."))
  }
  return data as LockerRow
}

export async function deleteAvailableLocker(numero: string): Promise<void> {
  const { error } = await supabase
    .from("lockers")
    .delete()
    .eq("numero", numero)
    .is("employee_id", null)

  if (error) throw new Error(describeSupabaseError(error, "No se pudo eliminar el locker."))
}

export async function saveEmployeeUniformSizes(
  employeeId: string,
  tallaPlayera: string | null,
  tallaCalzado: string | null,
): Promise<EmployeeUniformSize> {
  const checkedShirt = validateShirtSize(tallaPlayera)
  if (checkedShirt.error) throw new Error(checkedShirt.error)
  const checkedShoe = validateShoeSize(tallaCalzado)
  if (checkedShoe.error) throw new Error(checkedShoe.error)

  const userId = await currentUserId()
  const now = new Date().toISOString()
  const payload = {
    employee_id: employeeId,
    talla_playera: checkedShirt.value,
    talla_calzado: checkedShoe.value,
    updated_at: now,
    updated_by: userId,
  }

  const { data, error } = await supabase
    .from("employee_uniform_sizes")
    .upsert(payload, { onConflict: "employee_id" })
    .select("employee_id, talla_playera, talla_calzado, locker_no_aplica, ultima_entrega, updated_at")
    .single()

  if (error) throw new Error(describeSupabaseError(error, "No se pudieron guardar las tallas."))
  return data as EmployeeUniformSize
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

export async function createUniformStockItem(
  articulo: string,
  talla: string,
  cantidad: number,
  minimo: number,
): Promise<UniformStockRow> {
  const cleanArticulo = articulo.trim()
  const cleanTalla = talla.trim().toUpperCase()
  if (!cleanArticulo) throw new Error("Escribe el nombre del artículo.")
  if (!cleanTalla) throw new Error("Escribe la talla.")
  if (!Number.isInteger(cantidad) || cantidad < 0) throw new Error("La existencia debe ser un número entero mayor o igual a 0.")
  if (!Number.isInteger(minimo) || minimo < 0) throw new Error("El stock debe ser un número entero mayor o igual a 0.")

  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from("uniform_stock")
    .insert({
      articulo: cleanArticulo,
      talla: cleanTalla,
      cantidad,
      minimo,
      updated_at: now,
      updated_by: userId,
    })
    .select("id, articulo, talla, cantidad, minimo, updated_at")
    .single()

  if (error) {
    if (error.code === "23505") throw new Error(`Ya existe ${cleanArticulo} en talla ${cleanTalla}.`)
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
    .select("id, articulo, talla, cantidad, minimo, updated_at")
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
): Promise<number> {
  const { data, error } = await supabase.rpc("deliver_uniform_item", {
    p_employee_id: employeeId,
    p_articulo: articulo,
    p_talla: talla,
    p_cantidad: cantidad,
    p_motivo: motivo,
    p_ciclo: ciclo,
    p_firma: firma,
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
