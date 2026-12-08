"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Spinner } from "@/components/ui/spinner"
import { Fragment, useMemo, useState, type ReactNode } from "react"
import { BadgeAlert, Cake, Calendar, Eye, Plus, RefreshCw, Search, Send, Tag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { EmployeeCell } from "@/components/ui/employee-cell"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import { TablePagination } from "@/components/ui/table-pagination"
import { HeaderSearch } from "@/components/ui/header-search"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Pista } from "@/components/ui/tooltip"
import { CumpleanosRegistroDialog } from "@/components/content/cumpleanos-registro-dialog"
import { birthdayEmailHtml, getBirthdayDisplayName } from "@/lib/email/templates/birthday"
import {
  BIRTHDAY_LOOKAHEAD_DAYS,
  BIRTHDAY_PERIODS,
  BIRTHDAY_YEAR_DAYS,
  birthdayEntryKey,
} from "@/lib/cumpleanos"
import { useCumpleanos } from "@/lib/hooks/useCumpleanos"
import type { CumpleanosEntry } from "@/lib/hooks/useCumpleanos"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { useRole } from "@/lib/hooks/useRole"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { describeSupabaseError } from "@/lib/supabase/errors"

const DATE_FORMATTER = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
})

const PAGE_SIZE = 8

function normalizeSearchValue(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-MX")
    .trim()
}

function parseIsoDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function formatBirthday(iso: string) {
  return DATE_FORMATTER.format(parseIsoDate(iso))
}

const HEAD = "whitespace-nowrap text-eyebrow uppercase"

function entryStatuses(entry: CumpleanosEntry): string[] {
  const statuses: string[] = []
  if (!entry.fecha_nacimiento) statuses.push("sin_cumpleanos")
  if (!entry.email) statuses.push("sin_correo")
  if (entry.fecha_nacimiento) {
    if (entry.yaEnviado) statuses.push("enviado")
    else if (entry.email) statuses.push("por_enviar")
  }
  return statuses
}

function entryPeriodKey(entry: CumpleanosEntry): string {
  if (!entry.fecha_nacimiento) return "sin_fecha"
  if (entry.diasParaCumpleanios === 0) return BIRTHDAY_PERIODS[0].key
  if (entry.diasParaCumpleanios <= 7) return BIRTHDAY_PERIODS[1].key
  if (entry.diasParaCumpleanios <= 30) return BIRTHDAY_PERIODS[2].key
  return BIRTHDAY_PERIODS[3].key
}

const FILTER_FIELDS: FilterFieldDef[] = [
  {
    id: "estado",
    label: "Estado",
    icon: <Tag className="size-3.5" aria-hidden="true" />,
    operators: DEFAULT_FILTER_OPERATORS,
    options: [
      { value: "por_enviar", label: "Por enviar" },
      { value: "enviado", label: "Enviado" },
      { value: "sin_correo", label: "Sin correo" },
      { value: "sin_cumpleanos", label: "Sin cumpleaños" },
    ],
  },
  {
    id: "periodo",
    label: "Periodo",
    icon: <Calendar className="size-3.5" aria-hidden="true" />,
    operators: DEFAULT_FILTER_OPERATORS,
    options: BIRTHDAY_PERIODS.map(p => ({ value: p.key, label: p.label })),
  },
]

/** Etiqueta accesible del botón de envío según el caso de la persona. */
function sendLabel(entry: CumpleanosEntry) {
  if (entry.diasParaCumpleanios > BIRTHDAY_LOOKAHEAD_DAYS) return `Enviar felicitación atrasada a ${nombrePropio(entry.nombre)}`
  if (entry.yaEnviado) return `Reenviar felicitación a ${nombrePropio(entry.nombre)}`
  if (!entry.email) return `${nombrePropio(entry.nombre)} no tiene correo registrado`
  return `Enviar felicitación a ${nombrePropio(entry.nombre)}`
}

function LoadingState() {
  return (
    <div className="space-y-2" role="status" aria-label="Cargando cumpleaños">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
    </div>
  )
}

/** Estado vacío con la forma de las demás vistas. */
function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Cake; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
      <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
      <p className="text-label-sm text-foreground">{title}</p>
      <p className="text-body-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  )
}

interface SendResponse {
  exitosos: number
  total: number
  resultados: Array<{ nombre: string; ok: boolean; error?: string }>
  error?: string
}

export default function CumpleanosContent() {
  const { canEdit } = useRole()
  const { loading, error, todos, sinFecha, recargar } = useCumpleanos(BIRTHDAY_YEAR_DAYS)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [sendingBulk, setSendingBulk] = useState(false)
  const [registroOpen, setRegistroOpen] = useState(false)
  const [registroPrefill, setRegistroPrefill] = useState<{ numero: string | null; email: string | null } | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewKey, setPreviewKey] = useState<string>("")
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [tableCardRef, rawRowsPerPage] = useFilasQueCaben(PAGE_SIZE)
  // Descuenta espacio para los encabezados de grupo (Hoy / Próximos 7 días / 8 a 30 días) y evita scroll en main.
  const rowsPerPage = Math.max(5, rawRowsPerPage - (searchQuery.trim() ? 1 : 2))
  const isSm = useMediaQuery("(min-width: 40rem)")
  const isMd = useMediaQuery("(min-width: 48rem)")
  const isLg = useMediaQuery("(min-width: 64rem)")
  const visibleColCount =
    1 +
    (canEdit ? 2 : 0) +
    (isSm ? 1 : 0) +
    (isMd ? 2 : 0) +
    (isLg ? 1 : 0)

  const upcomingEntries = useMemo(
    () => todos.filter((entry) => entry.diasParaCumpleanios <= BIRTHDAY_LOOKAHEAD_DAYS),
    [todos],
  )

  const includeAllPool = useMemo(
    () =>
      filters.some(
        (f) =>
          f.field === "estado" &&
          (f.values.includes("sin_cumpleanos") || f.values.includes("sin_correo") || f.values.includes("enviado")),
      ),
    [filters],
  )

  const filteredEntries = useMemo(() => {
    const query = normalizeSearchValue(searchQuery)
    const pool = query || includeAllPool ? [...todos, ...sinFecha] : upcomingEntries
    const base = query
      ? pool.filter((entry) =>
          normalizeSearchValue(
            [entry.nombre, entry.numero, entry.email]
              .filter(Boolean)
              .join(" "),
          ).includes(query),
        )
      : pool

    if (filters.length === 0) return base
    return base.filter((entry) =>
      matchesFilterTokens(filters, (field) =>
        field === "estado" ? entryStatuses(entry) : entryPeriodKey(entry),
      ),
    )
  }, [filters, includeAllPool, searchQuery, sinFecha, todos, upcomingEntries])

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  const pageEntries = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage
    return filteredEntries.slice(start, start + rowsPerPage)
  }, [filteredEntries, rowsPerPage, safePage])

  const selectable = useMemo(
    () =>
      pageEntries.filter(
        (entry) =>
          entry.email &&
          !entry.yaEnviado &&
          entry.diasParaCumpleanios <= BIRTHDAY_LOOKAHEAD_DAYS,
      ),
    [pageEntries],
  )
  const allSelected =
    selectable.length > 0 && selectable.every((entry) => selectedIds.has(birthdayEntryKey(entry)))
  const selectedCount = selectable.filter((entry) => selectedIds.has(birthdayEntryKey(entry))).length

  function toggleSelection(key: string) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function toggleAll() {
    setSelectedIds(
      allSelected ? new Set() : new Set(selectable.map((entry) => birthdayEntryKey(entry))),
    )
  }

  function handlePageChange(nextPage: number) {
    setSelectedIds(new Set())
    setPage(nextPage)
  }

  function handleSearchChange(value: string) {
    setSearchQuery(value)
    setSelectedIds(new Set())
    setPage(1)
  }

  async function sendRecords(entries: CumpleanosEntry[], manualOverride = false) {
    const response = await fetch("/api/cumpleanos/enviar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        registros: entries.map(({ id, tabla, yaEnviado }) => ({
          id,
          tabla,
          permitirReenvio: manualOverride && yaEnviado,
          permitirFueraDePeriodo: manualOverride,
        })),
      }),
    })
    const payload = (await response.json()) as SendResponse
    if (!response.ok) throw new Error(payload.error ?? "No se pudo completar el envío")
    return payload
  }

  async function handleSendOne(entry: CumpleanosEntry) {
    const key = birthdayEntryKey(entry)
    setSendingId(key)
    try {
      const result = await sendRecords([entry], true)
      if (result.exitosos === 1) {
        notify.success(`Felicitación enviada a ${nombrePropio(entry.nombre).split(" ")[0]}`)
        setSelectedIds((current) => {
          const next = new Set(current)
          next.delete(key)
          return next
        })
        await recargar()
      } else {
        notify.error(describeSupabaseError(result.resultados[0]?.error, "No se pudo enviar la felicitación"))
      }
    } catch (sendError) {
      notify.error(describeSupabaseError(sendError, "No se pudo enviar la felicitación"))
    } finally {
      setSendingId(null)
    }
  }

  async function handleSendSelected() {
    const selected = selectable.filter((entry) => selectedIds.has(birthdayEntryKey(entry)))
    if (!selected.length) return

    setSendingBulk(true)
    try {
      const result = await sendRecords(selected)
      if (result.exitosos === result.total) {
        notify.success(`${result.exitosos} correos enviados`)
      } else if (result.exitosos === 0) {
        notify.error(describeSupabaseError(result.resultados.find((item) => !item.ok)?.error, "No se pudo enviar el correo"))
      } else {
        notify.warning(`${result.exitosos} de ${result.total} correos enviados`, {
          description: describeSupabaseError(result.resultados.find((item) => !item.ok)?.error, "Algunos no se pudieron enviar"),
        })
      }
      setSelectedIds(new Set())
      await recargar()
    } catch (sendError) {
      notify.error(describeSupabaseError(sendError, "No se pudo completar el envío"))
    } finally {
      setSendingBulk(false)
    }
  }

  if (loading) return <LoadingState />

  if (error) {
    return (
      <Card role="alert">
        <CardContent className="flex flex-col items-start gap-4 p-(--card-padding) sm:flex-row sm:items-center">
          <BadgeAlert className="size-5 shrink-0 text-destructive" aria-hidden="true" />
          <p className="flex-1 text-body-md">No se pudo cargar la información de cumpleaños.</p>
          <Button variant="outline" size="sm" onClick={() => void recargar()}>
            <RefreshCw aria-hidden="true" />
            Reintentar
          </Button>
        </CardContent>
      </Card>
    )
  }

  const periodGroups = [
    {
      ...BIRTHDAY_PERIODS[0],
      entries: pageEntries.filter((entry) => entry.diasParaCumpleanios === 0),
    },
    {
      ...BIRTHDAY_PERIODS[1],
      entries: pageEntries.filter(
        (entry) => entry.diasParaCumpleanios >= 1 && entry.diasParaCumpleanios <= 7,
      ),
    },
    {
      ...BIRTHDAY_PERIODS[2],
      entries: pageEntries.filter(
        (entry) => entry.diasParaCumpleanios >= 8 && entry.diasParaCumpleanios <= 30,
      ),
    },
    {
      ...BIRTHDAY_PERIODS[3],
      entries: pageEntries.filter(
        (entry) => Boolean(entry.fecha_nacimiento) && entry.diasParaCumpleanios >= 31,
      ),
    },
    {
      key: "sin_fecha",
      label: "Sin cumpleaños capturado",
      entries: pageEntries.filter((entry) => !entry.fecha_nacimiento),
    },
  ]
  const periods = searchQuery.trim()
    ? [
        {
          key: "resultados",
          label: "Resultados",
          entries: pageEntries,
        },
      ]
    : periodGroups

  return (
    <div className="space-y-4">
      {/* La búsqueda va en el header (lupa). Barra: selección a la izquierda; envío y crear a la
          derecha. "Nuevo cumpleaños" queda solo con ícono en anchos chicos. */}
      <HeaderSearch value={searchQuery} onValueChange={handleSearchChange} label="Buscar por nombre, número o correo"
        placeholder="Buscar colaborador" />
      <div className="@container">
      <div className="flex flex-wrap items-center gap-2">
        <FilterBar
          fields={FILTER_FIELDS}
          value={filters}
          onChange={next => {
            setFilters(next)
            setSelectedIds(new Set())
            setPage(1)
          }}
        />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
            <Eye aria-hidden="true" />
            Vista previa
          </Button>
          {selectedCount > 0 && (
            <Button size="sm" disabled={sendingBulk} onClick={() => void handleSendSelected()}>
              {sendingBulk ? <Spinner /> : <Send aria-hidden="true" />}
              Enviar {selectedCount} {selectedCount === 1 ? "correo" : "correos"}
            </Button>
          )}
        </div>
      </div>
      </div>

      {upcomingEntries.length === 0 && !searchQuery.trim() && filters.length === 0 ? (
        <EmptyState icon={Cake} title="Sin cumpleaños próximos"
          text={`No hay registros dentro de los próximos ${BIRTHDAY_LOOKAHEAD_DAYS} días.`} />
      ) : filteredEntries.length === 0 ? (
        <EmptyState icon={Search} title="Sin resultados"
          text={searchQuery.trim()
            ? `No encontramos colaboradores que coincidan con “${searchQuery.trim()}”.`
            : "Ningún cumpleaños coincide con los filtros activos."}
          action={
            <Button variant="outline" size="sm" onClick={() => { handleSearchChange(""); setFilters([]) }}>
              Limpiar filtros
            </Button>
          } />
      ) : (
        <Card ref={tableCardRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Próximos cumpleaños de colaboradores</caption>
            <colgroup>
              {canEdit && <col className="w-11" />}
              <col />
              <col className="hidden w-56 md:table-column xl:w-72" />
              <col className="hidden w-36 sm:table-column lg:w-40" />
              <col className="hidden w-24 lg:table-column" />
              <col className="hidden w-40 md:table-column" />
              {canEdit && <col className="w-12" />}
            </colgroup>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                {canEdit && (
                  <TableHead className="px-1 text-center">
                    <Checkbox
                      checked={allSelected}
                      disabled={selectable.length === 0}
                      onCheckedChange={toggleAll}
                      aria-label="Seleccionar todos los colaboradores disponibles"
                    />
                  </TableHead>
                )}
                <TableHead className={HEAD}>Colaborador</TableHead>
                <TableHead className={cn(HEAD, "hidden md:table-cell")}>Correo</TableHead>
                <TableHead className={cn(HEAD, "hidden sm:table-cell")}>Cumpleaños</TableHead>
                <TableHead className={cn(HEAD, "hidden lg:table-cell")}>Años</TableHead>
                <TableHead className={cn(HEAD, "hidden md:table-cell")}>Estado</TableHead>
                {canEdit && <TableHead className="px-1"><span className="sr-only">Enviar</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.filter((period) => period.entries.length > 0).map((period) => (
                <Fragment key={period.key}>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableCell colSpan={visibleColCount} className="py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-eyebrow uppercase text-foreground">{period.label}</span>
                        <span className="text-body-sm tabular-nums text-muted-foreground">{period.entries.length}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                  {period.entries.map((entry) => {
                    const key = birthdayEntryKey(entry)
                    const selected = selectedIds.has(key)
                    const hasBirthday = Boolean(entry.fecha_nacimiento)
                    const isSelectable = hasBirthday && Boolean(entry.email) && !entry.yaEnviado && entry.diasParaCumpleanios <= BIRTHDAY_LOOKAHEAD_DAYS
                    const sending = sendingId === key
                    const fecha = hasBirthday ? formatBirthday(entry.fechaCumpleanios) : "-"
                    return (
                      <TableRow key={key} data-state={selected ? "selected" : undefined}>
                        {canEdit && (
                          <TableCell className="px-1 py-0 text-center">
                            <Checkbox
                              checked={selected}
                              onCheckedChange={() => toggleSelection(key)}
                              disabled={!isSelectable}
                              aria-label={`Seleccionar a ${nombrePropio(entry.nombre)}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="py-1.5">
                          <EmployeeCell numero={entry.numero} nombre={entry.nombre} />
                          <span className="block truncate text-body-sm text-muted-foreground sm:hidden">
                            {hasBirthday
                              ? `${fecha} · ${entry.edad} años${entry.yaEnviado ? " · Enviado" : ""}`
                              : "Sin cumpleaños"}
                          </span>
                          <span className="hidden truncate text-body-sm text-muted-foreground sm:block md:hidden">
                            {entry.email || "Sin correo registrado"}
                          </span>
                        </TableCell>
                        <TableCell className="hidden truncate py-1.5 text-body-sm text-muted-foreground md:table-cell">
                          {entry.email || "Sin correo registrado"}
                        </TableCell>
                        <TableCell className="hidden py-1.5 sm:table-cell">
                          <span className={cn("block truncate text-body-sm", hasBirthday ? "text-foreground" : "text-muted-foreground")}>
                            {fecha}
                          </span>
                          {hasBirthday && (
                            <span className="block truncate text-body-sm tabular-nums text-muted-foreground lg:hidden">{entry.edad} años</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap py-1.5 text-body-sm tabular-nums text-muted-foreground lg:table-cell">
                          {hasBirthday ? `${entry.edad} años` : "-"}
                        </TableCell>
                        <TableCell className="hidden py-1.5 md:table-cell">
                          {!hasBirthday ? (
                            <Badge variant="warning" size="sm">Sin cumpleaños</Badge>
                          ) : entry.yaEnviado ? (
                            <Badge variant="success" size="sm">Enviado</Badge>
                          ) : entry.email ? (
                            <Badge variant="info" size="sm">Por enviar</Badge>
                          ) : (
                            <Badge variant="secondary" size="sm">Sin correo</Badge>
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="px-1 py-0 text-center">
                            {!hasBirthday ? (
                              <Pista texto={`Capturar cumpleaños de ${nombrePropio(entry.nombre)}`}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => {
                                    setRegistroPrefill({ numero: entry.numero, email: entry.email })
                                    setRegistroOpen(true)
                                  }}
                                  aria-label={`Capturar cumpleaños de ${nombrePropio(entry.nombre)}`}
                                >
                                  <Plus aria-hidden="true" />
                                </Button>
                              </Pista>
                            ) : (
                              <Pista texto={sendLabel(entry)}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={!entry.email || sending}
                                  onClick={() => void handleSendOne(entry)}
                                  aria-label={sendLabel(entry)}
                                >
                                  {sending ? <Spinner /> : <Send aria-hidden="true" />}
                                </Button>
                              </Pista>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </Fragment>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            page={safePage}
            pageSize={rowsPerPage}
            total={filteredEntries.length}
            onPageChange={handlePageChange}
            label="Paginación de cumpleaños"
          />
        </Card>
      )}

      {canEdit && (
        <CumpleanosRegistroDialog
          open={registroOpen}
          onOpenChange={(next) => {
            setRegistroOpen(next)
            if (!next) setRegistroPrefill(null)
          }}
          initialNumero={registroPrefill?.numero}
          initialEmail={registroPrefill?.email}
          onSaved={() => void recargar()}
        />
      )}

      {previewOpen && (() => {
        const previewCandidates = filteredEntries.length > 0 ? filteredEntries : todos
        const sampleEntry =
          previewCandidates.find((e) => birthdayEntryKey(e) === previewKey) ??
          pageEntries[0] ??
          previewCandidates[0]
        const sampleName = sampleEntry?.nombre ?? "HERNANDEZ DE LA CRUZ MARIA GUADALUPE"
        const sampleEmail = sampleEntry?.email || "colaborador@ejemplo.com"
        const sampleBirth = sampleEntry?.fecha_nacimiento || sampleEntry?.fechaCumpleanios || null
        const displayName = getBirthdayDisplayName(sampleName)
        const logoSrc = `${typeof window !== "undefined" ? window.location.origin : ""}/logo-vino-plastic.png`
        return (
          <ResponsiveShell
            open={previewOpen}
            onClose={() => setPreviewOpen(false)}
            size="lg"
            title="Vista previa de correo de cumpleaños"
          >
            <ModalHeader
              title="Vista previa del correo"
              subtitle={`Asunto: ¡Feliz cumpleaños, ${displayName}! · Para: ${sampleEmail}`}
              onClose={() => setPreviewOpen(false)}
            />
            <ModalBody className="space-y-3">
              {previewCandidates.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body-sm text-muted-foreground">Probar con colaborador:</span>
                  <Select
                    value={sampleEntry ? birthdayEntryKey(sampleEntry) : ""}
                    onValueChange={setPreviewKey}
                  >
                    <SelectTrigger size="sm" aria-label="Colaborador de ejemplo" className="w-full sm:w-80">
                      <SelectValue placeholder="Selecciona colaborador" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {previewCandidates.slice(0, 60).map((entry) => {
                        const k = birthdayEntryKey(entry)
                        return (
                          <SelectItem key={k} value={k}>
                            {entry.numero ? `${entry.numero} • ` : ""}{nombrePropio(entry.nombre)}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="overflow-hidden rounded-md border border-border bg-card">
                <iframe
                  title="Vista previa del correo de cumpleaños"
                  sandbox=""
                  scrolling="no"
                  srcDoc={birthdayEmailHtml({ nombre: sampleName, fechaNacimiento: sampleBirth, logoSrc })}
                  className="block h-[42rem] w-full border-0 bg-white sm:h-[41rem]"
                />
              </div>
            </ModalBody>
            <ModalFooter onCancel={() => setPreviewOpen(false)} cancelLabel="Cerrar" />
          </ResponsiveShell>
        )
      })()}
    </div>
  )
}
