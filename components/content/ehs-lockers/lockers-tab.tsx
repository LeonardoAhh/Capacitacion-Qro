"use client"

import { Fragment, useMemo, useState, type CSSProperties } from "react"
import { Building2, KeyRound, PackageCheck, Plus, Trash2, UsersRound } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { SectionNavMobileAction } from "@/components/ui/section-nav-layout"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Pista } from "@/components/ui/tooltip"
import { PanelEmpty } from "@/components/dashboard-panel"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { notify } from "@/lib/notify"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  addAvailableLocker,
  assignEmployeeLocker,
  compareNumericText,
  deleteAvailableLocker,
  deliverUniformItem,
  saveEmployeeUniformSizes,
  validateLockerNumber,
  validateShirtSize,
  validateShoeSize,
  type EmployeeUniformSize,
  type LockerEmployee,
  type LockerRow,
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
  type EmployeeUniformEntitlement,
} from "./uniform-entitlement"
import { UniformDeliverySignCard, type PendingUniformDelivery } from "./uniform-delivery-sign-card"

const PAGE_SIZE = 15

function stockKey(articulo: string, talla: string): string {
  return `${articulo.trim().toLowerCase()}::${talla.trim().toLowerCase()}`
}

interface LockersTabProps {
  employees: LockerEmployee[]
  lockers: LockerRow[]
  sizes: EmployeeUniformSize[]
  stock: UniformStockRow[]
  deliveries: UniformDeliveryRow[]
  canEdit: boolean
  onRefresh: () => Promise<void>
}

interface EmployeeInlineRowProps {
  employee: LockerEmployee
  lockerNumero: string
  lockerNoAplica: boolean
  tallaPlayera: string
  tallaCalzado: string
  shirtStockQty: number | null
  shoeStockQty: number | null
  entitlement: EmployeeUniformEntitlement
  canEdit: boolean
  onSaveLocker: (employeeId: string, value: string) => Promise<void>
  onSaveSizes: (employeeId: string, playera: string, calzado: string) => Promise<void>
  onRequestDeliver: (pending: PendingUniformDelivery) => void
}

const NO_APLICA_LABEL = "No aplica"

function displayLockerValue(lockerNumero: string, lockerNoAplica: boolean): string {
  if (lockerNumero) return lockerNumero
  return lockerNoAplica ? NO_APLICA_LABEL : ""
}

function EmployeeInlineRow({
  employee,
  lockerNumero,
  lockerNoAplica,
  tallaPlayera,
  tallaCalzado,
  shirtStockQty,
  shoeStockQty,
  entitlement,
  canEdit,
  onSaveLocker,
  onSaveSizes,
  onRequestDeliver,
}: EmployeeInlineRowProps) {
  const persistedLocker = displayLockerValue(lockerNumero, lockerNoAplica)
  const [lockerDraft, setLockerDraft] = useState(persistedLocker)
  const [playeraDraft, setPlayeraDraft] = useState(tallaPlayera)
  const [calzadoDraft, setCalzadoDraft] = useState(tallaCalzado)
  const [savingField, setSavingField] = useState<"locker" | "sizes" | null>(null)

  const [prevPersisted, setPrevPersisted] = useState({ persistedLocker, tallaPlayera, tallaCalzado })
  if (
    prevPersisted.persistedLocker !== persistedLocker ||
    prevPersisted.tallaPlayera !== tallaPlayera ||
    prevPersisted.tallaCalzado !== tallaCalzado
  ) {
    setPrevPersisted({ persistedLocker, tallaPlayera, tallaCalzado })
    setLockerDraft(persistedLocker)
    setPlayeraDraft(tallaPlayera)
    setCalzadoDraft(tallaCalzado)
  }

  const commitLocker = async () => {
    const checked = validateLockerNumber(lockerDraft)
    if (checked.error) {
      setLockerDraft(persistedLocker)
      notify.error(checked.error)
      return
    }
    const cleanNext = checked.noAplica ? NO_APLICA_LABEL : (checked.value ?? "")
    if (cleanNext === persistedLocker) {
      if (lockerDraft !== persistedLocker) setLockerDraft(persistedLocker)
      return
    }
    setSavingField("locker")
    try {
      await onSaveLocker(employee.id, cleanNext)
      setLockerDraft(cleanNext)
    } catch (err) {
      setLockerDraft(persistedLocker)
      notify.error(err instanceof Error ? err.message : "No se pudo guardar el locker.")
    } finally {
      setSavingField(null)
    }
  }

  const commitSizes = async () => {
    const checkedShirt = validateShirtSize(playeraDraft)
    if (checkedShirt.error) {
      setPlayeraDraft(tallaPlayera)
      notify.error(checkedShirt.error)
      return
    }
    const checkedShoe = validateShoeSize(calzadoDraft)
    if (checkedShoe.error) {
      setCalzadoDraft(tallaCalzado)
      notify.error(checkedShoe.error)
      return
    }
    const cleanP = checkedShirt.value ?? ""
    const cleanC = checkedShoe.value ?? ""
    if (cleanP === tallaPlayera && cleanC === tallaCalzado) {
      if (playeraDraft !== tallaPlayera) setPlayeraDraft(tallaPlayera)
      if (calzadoDraft !== tallaCalzado) setCalzadoDraft(tallaCalzado)
      return
    }
    setSavingField("sizes")
    try {
      await onSaveSizes(employee.id, cleanP, cleanC)
      setPlayeraDraft(cleanP)
      setCalzadoDraft(cleanC)
    } catch (err) {
      setPlayeraDraft(tallaPlayera)
      setCalzadoDraft(tallaCalzado)
      notify.error(err instanceof Error ? err.message : "No se pudieron guardar las tallas.")
    } finally {
      setSavingField(null)
    }
  }

  const triggerDeliver = (
    articulo: "Playera" | "Calzado",
    talla: string,
    cantidad: number,
    motivo: UniformDeliveryMotivo,
  ) => {
    const ciclo = resolveDeliveryCycle(entitlement, motivo, articulo)
    onRequestDeliver({
      employeeId: employee.id,
      employeeNumero: employee.numero,
      employeeNombre: employee.nombre,
      articulo,
      talla,
      cantidad,
      motivo,
      ciclo,
    })
  }

  const hasAnySize = Boolean(tallaPlayera || tallaCalzado)

  return (
    <TableRow>
      <TableCell className="py-1.5">
        <EmployeeCell
          numero={employee.numero}
          nombre={employee.nombre}
          hidden={[{ text: employee.puesto, from: "lg" }]}
        />
      </TableCell>
      <TableCell className="hidden truncate py-1.5 text-body-sm text-muted-foreground lg:table-cell">
        {employee.puesto ? nombrePropio(employee.puesto) : "-"}
      </TableCell>
      <TableCell className="py-1.5">
        <div className="flex items-center gap-1.5">
          <Input
            value={lockerDraft}
            disabled={!canEdit || savingField === "locker"}
            placeholder="-"
            aria-label={`Locker de ${nombrePropio(employee.nombre)} (escribe número o No aplica)`}
            onChange={e => setLockerDraft(e.target.value)}
            onBlur={commitLocker}
            onKeyDown={e => {
              if (e.key === "Enter") e.currentTarget.blur()
              if (e.key === "Escape") {
                setLockerDraft(persistedLocker)
                e.currentTarget.blur()
              }
            }}
            className="w-28 tabular-nums md:h-(--control-height-sm)"
          />
          {savingField === "locker" && <Spinner className="size-3.5 text-muted-foreground" label="Guardando locker" />}
        </div>
      </TableCell>
      <TableCell className="py-1.5">
        <Input
          value={playeraDraft}
          disabled={!canEdit || savingField === "sizes"}
          placeholder="-"
          aria-label={`Talla de playera de ${nombrePropio(employee.nombre)}`}
          onChange={e => setPlayeraDraft(e.target.value)}
          onBlur={commitSizes}
          onKeyDown={e => {
            if (e.key === "Enter") e.currentTarget.blur()
            if (e.key === "Escape") {
              setPlayeraDraft(tallaPlayera)
              e.currentTarget.blur()
            }
          }}
          className="w-20 uppercase md:h-(--control-height-sm)"
        />
      </TableCell>
      <TableCell className="py-1.5">
        <div className="flex items-center gap-1.5">
          <Input
            value={calzadoDraft}
            disabled={!canEdit || savingField === "sizes"}
            placeholder="-"
            aria-label={`Talla de calzado de ${nombrePropio(employee.nombre)}`}
            onChange={e => setCalzadoDraft(e.target.value)}
            onBlur={commitSizes}
            onKeyDown={e => {
              if (e.key === "Enter") e.currentTarget.blur()
              if (e.key === "Escape") {
                setCalzadoDraft(tallaCalzado)
                e.currentTarget.blur()
              }
            }}
            className="w-20 tabular-nums md:h-(--control-height-sm)"
          />
          {savingField === "sizes" && <Spinner className="size-3.5 text-muted-foreground" label="Guardando tallas" />}
        </div>
      </TableCell>
      <TableCell className="py-1.5">
        {lockerNumero ? (
          <Badge variant="success" size="sm">Ocupado</Badge>
        ) : lockerNoAplica ? (
          <Badge variant="secondary" size="sm">No aplica</Badge>
        ) : (
          <Badge variant="outline" size="sm">Sin locker</Badge>
        )}
      </TableCell>
      {canEdit && (
        <TableCell className="py-0 text-right">
          <DropdownMenu>
            <Pista texto={hasAnySize ? "Entregar uniforme (descuenta stock)" : "Captura talla de playera o calzado primero"}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!hasAnySize}
                  aria-label={`Entregar uniforme a ${nombrePropio(employee.nombre)}`}
                  className="relative touch-target w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground"
                >
                  <PackageCheck className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </Pista>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="tabular-nums">
                Cupo: {entitlement.shirtUsed}/{SHIRT_QUOTA} playera · {entitlement.shoeUsed}/{SHOE_QUOTA} calzado
              </DropdownMenuLabel>
              {tallaPlayera && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    disabled={!shirtStockQty || shirtStockQty <= 0}
                    className="justify-between gap-4"
                  >
                    <span>Playera {tallaPlayera}</span>
                    <span className="text-body-sm tabular-nums text-muted-foreground">
                      {shirtStockQty == null ? "Sin registro" : `Disp: ${shirtStockQty}`}
                    </span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem
                      onSelect={() => triggerDeliver("Playera", tallaPlayera, 1, entitlement.cycleKind)}
                    >
                      {MOTIVO_LABELS[entitlement.cycleKind]} (-1)
                    </DropdownMenuItem>
                    {entitlement.shirtRemaining > 1 && (shirtStockQty ?? 0) >= entitlement.shirtRemaining && (
                      <DropdownMenuItem
                        onSelect={() =>
                          triggerDeliver("Playera", tallaPlayera, entitlement.shirtRemaining, entitlement.cycleKind)
                        }
                      >
                        {MOTIVO_LABELS[entitlement.cycleKind]} restantes (-{entitlement.shirtRemaining})
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onSelect={() => triggerDeliver("Playera", tallaPlayera, 1, "desgaste")}
                    >
                      {entitlement.shirtRemaining > 0
                        ? "Cambio por desgaste (-1)"
                        : "Desgaste (adelanta prox. ciclo)"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => triggerDeliver("Playera", tallaPlayera, 1, "venta")}
                    >
                      Venta (-1, sin cupo)
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              {tallaCalzado && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    disabled={!shoeStockQty || shoeStockQty <= 0}
                    className="justify-between gap-4"
                  >
                    <span>Calzado {tallaCalzado}</span>
                    <span className="text-body-sm tabular-nums text-muted-foreground">
                      {shoeStockQty == null ? "Sin registro" : `Disp: ${shoeStockQty}`}
                    </span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem
                      onSelect={() => triggerDeliver("Calzado", tallaCalzado, 1, entitlement.cycleKind)}
                    >
                      {MOTIVO_LABELS[entitlement.cycleKind]} (-1)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => triggerDeliver("Calzado", tallaCalzado, 1, "desgaste")}
                    >
                      {entitlement.shoeRemaining > 0
                        ? "Cambio por desgaste (-1)"
                        : "Desgaste (adelanta prox. ciclo)"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => triggerDeliver("Calzado", tallaCalzado, 1, "venta")}
                    >
                      Venta (-1, sin cupo)
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      )}
    </TableRow>
  )
}

export function LockersTab({ employees, lockers, sizes, stock, deliveries, canEdit, onRefresh }: LockersTabProps) {
  const [subTab, setSubTab] = useState<"personal" | "disponibles">("personal")
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [personalPage, setPersonalPage] = useState(1)
  const [availablePage, setAvailablePage] = useState(1)
  const [personalCardRef, personalRows] = useFilasQueCaben(PAGE_SIZE)
  const [availableCardRef, availableRows] = useFilasQueCaben(PAGE_SIZE)
  const [newLockerNum, setNewLockerNum] = useState("")
  const [addingLocker, setAddingLocker] = useState(false)
  const [busyLocker, setBusyLocker] = useState<string | null>(null)
  const [removedLockers, setRemovedLockers] = useState<ReadonlySet<string>>(() => new Set())
  const [pendingDelivery, setPendingDelivery] = useState<PendingUniformDelivery | null>(null)
  const [delivering, setDelivering] = useState(false)

  const lockerByEmployee = useMemo(() => {
    const map = new Map<string, string>()
    for (const l of lockers) {
      if (l.employee_id) map.set(l.employee_id, l.numero)
    }
    return map
  }, [lockers])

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

  const availableLockers = useMemo(
    () => lockers.filter(l => !l.employee_id).sort((a, b) => compareNumericText(a.numero, b.numero)),
    [lockers],
  )

  const employeesWithoutLocker = useMemo(
    () =>
      employees
        .filter(e => !lockerByEmployee.has(e.id) && !sizeByEmployee.get(e.id)?.locker_no_aplica)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [employees, lockerByEmployee, sizeByEmployee],
  )

  const departments = useMemo(() => {
    const set = new Set<string>()
    for (const emp of employees) {
      set.add(emp.departamento?.trim() || "SIN DEPARTAMENTO")
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"))
  }, [employees])

  const filterFields = useMemo<FilterFieldDef[]>(
    () => [
      {
        id: "departamento",
        label: "Departamento",
        icon: <Building2 className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: departments.map(d => ({ value: d, label: nombrePropio(d) })),
      },
      {
        id: "estado",
        label: "Estado",
        icon: <KeyRound className="size-3.5" aria-hidden="true" />,
        operators: DEFAULT_FILTER_OPERATORS,
        options: [
          { value: "ocupado", label: "Ocupado" },
          { value: "sin-locker", label: "Sin locker" },
          { value: "no-aplica", label: "No aplica" },
        ],
      },
    ],
    [departments],
  )

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase()

    return employees
      .filter(emp => {
        const dept = emp.departamento?.trim() || "SIN DEPARTAMENTO"
        const locker = lockerByEmployee.get(emp.id) ?? ""
        const noAplica = Boolean(sizeByEmployee.get(emp.id)?.locker_no_aplica)
        const status = locker ? "ocupado" : noAplica ? "no-aplica" : "sin-locker"

        if (!matchesFilterTokens(filters, field => (field === "departamento" ? dept : status))) {
          return false
        }

        if (query) {
          const haystack = `${emp.numero ?? ""} ${emp.nombre} ${dept} ${emp.puesto ?? ""} ${locker}`.toLowerCase()
          if (!haystack.includes(query)) return false
        }

        return true
      })
      .sort((a, b) => {
        const deptA = a.departamento?.trim() || "SIN DEPARTAMENTO"
        const deptB = b.departamento?.trim() || "SIN DEPARTAMENTO"
        const byDept = deptA.localeCompare(deptB, "es")
        if (byDept !== 0) return byDept
        return compareNumericText(a.numero ?? "", b.numero ?? "")
      })
  }, [employees, filters, lockerByEmployee, search, sizeByEmployee])

  const departmentStats = useMemo(() => {
    const stats = new Map<string, { eligible: number; occupied: number }>()
    for (const emp of filteredEmployees) {
      const dept = emp.departamento?.trim() || "SIN DEPARTAMENTO"
      const current = stats.get(dept) ?? { eligible: 0, occupied: 0 }
      const hasLocker = lockerByEmployee.has(emp.id)
      const noAplica = Boolean(sizeByEmployee.get(emp.id)?.locker_no_aplica)
      if (hasLocker) {
        current.occupied += 1
        current.eligible += 1
      } else if (!noAplica) {
        current.eligible += 1
      }
      stats.set(dept, current)
    }
    return stats
  }, [filteredEmployees, lockerByEmployee, sizeByEmployee])

  // Dos filas menos por los encabezados de departamento que se repiten en cada página.
  const personalPageSize = Math.max(5, personalRows - 2)
  const personalTotalPages = Math.max(1, Math.ceil(filteredEmployees.length / personalPageSize))
  const safePersonalPage = Math.min(personalPage, personalTotalPages)

  const groupedByDepartment = useMemo(() => {
    const start = (safePersonalPage - 1) * personalPageSize
    const slice = filteredEmployees.slice(start, start + personalPageSize)
    const groups = new Map<string, LockerEmployee[]>()
    for (const emp of slice) {
      const dept = emp.departamento?.trim() || "SIN DEPARTAMENTO"
      const list = groups.get(dept) ?? []
      list.push(emp)
      groups.set(dept, list)
    }
    return Array.from(groups.entries()).map(([department, list]) => ({
      department,
      employees: list,
    }))
  }, [filteredEmployees, personalPageSize, safePersonalPage])

  const filteredAvailableLockers = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return availableLockers
    return availableLockers.filter(l => l.numero.toLowerCase().includes(query))
  }, [availableLockers, search])

  const availableTotalPages = Math.max(1, Math.ceil(filteredAvailableLockers.length / availableRows))
  const safeAvailablePage = Math.min(availablePage, availableTotalPages)
  const paginatedAvailableLockers = useMemo(() => {
    const start = (safeAvailablePage - 1) * availableRows
    return filteredAvailableLockers.slice(start, start + availableRows)
  }, [availableRows, filteredAvailableLockers, safeAvailablePage])

  const handleSaveLocker = async (employeeId: string, value: string) => {
    const result = await assignEmployeeLocker(employeeId, value)
    await onRefresh()
    if (result.noAplica) notify.success("Marcado como No aplica.")
    else notify.success(result.numero ? `Locker ${result.numero} asignado.` : "Locker liberado.")
  }

  const handleSaveSizes = async (employeeId: string, playera: string, calzado: string) => {
    await saveEmployeeUniformSizes(employeeId, playera || null, calzado || null)
    await onRefresh()
    notify.success("Tallas guardadas.")
  }

  const handleConfirmDeliver = async (firmaSvg: string) => {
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

  const handleAddLocker = async () => {
    if (!newLockerNum.trim()) return
    setAddingLocker(true)
    try {
      const created = await addAvailableLocker(newLockerNum)
      setNewLockerNum("")
      await onRefresh()
      notify.success(`Locker ${created.numero} registrado como disponible.`)
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo registrar el locker.")
    } finally {
      setAddingLocker(false)
    }
  }

  const handleAssignFromAvailable = async (lockerNumero: string, employeeId: string) => {
    setBusyLocker(lockerNumero)
    try {
      await assignEmployeeLocker(employeeId, lockerNumero)
      await onRefresh()
      notify.success(`Locker ${lockerNumero} asignado.`)
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo asignar el locker.")
    } finally {
      setBusyLocker(null)
    }
  }

  const handleDeleteLocker = async (numero: string) => {
    setBusyLocker(numero)
    try {
      await deleteAvailableLocker(numero)
      setRemovedLockers(prev => new Set(prev).add(numero))
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "No se pudo eliminar el locker.")
    } finally {
      setBusyLocker(null)
    }
  }

  const finishRemoveLocker = async (numero: string) => {
    await onRefresh()
    setRemovedLockers(prev => {
      const next = new Set(prev)
      next.delete(numero)
      return next
    })
  }

  return (
    <div className="space-y-4">
      <HeaderSearch
        label="Buscar empleado, departamento o locker"
        value={search}
        onValueChange={val => {
          setSearch(val)
          setPersonalPage(1)
          setAvailablePage(1)
        }}
        placeholder="Buscar empleado o locker…"
      />

      <Tabs value={subTab} onValueChange={v => setSubTab(v as "personal" | "disponibles")}>
        <div className="flex flex-wrap items-center gap-3">
          <TabsList>
            <TabsTrigger value="personal">
              <UsersRound aria-hidden="true" />
              Por departamento
            </TabsTrigger>
            <TabsTrigger value="disponibles">
              <KeyRound aria-hidden="true" />
              Disponibles
            </TabsTrigger>
          </TabsList>

          {subTab === "personal" ? (
            <>
              <div className="hidden md:contents">
                <FilterBar
                  fields={filterFields}
                  value={filters}
                  onChange={next => {
                    setFilters(next)
                    setPersonalPage(1)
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
                      setPersonalPage(1)
                    }}
                  />
                </div>
              </SectionNavMobileAction>
            </>
          ) : canEdit ? (
            <form
              onSubmit={e => {
                e.preventDefault()
                handleAddLocker()
              }}
              className="flex items-center gap-2 sm:ml-auto"
            >
              <Input
                value={newLockerNum}
                onChange={e => setNewLockerNum(e.target.value)}
                placeholder="Locker (ej. 505)"
                aria-label="Número de locker disponible"
                disabled={addingLocker}
                className="w-36 tabular-nums md:h-(--control-height-sm)"
              />
              <Button type="submit" size="sm" loading={addingLocker} disabled={!newLockerNum.trim()}>
                <Plus aria-hidden="true" />
                Agregar
              </Button>
            </form>
          ) : null}
        </div>

        <TabsContent value="personal" className="mt-4 space-y-3">
          {pendingDelivery && (
            <UniformDeliverySignCard
              pending={pendingDelivery}
              submitting={delivering}
              onConfirm={handleConfirmDeliver}
              onCancel={() => setPendingDelivery(null)}
            />
          )}

          {groupedByDepartment.length === 0 ? (
            <Card>
              <PanelEmpty
                icon={<UsersRound className="size-6 text-muted-foreground" aria-hidden="true" />}
                title="Sin empleados para mostrar."
                hint="Ajusta los filtros o la búsqueda para ver la distribución por departamento."
              />
            </Card>
          ) : (
            <Card ref={personalCardRef} className="overflow-hidden">
              <Table
                className="table-fixed min-w-(--data-table-min)"
                style={{ "--data-table-min": canEdit ? "48rem" : "44rem" } as CSSProperties}
              >
                <caption className="sr-only">Distribución de lockers y tallas por departamento</caption>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className="text-eyebrow uppercase">Empleado</TableHead>
                    <TableHead scope="col" className="hidden w-48 text-eyebrow uppercase lg:table-cell">Puesto</TableHead>
                    <TableHead scope="col" className="w-36 text-eyebrow uppercase">Locker</TableHead>
                    <TableHead scope="col" className="w-24 text-eyebrow uppercase">Playera</TableHead>
                    <TableHead scope="col" className="w-24 text-eyebrow uppercase">Calzado</TableHead>
                    <TableHead scope="col" className="w-32 text-eyebrow uppercase">Estado</TableHead>
                    {canEdit && <TableHead scope="col" className="w-20 text-right text-eyebrow uppercase">Entregar</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groupedByDepartment.map(group => {
                    const deptStat = departmentStats.get(group.department)
                    return (
                      <Fragment key={group.department}>
                        <TableRow className="bg-muted/50 hover:bg-muted/50">
                          <TableCell colSpan={canEdit ? 7 : 6} className="py-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-eyebrow uppercase text-foreground">
                                {nombrePropio(group.department)}
                              </span>
                              <span className="text-body-sm tabular-nums text-muted-foreground">
                                {deptStat?.occupied ?? 0} / {deptStat?.eligible ?? group.employees.length} con locker
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                        {group.employees.map(emp => {
                          const size = sizeByEmployee.get(emp.id)
                          const playera = size?.talla_playera ?? ""
                          const calzado = size?.talla_calzado ?? ""
                          const entitlement = computeUniformEntitlement(
                            emp.fecha_ingreso,
                            deliveriesByEmployee.get(emp.id) ?? [],
                            size?.ultima_entrega ?? null,
                          )
                          return (
                            <EmployeeInlineRow
                              key={emp.id}
                              employee={emp}
                              lockerNumero={lockerByEmployee.get(emp.id) ?? ""}
                              lockerNoAplica={Boolean(size?.locker_no_aplica)}
                              tallaPlayera={playera}
                              tallaCalzado={calzado}
                              shirtStockQty={playera ? (stockQtyByKey.get(stockKey("Playera", playera)) ?? null) : null}
                              shoeStockQty={calzado ? (stockQtyByKey.get(stockKey("Calzado", calzado)) ?? null) : null}
                              entitlement={entitlement}
                              canEdit={canEdit}
                              onSaveLocker={handleSaveLocker}
                              onSaveSizes={handleSaveSizes}
                              onRequestDeliver={setPendingDelivery}
                            />
                          )
                        })}
                      </Fragment>
                    )
                  })}
                </TableBody>
              </Table>
              <TablePagination
                page={safePersonalPage}
                pageSize={personalPageSize}
                total={filteredEmployees.length}
                onPageChange={setPersonalPage}
                label="Paginación de empleados"
              />
            </Card>
          )}
        </TabsContent>

        <TabsContent value="disponibles" className="mt-4">
          {filteredAvailableLockers.length === 0 ? (
            <Card>
              <PanelEmpty
                icon={<KeyRound className="size-6 text-muted-foreground" aria-hidden="true" />}
                title="No hay lockers disponibles."
                hint="Al liberar un locker o dar de baja un empleado, aparecerá aquí listo para reasignar."
              />
            </Card>
          ) : (
            <Card ref={availableCardRef} className="overflow-hidden">
              <Table
                className="table-fixed min-w-(--data-table-min)"
                style={{ "--data-table-min": canEdit ? "34rem" : "30rem" } as CSSProperties}
              >
                <caption className="sr-only">Lockers disponibles</caption>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className="w-24 text-eyebrow uppercase">Locker</TableHead>
                    <TableHead scope="col" className="w-32 text-eyebrow uppercase">Estado</TableHead>
                    <TableHead scope="col" className="text-eyebrow uppercase">Asignar rápido a empleado sin locker</TableHead>
                    {canEdit && <TableHead scope="col" className="w-16 text-right text-eyebrow uppercase">Acción</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedAvailableLockers.map(locker => {
                    if (removedLockers.has(locker.numero)) {
                      return (
                        <RemovedTableRow
                          key={locker.numero}
                          colSpan={canEdit ? 4 : 3}
                          label={`Locker ${locker.numero} eliminado`}
                          onDone={() => finishRemoveLocker(locker.numero)}
                        />
                      )
                    }
                    const isBusy = busyLocker === locker.numero
                    return (
                      <TableRow key={locker.numero}>
                        <TableCell className="py-1.5 text-label-sm tabular-nums">{locker.numero}</TableCell>
                        <TableCell className="py-1.5">
                          <Badge variant="info" size="sm">Disponible</Badge>
                        </TableCell>
                        <TableCell className="py-1.5">
                          {canEdit ? (
                            <Select
                              disabled={isBusy || employeesWithoutLocker.length === 0}
                              onValueChange={empId => handleAssignFromAvailable(locker.numero, empId)}
                            >
                              <SelectTrigger
                                size="sm"
                                loading={isBusy}
                                aria-label={`Asignar locker ${locker.numero}`}
                                className="w-full max-w-sm"
                              >
                                <SelectValue
                                  placeholder={
                                    employeesWithoutLocker.length === 0
                                      ? "Todos los empleados tienen locker"
                                      : "Seleccionar empleado…"
                                  }
                                />
                              </SelectTrigger>
                              <SelectContent>
                                {employeesWithoutLocker.map(emp => (
                                  <SelectItem key={emp.id} value={emp.id}>
                                    {emp.numero ? `${emp.numero} • ` : ""}{nombrePropio(emp.nombre)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-body-sm text-muted-foreground">Sin asignar</span>
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="py-0 text-right">
                            <Pista texto="Eliminar locker del catálogo">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isBusy}
                                aria-label={`Eliminar locker ${locker.numero}`}
                                onClick={() => handleDeleteLocker(locker.numero)}
                                className="relative touch-target w-(--control-height-sm) px-0 text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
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
                page={safeAvailablePage}
                pageSize={availableRows}
                total={filteredAvailableLockers.length}
                onPageChange={setAvailablePage}
                label="Paginación de lockers disponibles"
              />
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
