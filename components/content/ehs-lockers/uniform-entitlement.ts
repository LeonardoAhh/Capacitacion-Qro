import type { UniformDeliveryMotivo, UniformDeliveryRow } from "./lockers-data"

export const SHIRT_QUOTA = 3
export const SHOE_QUOTA = 1
const FIRST_DELIVERY_DAYS = 30
const UPCOMING_WINDOW_DAYS = 15

export interface EmployeeUniformEntitlement {
  hasFechaIngreso: boolean
  cycleKind: "ingreso" | "renovacion"
  cycleKey: string
  nextCycleKey: string
  cycleLabel: string
  dueDate: Date | null
  daysUntilDue: number | null
  shirtUsed: number
  shoeUsed: number
  shirtRemaining: number
  shoeRemaining: number
  lastDeliveryIso: string | null
  status: "pendiente" | "proximo" | "completo" | "sin_fecha"
}

function parseIsoDateLocal(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2]) - 1
  const d = Number(match[3])
  const date = new Date(y, m, d)
  return Number.isNaN(date.getTime()) ? null : date
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime())
  copy.setDate(copy.getDate() + days)
  return copy
}

function addYears(date: Date, years: number): Date {
  const targetYear = date.getFullYear() + years
  const lastDay = new Date(targetYear, date.getMonth() + 1, 0).getDate()
  return new Date(targetYear, date.getMonth(), Math.min(date.getDate(), lastDay))
}

function diffDays(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)
}

function completedYears(hireDate: Date, today: Date): number {
  let years = today.getFullYear() - hireDate.getFullYear()
  if (addYears(hireDate, years).getTime() > today.getTime()) years -= 1
  return Math.max(0, years)
}

function isShirtArticle(articulo: string): boolean {
  return articulo.trim().toLowerCase() === "playera"
}

function isShoeArticle(articulo: string): boolean {
  return articulo.trim().toLowerCase() === "calzado"
}

/** Calcula ciclo activo (30 días o aniversario anual) y cupo restante (3 playeras, 1 calzado). */
export function computeUniformEntitlement(
  fechaIngreso: string | null,
  employeeDeliveries: readonly UniformDeliveryRow[],
  manualLastDelivery: string | null = null,
  now: Date = new Date(),
): EmployeeUniformEntitlement {
  const today = startOfDay(now)
  const hireDate = fechaIngreso ? parseIsoDateLocal(fechaIngreso) : null

  let latestAutoIso: string | null = null
  for (const d of employeeDeliveries) {
    if (d.motivo === "venta") continue
    const iso = d.delivered_at.slice(0, 10)
    if (!latestAutoIso || iso > latestAutoIso) latestAutoIso = iso
  }

  const manualDate = manualLastDelivery ? parseIsoDateLocal(manualLastDelivery) : null
  const manualIso = manualDate ? manualLastDelivery!.slice(0, 10) : null
  const lastDeliveryIso =
    latestAutoIso && manualIso
      ? (latestAutoIso >= manualIso ? latestAutoIso : manualIso)
      : (latestAutoIso ?? manualIso)

  if (!hireDate) {
    return {
      hasFechaIngreso: false,
      cycleKind: "renovacion",
      cycleKey: "sin-fecha",
      nextCycleKey: "sin-fecha",
      cycleLabel: "Sin fecha de ingreso",
      dueDate: null,
      daysUntilDue: null,
      shirtUsed: 0,
      shoeUsed: 0,
      shirtRemaining: 0,
      shoeRemaining: 0,
      lastDeliveryIso,
      status: "sin_fecha",
    }
  }

  const years = completedYears(hireDate, today)
  let cycleKind: "ingreso" | "renovacion"
  let cycleKey: string
  let nextCycleKey: string
  let cycleLabel: string
  let dueDate: Date
  let cycleStartDate: Date

  if (years < 1) {
    cycleKind = "ingreso"
    cycleKey = "ingreso"
    nextCycleKey = "aniv-1"
    cycleLabel = "Nuevo ingreso (30 días)"
    dueDate = addDays(hireDate, FIRST_DELIVERY_DAYS)
    cycleStartDate = hireDate
  } else {
    cycleKind = "renovacion"
    cycleKey = `aniv-${years}`
    nextCycleKey = `aniv-${years + 1}`
    cycleLabel = years === 1 ? "Aniversario 1 año" : `Aniversario ${years} años`
    dueDate = addYears(hireDate, years)
    cycleStartDate = dueDate
  }

  let shirtUsed = 0
  let shoeUsed = 0
  for (const d of employeeDeliveries) {
    if (d.motivo === "venta") continue
    if (d.ciclo !== cycleKey) continue
    if (isShirtArticle(d.articulo)) shirtUsed += d.cantidad
    else if (isShoeArticle(d.articulo)) shoeUsed += d.cantidad
  }

  // Si hay fecha manual histórica dentro del ciclo actual, se considera entregado el ciclo completo.
  if (manualDate && startOfDay(manualDate).getTime() >= startOfDay(cycleStartDate).getTime()) {
    shirtUsed = Math.max(shirtUsed, SHIRT_QUOTA)
    shoeUsed = Math.max(shoeUsed, SHOE_QUOTA)
  }

  const shirtRemaining = Math.max(0, SHIRT_QUOTA - shirtUsed)
  const shoeRemaining = Math.max(0, SHOE_QUOTA - shoeUsed)
  const daysUntilDue = diffDays(today, dueDate)

  if (daysUntilDue > 0) {
    return {
      hasFechaIngreso: true,
      cycleKind,
      cycleKey,
      nextCycleKey,
      cycleLabel,
      dueDate,
      daysUntilDue,
      shirtUsed,
      shoeUsed,
      shirtRemaining,
      shoeRemaining,
      lastDeliveryIso,
      status: daysUntilDue <= UPCOMING_WINDOW_DAYS ? "proximo" : "completo",
    }
  }

  const hasPending = shirtRemaining > 0 || shoeRemaining > 0
  if (hasPending) {
    return {
      hasFechaIngreso: true,
      cycleKind,
      cycleKey,
      nextCycleKey,
      cycleLabel,
      dueDate,
      daysUntilDue,
      shirtUsed,
      shoeUsed,
      shirtRemaining,
      shoeRemaining,
      lastDeliveryIso,
      status: "pendiente",
    }
  }

  // Ciclo actual completo: revisa si falta poco para el siguiente aniversario.
  const nextDue = addYears(hireDate, years + 1)
  const daysToNext = diffDays(today, nextDue)
  return {
    hasFechaIngreso: true,
    cycleKind,
    cycleKey,
    nextCycleKey,
    cycleLabel,
    dueDate: daysToNext <= UPCOMING_WINDOW_DAYS ? nextDue : dueDate,
    daysUntilDue: daysToNext <= UPCOMING_WINDOW_DAYS ? daysToNext : daysUntilDue,
    shirtUsed,
    shoeUsed,
    shirtRemaining: 0,
    shoeRemaining: 0,
    lastDeliveryIso,
    status: daysToNext <= UPCOMING_WINDOW_DAYS ? "proximo" : "completo",
  }
}

/** Resuelve a qué ciclo se carga la entrega según motivo (desgaste adelantado pasa al próximo ciclo). */
export function resolveDeliveryCycle(
  entitlement: EmployeeUniformEntitlement,
  motivo: UniformDeliveryMotivo,
  articulo: "Playera" | "Calzado",
): string | null {
  if (motivo === "venta") return null
  if (motivo === "desgaste") {
    const remaining = articulo === "Playera" ? entitlement.shirtRemaining : entitlement.shoeRemaining
    return remaining > 0 ? entitlement.cycleKey : entitlement.nextCycleKey
  }
  return entitlement.cycleKey
}

export const MOTIVO_LABELS: Record<UniformDeliveryMotivo, string> = {
  ingreso: "Nuevo ingreso",
  renovacion: "Renovación",
  desgaste: "Cambio por desgaste",
  venta: "Venta",
}
