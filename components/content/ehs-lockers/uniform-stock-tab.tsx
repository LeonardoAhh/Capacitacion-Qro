"use client"

import { Fragment, useId, useMemo, useState, type CSSProperties } from "react"
import { CalendarClock, History, Minus, Package, PackageCheck, Plus, Shirt, Tag, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EmployeeCell } from "@/components/ui/employee-cell"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import { HeaderSearch } from "@/components/ui/header-search"
import { Input } from "@/components/ui/input"
import { RemovedTableRow } from "@/components/ui/removed-item"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SectionNavMobileAction } from "@/components/ui/section-nav-layout"
import { FirmaImagen } from "@/components/ui/signature-pad"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Pista } from "@/components/ui/tooltip"
import { PanelEmpty } from "@/components/dashboard-panel"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { notify } from "@/lib/notify"
import {
  cancelUniformDelivery,
  compareNumericText,
  createUniformStockItem,
  deleteUniformStockItem,
  deliverUniformItem,
  formatDateMask,
  isoToDisplayDate,
  parseDisplayDateToIso,
  saveEmployeeLastDeliveryDate,
  updateUniformStockItem,
  type EmployeeUniformSize,
  type LockerEmployee,
  type UniformDeliveryMotivo,
  type UniformDeliveryRow,
  type UniformStockRow,
} from "./lockers-data"
import {
  computeUniformEntitlement,
  MOTIVO_LABELS,
  resolveDeliveryCycle,
  SHIRT_QUOTA,
  SHOE_QUOTA,
} from "./uniform-entitlement"
import { UniformDeliverySignCard, type PendingUniformDelivery } from "./uniform-delivery-sign-card"
import { nombrePropio } from "@/lib/texto/nombre-propio"

const DELIVERY_DATE = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "short",
  year: "numeric",
})

const DELIVERY_DATETIME = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

function stockKey(articulo: string, talla: string): string {
  return `${articulo.trim().toLowerCase()}::${talla.trim().toLowerCase()}`
}

function motivoBadgeVariant(motivo: UniformDeliveryMotivo): "info" | "success" | "warning" | "outline" {
  if (motivo === "ingreso") return "info"
  if (motivo === "renovacion") return "success"
  if (motivo === "desgaste") return "warning"
  return "outline"
}

const PAGE_SIZE = 15
const DEFAULT_ARTICLES = ["Playera", "Calzado"]
const SHIRT_SIZE_ORDER = ["XS", "CH", "S", "M", "G", "L", "XL", "XG", "XXL", "2XL", "3XL"]

function compareSize(a: string, b: string): number {
  const ia = SHIRT_SIZE_ORDER.indexOf(a.toUpperCase())
  const ib = SHIRT_SIZE_ORDER.indexOf(b.toUpperCase())
  if (ia !== -1 && ib !== -1) return ia - ib
  if (ia !== -1) return -1
  if (ib !== -1) return 1
  return compareNumericText(a, b)
}

function stockStatusOf(row: Pick<UniformStockRow, "cantidad" | "minimo">): "agotado" | "bajo" | "ok" {
  if (row.cantidad <= 0) return "agotado"
  if (row.minimo > 0 && row.cantidad <= row.minimo) return "bajo"
  return "ok"
}

interface StockInlineRowProps {
  row: UniformStockRow
  canEdit: boolean
  onUpdate: (id: string, patch: { cantidad?: number; minimo?: number }) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

function StockInlineRow({ row, canEdit, onUpdate, onDelete }: StockInlineRowProps) {
  const [qtyDraft, setQtyDraft] = useState(String(row.cantidad))
  const [minDraft, setMinDraft] = useState(String(row.minimo))
  const [saving, setSaving] = useState(false)

  const [prevPersisted, setPrevPersisted] = useState({ cantidad: row.cantidad, minimo: row.minimo })
  if (prevPersisted.cantidad !== row.cantidad || prevPersisted.minimo !== row.minimo) {
    setPrevPersisted({ cantidad: row.cantidad, minimo: row.minimo })
    setQtyDraft(String(row.cantidad))
    setMinDraft(String(row.minimo))
  }

  const commitPatch = async (patch: { cantidad?: number; minimo?: number }) => {
    setSaving(true)
    try {
      await onUpdate(row.id, patch)
    } catch (err) {
      setQtyDraft(String(row.cantidad))
      setMinDraft(String(row.minimo))
      notify.error(err instanceof Error ? err.message : "No se pudo actualizar el stock.")
    } finally {
      setSaving(false)
    }
  }

  const commitQty = () => {
    const parsed = Number.parseInt(qtyDraft, 10)
    if (!Number.isInteger(parsed) || parsed < 0) {
      setQtyDraft(String(row.cantidad))
      return
    }
    if (parsed === row.cantidad) return
    commitPatch({ cantidad: parsed })
  }

  const commitMin = () => {
    const parsed = Number.parseInt(minDraft, 10)
    if (!Number.isInteger(parsed) || parsed < 0) {
      setMinDraft(String(row.minimo))
      return
    }
    if (parsed === row.minimo) return
    commitPatch({ minimo: parsed })
  }

  const stepQty = (delta: number) => {
    const next = Math.max(0, row.cantidad + delta)
    if (next === row.cantidad) return
    setQtyDraft(String(next))
    commitPatch({ cantidad: next })
  }

  const status = stockStatusOf(row)

  return (
    <TableRow>
      <TableCell className="truncate py-1.5 text-label-sm text-foreground">{row.articulo}</TableCell>
      <TableCell className="py-1.5">
        <Badge variant="outline" size="sm" className="tabular-nums">{row.talla}</Badge>
      </TableCell>
      <TableCell className="py-1.5">
        <div className="flex items-center gap-1">
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || row.cantidad <= 0}
              aria-label={`Restar 1 a ${row.articulo} talla ${row.talla}`}
              onClick={() => stepQty(-1)}
              className="relative touch-target w-(--control-height-sm) px-0"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          <Input
            type="number"
            min={0}
            step={1}
            value={qtyDraft}
            disabled={!canEdit || saving}
            aria-label={`Existencia de ${row.articulo} talla ${row.talla}`}
            onChange={e => setQtyDraft(e.target.value)}
            onBlur={commitQty}
            onKeyDown={e => {
              if (e.key === "Enter") e.currentTarget.blur()
              if (e.key === "Escape") {
                setQtyDraft(String(row.cantidad))
                e.currentTarget.blur()
              }
            }}
            className="w-20 text-center tabular-nums md:h-(--control-height-sm)"
          />
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              aria-label={`Sumar 1 a ${row.articulo} talla ${row.talla}`}
              onClick={() => stepQty(1)}
              className="relative touch-target w-(--control-height-sm) px-0"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          {saving && <Spinner className="size-3.5 text-muted-foreground" label="Guardando stock" />}
        </div>
      </TableCell>
      <TableCell className="py-1.5">
        <Input
          type="number"
          min={0}
          step={1}
          value={minDraft}
          disabled={!canEdit || saving}
          aria-label={`Stock de ${row.articulo} talla ${row.talla}`}
          onChange={e => setMinDraft(e.target.value)}
          onBlur={commitMin}
          onKeyDown={e => {
            if (e.key === "Enter") e.currentTarget.blur()
            if (e.key === "Escape") {
              setMinDraft(String(row.minimo))
              e.currentTarget.blur()
            }
          }}
          className="w-20 text-center tabular-nums md:h-(--control-height-sm)"
        />
      </TableCell>
      <TableCell className="py-1.5">
        {status === "agotado" ? (
          <Badge variant="destructive" size="sm">Agotado</Badge>
        ) : status === "bajo" ? (
          <Badge variant="warning" size="sm">Bajo stock</Badge>
        ) : (
          <Badge variant="success" size="sm">Disponible</Badge>
        )}
      </TableCell>
      {canEdit && (
        <TableCell className="py-0 text-right">
          <Pista texto="Eliminar talla del inventario">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              aria-label={`Eliminar ${row.articulo} talla ${row.talla}`}
              onClick={() => onDelete(row.id)}
              className="relative touch-target w-(--control-height-sm) px-0 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </Pista>
        </TableCell>
      )}
    </TableRow>
  )
}

function LastDeliveryDateInput({
  employeeId,
  employeeName,
  lastDeliveryIso,
  canEdit,
  onSave,
}: {
  employeeId: string
  employeeName: string
  lastDeliveryIso: string | null
  canEdit: boolean
  onSave: (employeeId: string, isoDate: string | null) => Promise<void>
}) {
  const persisted = isoToDisplayDate(lastDeliveryIso)
  const [draft, setDraft] = useState(persisted)
  const [saving, setSaving] = useState(false)
  const [prevPersisted, setPrevPersisted] = useState(persisted)

  if (prevPersisted !== persisted) {
    setPrevPersisted(persisted)
    setDraft(persisted)
  }

  const commit = async () => {
    const parsed = parseDisplayDateToIso(draft)
    if (parsed.error) {
      setDraft(persisted)
      notify.error(parsed.error)
      return
    }
    const nextDisplay = isoToDisplayDate(parsed.iso)
    if (nextDisplay === persisted) {
      if (draft !== persisted) setDraft(persisted)
      return
    }
    setSaving(true)
    try {
      await onSave(employeeId, parsed.iso)
      setDraft(nextDisplay)
    } catch (err) {
      setDraft(persisted)
      notify.error(err instanceof Error ? err.message : "No se pudo guardar la fecha.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <Input
        inputMode="numeric"
        value={draft}
        disabled={!canEdit || saving}
        placeholder="dd/mm/aaaa"
        maxLength={10}
        aria-label={`Última entrega de ${nombrePropio(employeeName)}`}
        onChange={e => setDraft(formatDateMask(e.target.value))}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === "Enter") e.currentTarget.blur()
          if (e.key === "Escape") {
            setDraft(persisted)
            e.currentTarget.blur()
          }
        }}
        className="w-28 tabular-nums md:h-(--control-height-sm)"
      />
      {saving && <Spinner className="size-3.5 text-muted-foreground" label="Guardando fecha" />}
    </div>
  )
}

interface DeliveryGroup {
  key: string
  dateIso: string
  latestDeliveredAt: string
  employeeNumero: string | null
  employeeNombre: string
  motivo: UniformDeliveryMotivo
  firma: string | null
  items: UniformDeliveryRow[]
}

interface UniformStockTabProps {
  employees: LockerEmployee[]
  sizes: EmployeeUniformSize[]
  stock: UniformStockRow[]
  deliveries: UniformDeliveryRow[]
  canEdit: boolean
  onRefresh: () => Promise<void>
}

export function UniformStockTab({ employees, sizes, stock, deliveries, canEdit, onRefresh }: UniformStockTabProps) {
  const articlesListId = useId()
  const [subTab, setSubTab] = useState<"existencias" | "pendientes" | "entregas">("existencias")
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [pendingFilters, setPendingFilters] = useState<Filter[]>([])
  const [deliveryFilters, setDeliveryFilters] = useState<Filter[]>([])
  const [page, setPage] = useState(1)
  const [pendingPage, setPendingPage] = useState(1)
  const [deliveryPage, setDeliveryPage] = useState(1)
  const [stockCardRef, stockRows] = useFilasQueCaben(PAGE_SIZE)
  const [pendingCardRef, pendingRows] = useFilasQueCaben(PAGE_SIZE)
  const [deliveryCardRef, deliveryRows] = useFilasQueCaben(PAGE_SIZE)
  const [pendingDelivery, setPendingDelivery] = useState<PendingUniformDelivery | null>(null)
  const [viewingGroup, setViewingGroup] = useState<DeliveryGroup | null>(null)
  const [delivering, setDelivering] = useState(false)
  const [cancelingKey, setCancelingKey] = useState<string | null>(null)
  const [removedStockIds, setRemovedStockIds] = useState<ReadonlySet<string>>(() => new Set())
  const [removedDeliveryKeys, setRemovedDeliveryKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [articulo, setArticulo] = useState("")
  const [talla, setTalla] = useState("")
  const [cantidad, setCantidad] = useState("0")
  const [minimo, setMinimo] = useState("0")
  const [adding, setAdding] = useState(false)

  const articleSuggestions = useMemo(() => {
    const set = new Set<string>(DEFAULT_ARTICLES)
    for (const row of stock) set.add(row.articulo)
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"))
  }, [stock])

  const existingArticles = useMemo(() => {
    const set = new Set<string>()
    for (const row of stock) set.add(row.articulo)
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"))
  }, [stock])

  const filterFields = useMemo<FilterFieldDef[]>(
    () => [
      {
        id: "articulo",
        label: "Artículo",
        icon: <Shirt className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: existingArticles.map(a => ({ value: a, label: a })),
      },
      {
        id: "estado",
        label: "Estado",
        icon: <Tag className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: [
          { value: "agotado", label: "Agotado" },
          { value: "bajo", label: "Bajo stock" },
          { value: "ok", label: "Disponible" },
        ],
      },
    ],
    [existingArticles],
  )

  const filteredStock = useMemo(() => {
    const query = search.trim().toLowerCase()

    return stock
      .filter(row => {
        const status = stockStatusOf(row)

        if (!matchesFilterTokens(filters, field => (field === "articulo" ? row.articulo : status))) {
          return false
        }

        if (query) {
          const haystack = `${row.articulo} ${row.talla}`.toLowerCase()
          if (!haystack.includes(query)) return false
        }

        return true
      })
      .sort((a, b) => {
        const byArt = a.articulo.localeCompare(b.articulo, "es")
        if (byArt !== 0) return byArt
        return compareSize(a.talla, b.talla)
      })
  }, [filters, search, stock])

  const articleStats = useMemo(() => {
    const map = new Map<string, { totalPiezas: number; totalTallas: number }>()
    for (const row of filteredStock) {
      const current = map.get(row.articulo) ?? { totalPiezas: 0, totalTallas: 0 }
      current.totalPiezas += row.cantidad
      current.totalTallas += 1
      map.set(row.articulo, current)
    }
    return map
  }, [filteredStock])

  const stockPageSize = Math.max(5, stockRows - 2)
  const totalPages = Math.max(1, Math.ceil(filteredStock.length / stockPageSize))
  const safePage = Math.min(page, totalPages)

  const groupedStock = useMemo(() => {
    const start = (safePage - 1) * stockPageSize
    const slice = filteredStock.slice(start, start + stockPageSize)
    const groups = new Map<string, UniformStockRow[]>()
    for (const row of slice) {
      const list = groups.get(row.articulo) ?? []
      list.push(row)
      groups.set(row.articulo, list)
    }
    return Array.from(groups.entries()).map(([art, rows]) => {
      const stat = articleStats.get(art)
      return {
        articulo: art,
        totalPiezas: stat?.totalPiezas ?? 0,
        totalTallas: stat?.totalTallas ?? rows.length,
        rows,
      }
    })
  }, [articleStats, filteredStock, safePage, stockPageSize])

  const pendingFilterFields = useMemo<FilterFieldDef[]>(
    () => [
      {
        id: "estado",
        label: "Estado",
        icon: <CalendarClock className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: [
          { value: "pendiente", label: "Pendiente" },
          { value: "proximo", label: "Próximo (15 días)" },
          { value: "completo", label: "Completo" },
        ],
      },
      {
        id: "ciclo",
        label: "Ciclo",
        icon: <Tag className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: [
          { value: "ingreso", label: "Nuevo ingreso" },
          { value: "renovacion", label: "Renovación" },
        ],
      },
    ],
    [],
  )

  const deliveryFilterFields = useMemo<FilterFieldDef[]>(
    () => [
      {
        id: "motivo",
        label: "Motivo",
        icon: <Tag className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: [
          { value: "ingreso", label: "Nuevo ingreso" },
          { value: "renovacion", label: "Renovación" },
          { value: "desgaste", label: "Cambio por desgaste" },
          { value: "venta", label: "Venta" },
        ],
      },
    ],
    [],
  )

  const sizeByEmployee = useMemo(() => {
    const map = new Map<string, EmployeeUniformSize>()
    for (const s of sizes) map.set(s.employee_id, s)
    return map
  }, [sizes])

  const stockQtyByKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of stock) map.set(stockKey(row.articulo, row.talla), row.cantidad)
    return map
  }, [stock])

  const deliveriesByEmployee = useMemo(() => {
    const map = new Map<string, UniformDeliveryRow[]>()
    for (const d of deliveries) {
      if (!d.employee_id) continue
      const list = map.get(d.employee_id) ?? []
      list.push(d)
      map.set(d.employee_id, list)
    }
    return map
  }, [deliveries])

  const pendingList = useMemo(() => {
    const query = search.trim().toLowerCase()
    const hasExplicitStatus = pendingFilters.some(f => f.field === "estado" && f.values.length > 0)
    const statusOrder = { pendiente: 0, proximo: 1, completo: 2, sin_fecha: 3 } as const

    return employees
      .map(emp => {
        const size = sizeByEmployee.get(emp.id) ?? null
        return {
          emp,
          size,
          entitlement: computeUniformEntitlement(
            emp.fecha_ingreso,
            deliveriesByEmployee.get(emp.id) ?? [],
            size?.ultima_entrega ?? null,
          ),
        }
      })
      .filter(({ emp, entitlement }) => {
        if (!entitlement.hasFechaIngreso) return false
        if (!hasExplicitStatus && !query && entitlement.status === "completo") return false
        if (
          !matchesFilterTokens(pendingFilters, field =>
            field === "estado" ? entitlement.status : entitlement.cycleKind,
          )
        ) {
          return false
        }
        if (query) {
          const haystack = `${emp.numero ?? ""} ${emp.nombre} ${emp.departamento ?? ""} ${entitlement.cycleLabel}`.toLowerCase()
          if (!haystack.includes(query)) return false
        }
        return true
      })
      .sort((a, b) => {
        const byStatus = statusOrder[a.entitlement.status] - statusOrder[b.entitlement.status]
        if (byStatus !== 0) return byStatus
        const timeA = a.entitlement.dueDate?.getTime() ?? 0
        const timeB = b.entitlement.dueDate?.getTime() ?? 0
        if (timeA !== timeB) return timeA - timeB
        return a.emp.nombre.localeCompare(b.emp.nombre, "es")
      })
  }, [deliveriesByEmployee, employees, pendingFilters, search, sizeByEmployee])

  const pendingTotalPages = Math.max(1, Math.ceil(pendingList.length / pendingRows))
  const safePendingPage = Math.min(pendingPage, pendingTotalPages)
  const paginatedPending = useMemo(() => {
    const start = (safePendingPage - 1) * pendingRows
    return pendingList.slice(start, start + pendingRows)
  }, [pendingList, pendingRows, safePendingPage])

  const groupedDeliveries = useMemo<DeliveryGroup[]>(() => {
    const query = search.trim().toLowerCase()
    const groups = new Map<string, DeliveryGroup>()

    for (const d of deliveries) {
      if (!matchesFilterTokens(deliveryFilters, () => d.motivo)) continue
      const dateIso = d.delivered_at.slice(0, 10)
      const key = `${d.employee_id ?? d.employee_nombre}::${dateIso}::${d.motivo}`
      const existing = groups.get(key)
      if (existing) {
        existing.items.push(d)
        if (!existing.firma && d.firma) existing.firma = d.firma
        if (d.delivered_at > existing.latestDeliveredAt) existing.latestDeliveredAt = d.delivered_at
      } else {
        groups.set(key, {
          key,
          dateIso,
          latestDeliveredAt: d.delivered_at,
          employeeNumero: d.employee_numero,
          employeeNombre: d.employee_nombre,
          motivo: d.motivo,
          firma: d.firma,
          items: [d],
        })
      }
    }

    const list = Array.from(groups.values())
    if (!query) return list
    return list.filter(group => {
      const itemsText = group.items.map(i => `${i.articulo} ${i.talla}`).join(" ")
      const haystack = `${group.employeeNumero ?? ""} ${group.employeeNombre} ${itemsText} ${MOTIVO_LABELS[group.motivo]}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [deliveries, deliveryFilters, search])

  const handleSaveLastDeliveryDate = async (employeeId: string, isoDate: string | null) => {
    await saveEmployeeLastDeliveryDate(employeeId, isoDate)
    await onRefresh()
    notify.success(isoDate ? "Última entrega guardada." : "Fecha de última entrega borrada.")
  }

  const handleConfirmPendingDeliver = async (firmaSvg: string) => {
    if (!pendingDelivery) return
    setDelivering(true)
    try {
      const remaining = await deliverUniformItem(
        pendingDelivery.employeeId,
        pendingDelivery.articulo,
        pendingDelivery.talla,
        pendingDelivery.cantidad,
        pendingDelivery.motivo,
        pendingDelivery.ciclo,
        firmaSvg,
      )
      await onRefresh()
      notify.success(
        `${MOTIVO_LABELS[pendingDelivery.motivo]}: ${pendingDelivery.cantidad} ${pendingDelivery.articulo} ${pendingDelivery.talla}. Quedan ${remaining} en stock.`,
      )
      setPendingDelivery(null)
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo registrar la entrega.")
    } finally {
      setDelivering(false)
    }
  }

  const deliveryTotalPages = Math.max(1, Math.ceil(groupedDeliveries.length / deliveryRows))
  const safeDeliveryPage = Math.min(deliveryPage, deliveryTotalPages)
  const paginatedDeliveries = useMemo(() => {
    const start = (safeDeliveryPage - 1) * deliveryRows
    return groupedDeliveries.slice(start, start + deliveryRows)
  }, [deliveryRows, groupedDeliveries, safeDeliveryPage])

  const handleCancelDeliveryGroup = async (group: DeliveryGroup) => {
    setCancelingKey(group.key)
    try {
      for (const item of group.items) {
        await cancelUniformDelivery(item.id)
      }
      if (viewingGroup?.key === group.key) setViewingGroup(null)
      setRemovedDeliveryKeys(prev => new Set(prev).add(group.key))
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo anular la entrega.")
    } finally {
      setCancelingKey(null)
    }
  }

  const finishRemoveDeliveryGroup = async (key: string) => {
    await onRefresh()
    setRemovedDeliveryKeys(prev => {
      const next = new Set(prev)
      next.delete(key)
      return next
    })
  }

  const handleAdd = async () => {
    const parsedQty = Number.parseInt(cantidad, 10)
    const parsedMin = Number.parseInt(minimo, 10)
    setAdding(true)
    try {
      await createUniformStockItem(
        articulo,
        talla,
        Number.isNaN(parsedQty) ? 0 : parsedQty,
        Number.isNaN(parsedMin) ? 0 : parsedMin,
      )
      setTalla("")
      setCantidad("0")
      await onRefresh()
      notify.success("Registro agregado al stock.")
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo agregar al stock.")
    } finally {
      setAdding(false)
    }
  }

  const handleUpdate = async (id: string, patch: { cantidad?: number; minimo?: number }) => {
    await updateUniformStockItem(id, patch)
    await onRefresh()
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteUniformStockItem(id)
      setRemovedStockIds(prev => new Set(prev).add(id))
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo eliminar el registro.")
    }
  }

  const finishRemoveStock = async (id: string) => {
    await onRefresh()
    setRemovedStockIds(prev => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  return (
    <div className="space-y-4">
      <HeaderSearch
        label="Buscar artículo, talla o empleado"
        value={search}
        onValueChange={val => {
          setSearch(val)
          setPage(1)
          setPendingPage(1)
          setDeliveryPage(1)
        }}
        placeholder="Buscar artículo, talla o empleado…"
      />

      <datalist id={articlesListId}>
        {articleSuggestions.map(a => (
          <option key={a} value={a} />
        ))}
      </datalist>

      <Tabs value={subTab} onValueChange={v => setSubTab(v as "existencias" | "pendientes" | "entregas")}>
        <div className="flex flex-wrap items-center gap-3">
          <TabsList>
            <TabsTrigger value="existencias">
              <Package aria-hidden="true" />
              Existencias
            </TabsTrigger>
            <TabsTrigger value="pendientes">
              <CalendarClock aria-hidden="true" />
              Pendientes
            </TabsTrigger>
            <TabsTrigger value="entregas">
              <History aria-hidden="true" />
              Entregas
            </TabsTrigger>
          </TabsList>

          {subTab === "existencias" && (
            <>
              <div className="hidden md:contents">
                <FilterBar
                  fields={filterFields}
                  value={filters}
                  onChange={next => {
                    setFilters(next)
                    setPage(1)
                  }}
                />
              </div>
              <SectionNavMobileAction>
                <div className="md:hidden">
                  <FilterBar
                    fields={filterFields}
                    value={filters}
                    onChange={next => {
                      setFilters(next)
                      setPage(1)
                    }}
                  />
                </div>
              </SectionNavMobileAction>
            </>
          )}
          {subTab === "pendientes" && (
            <>
              <div className="hidden md:contents">
                <FilterBar
                  fields={pendingFilterFields}
                  value={pendingFilters}
                  onChange={next => {
                    setPendingFilters(next)
                    setPendingPage(1)
                  }}
                />
              </div>
              <SectionNavMobileAction>
                <div className="md:hidden">
                  <FilterBar
                    fields={pendingFilterFields}
                    value={pendingFilters}
                    onChange={next => {
                      setPendingFilters(next)
                      setPendingPage(1)
                    }}
                  />
                </div>
              </SectionNavMobileAction>
            </>
          )}
          {subTab === "entregas" && (
            <>
              <div className="hidden md:contents">
                <FilterBar
                  fields={deliveryFilterFields}
                  value={deliveryFilters}
                  onChange={next => {
                    setDeliveryFilters(next)
                    setDeliveryPage(1)
                  }}
                />
              </div>
              <SectionNavMobileAction>
                <div className="md:hidden">
                  <FilterBar
                    fields={deliveryFilterFields}
                    value={deliveryFilters}
                    onChange={next => {
                      setDeliveryFilters(next)
                      setDeliveryPage(1)
                    }}
                  />
                </div>
              </SectionNavMobileAction>
            </>
          )}
        </div>

        <TabsContent value="existencias" className="mt-4 space-y-4">

      {canEdit && (
        <Card className="p-3">
          <form
            onSubmit={e => {
              e.preventDefault()
              handleAdd()
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <label htmlFor="stock-articulo" className="block text-body-sm text-muted-foreground">
                Artículo
              </label>
              <Input
                id="stock-articulo"
                list={articlesListId}
                value={articulo}
                disabled={adding}
                placeholder="Playera, Calzado, Pantalón…"
                onChange={e => setArticulo(e.target.value)}
                className="md:h-(--control-height-sm)"
              />
            </div>
            <div className="w-full space-y-1 lg:w-28">
              <label htmlFor="stock-talla" className="block text-body-sm text-muted-foreground">
                Talla
              </label>
              <Input
                id="stock-talla"
                value={talla}
                disabled={adding}
                placeholder="M, L, 26…"
                onChange={e => setTalla(e.target.value)}
                className="uppercase md:h-(--control-height-sm)"
              />
            </div>
            <div className="w-full space-y-1 lg:w-28">
              <label htmlFor="stock-cantidad" className="block text-body-sm text-muted-foreground">
                Existencia
              </label>
              <Input
                id="stock-cantidad"
                type="number"
                min={0}
                step={1}
                value={cantidad}
                disabled={adding}
                onChange={e => setCantidad(e.target.value)}
                className="tabular-nums md:h-(--control-height-sm)"
              />
            </div>
            <div className="w-full space-y-1 lg:w-28">
              <label htmlFor="stock-minimo" className="block text-body-sm text-muted-foreground">
                Stock
              </label>
              <Input
                id="stock-minimo"
                type="number"
                min={0}
                step={1}
                value={minimo}
                disabled={adding}
                onChange={e => setMinimo(e.target.value)}
                className="tabular-nums md:h-(--control-height-sm)"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              loading={adding}
              disabled={!articulo.trim() || !talla.trim()}
              className="sm:col-span-2 lg:w-auto"
            >
              <Plus aria-hidden="true" />
              Agregar
            </Button>
          </form>
        </Card>
      )}

      {groupedStock.length === 0 ? (
        <Card>
          <PanelEmpty
            icon={<Package className="size-6 text-muted-foreground" aria-hidden="true" />}
            title="Sin uniformes en inventario."
            hint={
              canEdit
                ? "Registra el primer artículo y talla arriba para llevar las existencias."
                : "Aún no hay existencias registradas."
            }
          />
        </Card>
      ) : (
        <Card ref={stockCardRef} className="overflow-hidden">
          <Table
            className="table-fixed min-w-(--data-table-min)"
            style={{ "--data-table-min": canEdit ? "48rem" : "44rem" } as CSSProperties}
          >
            <caption className="sr-only">Stock de uniformes</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className="text-eyebrow uppercase">Artículo</TableHead>
                <TableHead scope="col" className="w-24 text-eyebrow uppercase">Talla</TableHead>
                <TableHead scope="col" className="w-44 text-eyebrow uppercase">Existencia</TableHead>
                <TableHead scope="col" className="w-28 text-eyebrow uppercase">Stock</TableHead>
                <TableHead scope="col" className="w-32 text-eyebrow uppercase">Estado</TableHead>
                {canEdit && <TableHead scope="col" className="w-16 text-right text-eyebrow uppercase">Acción</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupedStock.map(group => (
                <Fragment key={group.articulo}>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableCell colSpan={canEdit ? 6 : 5} className="py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-eyebrow uppercase text-foreground">{group.articulo}</span>
                        <span className="text-body-sm tabular-nums text-muted-foreground">
                          {group.totalPiezas} piezas en {group.totalTallas} {group.totalTallas === 1 ? "talla" : "tallas"}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                  {group.rows.map(row =>
                    removedStockIds.has(row.id) ? (
                      <RemovedTableRow
                        key={row.id}
                        colSpan={canEdit ? 6 : 5}
                        label={`${row.articulo} ${row.talla} eliminado del stock`}
                        onDone={() => finishRemoveStock(row.id)}
                      />
                    ) : (
                      <StockInlineRow
                        key={row.id}
                        row={row}
                        canEdit={canEdit}
                        onUpdate={handleUpdate}
                        onDelete={handleDelete}
                      />
                    ),
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            page={safePage}
            pageSize={stockPageSize}
            total={filteredStock.length}
            onPageChange={setPage}
            label="Paginación de stock de uniformes"
          />
        </Card>
      )}
        </TabsContent>

        <TabsContent value="pendientes" className="mt-4 space-y-3">
          {pendingDelivery && (
            <UniformDeliverySignCard
              pending={pendingDelivery}
              submitting={delivering}
              onConfirm={handleConfirmPendingDeliver}
              onCancel={() => setPendingDelivery(null)}
            />
          )}
          {paginatedPending.length === 0 ? (
            <Card>
              <PanelEmpty
                icon={<CalendarClock className="size-6 text-muted-foreground" aria-hidden="true" />}
                title="Sin entregas pendientes o próximas."
                hint="Aquí aparecen empleados al cumplir 30 días de ingreso o en su aniversario anual."
              />
            </Card>
          ) : (
            <Card ref={pendingCardRef} className="overflow-hidden">
              <Table
                className="table-fixed min-w-(--data-table-min)"
                style={{ "--data-table-min": canEdit ? "54rem" : "50rem" } as CSSProperties}
              >
                <caption className="sr-only">Entregas pendientes de uniformes por 30 días y aniversario</caption>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className="text-eyebrow uppercase">Empleado</TableHead>
                    <TableHead scope="col" className="w-40 text-eyebrow uppercase">Ciclo</TableHead>
                    <TableHead scope="col" className="w-28 text-eyebrow uppercase">Playeras (3)</TableHead>
                    <TableHead scope="col" className="w-28 text-eyebrow uppercase">Calzado (1)</TableHead>
                    <TableHead scope="col" className="w-36 text-eyebrow uppercase">Última entrega</TableHead>
                    <TableHead scope="col" className="w-28 text-eyebrow uppercase">Estado</TableHead>
                    {canEdit && <TableHead scope="col" className="w-20 text-right text-eyebrow uppercase">Entregar</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedPending.map(({ emp, size, entitlement }) => {
                    const playera = size?.talla_playera ?? ""
                    const calzado = size?.talla_calzado ?? ""
                    const shirtStock = playera ? (stockQtyByKey.get(stockKey("Playera", playera)) ?? 0) : 0
                    const shoeStock = calzado ? (stockQtyByKey.get(stockKey("Calzado", calzado)) ?? 0) : 0
                    const shirtQtyToGive = Math.min(entitlement.shirtRemaining, shirtStock)
                    const shoeQtyToGive = Math.min(entitlement.shoeRemaining, shoeStock)
                    const canDeliverAny =
                      entitlement.status === "pendiente" &&
                      ((Boolean(playera) && entitlement.shirtRemaining > 0) ||
                        (Boolean(calzado) && entitlement.shoeRemaining > 0))

                    return (
                      <TableRow key={emp.id}>
                        <TableCell className="py-1.5">
                          <EmployeeCell
                            numero={emp.numero}
                            nombre={emp.nombre}
                            hidden={[{ text: emp.departamento ? nombrePropio(emp.departamento) : null, from: "lg" }]}
                          />
                        </TableCell>
                        <TableCell className="py-1.5">
                          <span className="block truncate text-body-md text-foreground">{entitlement.cycleLabel}</span>
                          {entitlement.dueDate && (
                            <span className="block text-body-sm tabular-nums text-muted-foreground">
                              {DELIVERY_DATE.format(entitlement.dueDate)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-1.5 text-body-sm tabular-nums text-foreground">
                          {entitlement.shirtUsed}/{SHIRT_QUOTA}
                          {playera ? <span className="text-muted-foreground"> · {playera}</span> : null}
                        </TableCell>
                        <TableCell className="py-1.5 text-body-sm tabular-nums text-foreground">
                          {entitlement.shoeUsed}/{SHOE_QUOTA}
                          {calzado ? <span className="text-muted-foreground"> · {calzado}</span> : null}
                        </TableCell>
                        <TableCell className="py-1.5">
                          <LastDeliveryDateInput
                            employeeId={emp.id}
                            employeeName={emp.nombre}
                            lastDeliveryIso={entitlement.lastDeliveryIso}
                            canEdit={canEdit}
                            onSave={handleSaveLastDeliveryDate}
                          />
                        </TableCell>
                        <TableCell className="py-1.5">
                          {entitlement.status === "pendiente" ? (
                            <Badge variant="warning" size="sm">Pendiente</Badge>
                          ) : entitlement.status === "proximo" ? (
                            <Badge variant="info" size="sm">
                              En {entitlement.daysUntilDue}d
                            </Badge>
                          ) : (
                            <Badge variant="success" size="sm">Completo</Badge>
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="py-0 text-right">
                            <DropdownMenu>
                              <Pista
                                texto={
                                  canDeliverAny
                                    ? "Firmar y entregar uniforme"
                                    : entitlement.status !== "pendiente"
                                      ? "Sin prendas pendientes en este ciclo"
                                      : "Captura talla de playera o calzado primero"
                                }
                              >
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={!canDeliverAny}
                                    aria-label={`Entregar uniforme a ${nombrePropio(emp.nombre)}`}
                                    className="relative touch-target w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground"
                                  >
                                    <PackageCheck className="size-4" aria-hidden="true" />
                                  </Button>
                                </DropdownMenuTrigger>
                              </Pista>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel>{MOTIVO_LABELS[entitlement.cycleKind]}</DropdownMenuLabel>
                                {playera && entitlement.shirtRemaining > 0 && (
                                  <DropdownMenuItem
                                    disabled={shirtQtyToGive <= 0}
                                    onSelect={() =>
                                      setPendingDelivery({
                                        employeeId: emp.id,
                                        employeeNumero: emp.numero,
                                        employeeNombre: emp.nombre,
                                        articulo: "Playera",
                                        talla: playera,
                                        cantidad: shirtQtyToGive,
                                        motivo: entitlement.cycleKind,
                                        ciclo: resolveDeliveryCycle(entitlement, entitlement.cycleKind, "Playera"),
                                      })
                                    }
                                    className="justify-between gap-4"
                                  >
                                    <span>
                                      Playera {playera} (-{shirtQtyToGive || entitlement.shirtRemaining})
                                    </span>
                                    <span className="text-body-sm tabular-nums text-muted-foreground">
                                      Disp: {shirtStock}
                                    </span>
                                  </DropdownMenuItem>
                                )}
                                {calzado && entitlement.shoeRemaining > 0 && (
                                  <DropdownMenuItem
                                    disabled={shoeQtyToGive <= 0}
                                    onSelect={() =>
                                      setPendingDelivery({
                                        employeeId: emp.id,
                                        employeeNumero: emp.numero,
                                        employeeNombre: emp.nombre,
                                        articulo: "Calzado",
                                        talla: calzado,
                                        cantidad: shoeQtyToGive,
                                        motivo: entitlement.cycleKind,
                                        ciclo: resolveDeliveryCycle(entitlement, entitlement.cycleKind, "Calzado"),
                                      })
                                    }
                                    className="justify-between gap-4"
                                  >
                                    <span>Calzado {calzado} (-1)</span>
                                    <span className="text-body-sm tabular-nums text-muted-foreground">
                                      Disp: {shoeStock}
                                    </span>
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <TablePagination
                page={safePendingPage}
                pageSize={pendingRows}
                total={pendingList.length}
                onPageChange={setPendingPage}
                label="Paginación de entregas pendientes"
              />
            </Card>
          )}
        </TabsContent>

        <TabsContent value="entregas" className="mt-4">
          {groupedDeliveries.length === 0 ? (
            <Card>
              <PanelEmpty
                icon={<History className="size-6 text-muted-foreground" aria-hidden="true" />}
                title="Sin entregas registradas."
                hint="Usa Entregar en Lockers y tallas o en Pendientes para descontar stock y guardar el historial."
              />
            </Card>
          ) : (
            <Card ref={deliveryCardRef} className="overflow-hidden">
              <Table
                className="table-fixed min-w-(--data-table-min)"
                style={{ "--data-table-min": canEdit ? "54rem" : "50rem" } as CSSProperties}
              >
                <caption className="sr-only">Historial de entregas de uniformes</caption>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className="w-28 text-eyebrow uppercase">Fecha</TableHead>
                    <TableHead scope="col" className="text-eyebrow uppercase">Empleado</TableHead>
                    <TableHead scope="col" className="w-56 text-eyebrow uppercase">Entregado</TableHead>
                    <TableHead scope="col" className="w-36 text-eyebrow uppercase">Motivo</TableHead>
                    <TableHead scope="col" className="w-28 text-eyebrow uppercase">Firma</TableHead>
                    {canEdit && <TableHead scope="col" className="w-16 text-right text-eyebrow uppercase">Anular</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedDeliveries.map(group => {
                    if (removedDeliveryKeys.has(group.key)) {
                      return (
                        <RemovedTableRow
                          key={group.key}
                          colSpan={canEdit ? 6 : 5}
                          label="Entrega anulada y stock restaurado"
                          onDone={() => finishRemoveDeliveryGroup(group.key)}
                        />
                      )
                    }
                    const isCanceling = cancelingKey === group.key
                    const summary = group.items
                      .map(item => `${item.cantidad} ${item.articulo} ${item.talla}`)
                      .join(" · ")
                    return (
                      <TableRow key={group.key}>
                        <TableCell className="py-1.5 text-body-sm tabular-nums text-muted-foreground">
                          {DELIVERY_DATE.format(new Date(group.latestDeliveredAt))}
                        </TableCell>
                        <TableCell className="py-1.5">
                          <EmployeeCell numero={group.employeeNumero} nombre={group.employeeNombre} />
                        </TableCell>
                        <TableCell className="truncate py-1.5 text-body-sm tabular-nums text-foreground">
                          {summary}
                        </TableCell>
                        <TableCell className="py-1.5">
                          <Badge variant={motivoBadgeVariant(group.motivo)} size="sm">
                            {MOTIVO_LABELS[group.motivo]}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-1">
                          {group.firma ? (
                            <Pista texto="Ver comprobante y firma en grande">
                              <button
                                type="button"
                                onClick={() => setViewingGroup(group)}
                                aria-label={`Ver firma de ${nombrePropio(group.employeeNombre)}`}
                                className="relative touch-target flex h-9 w-24 items-center justify-center rounded-md border border-transparent transition-colors hover:border-border hover:bg-muted/50"
                              >
                                <FirmaImagen
                                  svg={group.firma}
                                  nombre={nombrePropio(group.employeeNombre)}
                                  className="h-8 w-24 object-contain"
                                />
                              </button>
                            </Pista>
                          ) : (
                            <span className="text-body-sm text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="py-0 text-right">
                            <Pista texto="Anular entrega y devolver piezas al stock">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isCanceling}
                                aria-label={`Anular entrega de ${nombrePropio(group.employeeNombre)}`}
                                onClick={() => handleCancelDeliveryGroup(group)}
                                className="relative touch-target w-(--control-height-sm) px-0 text-muted-foreground hover:text-destructive"
                              >
                                {isCanceling ? (
                                  <Spinner className="size-4" label="Anulando entrega" />
                                ) : (
                                  <Trash2 className="size-4" aria-hidden="true" />
                                )}
                              </Button>
                            </Pista>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <TablePagination
                page={safeDeliveryPage}
                pageSize={deliveryRows}
                total={groupedDeliveries.length}
                onPageChange={setDeliveryPage}
                label="Paginación de entregas de uniformes"
              />
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {viewingGroup && (
        <ResponsiveShell
          open
          onClose={() => setViewingGroup(null)}
          size="md"
          placement="bottom"
          title="Comprobante de entrega de uniforme"
          description={`Firma de ${nombrePropio(viewingGroup.employeeNombre)}`}
        >
          <ModalHeader
            title="Comprobante de entrega"
            aside={
              <Badge variant={motivoBadgeVariant(viewingGroup.motivo)} size="sm">
                {MOTIVO_LABELS[viewingGroup.motivo]}
              </Badge>
            }
            onClose={() => setViewingGroup(null)}
          />
          <ModalBody className="space-y-4">
            <div className="space-y-1">
              <p className="text-label-sm text-foreground">
                {viewingGroup.employeeNumero && (
                  <span className="tabular-nums text-muted-foreground">{viewingGroup.employeeNumero} • </span>
                )}
                {nombrePropio(viewingGroup.employeeNombre)}
              </p>
              <p className="text-body-sm tabular-nums text-muted-foreground">
                {DELIVERY_DATETIME.format(new Date(viewingGroup.latestDeliveredAt))}
              </p>
            </div>
            <ul className="space-y-1 rounded-md border bg-card px-3 py-2 text-body-sm tabular-nums text-foreground">
              {viewingGroup.items.map(item => (
                <li key={item.id}>
                  {item.cantidad} {item.articulo} talla {item.talla}
                </li>
              ))}
            </ul>
            {viewingGroup.firma && (
              <div className="rounded-md border bg-card p-3">
                <FirmaImagen
                  svg={viewingGroup.firma}
                  nombre={nombrePropio(viewingGroup.employeeNombre)}
                  className="aspect-[3/1] w-full object-contain"
                />
              </div>
            )}
          </ModalBody>
          <ModalFooter
            onCancel={() => setViewingGroup(null)}
            cancelLabel="Cerrar"
          />
        </ResponsiveShell>
      )}
    </div>
  )
}
