"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Spinner } from "@/components/ui/spinner"
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { ChevronLeft, ChevronRight, BadgeAlert, Pencil, Printer, RotateCw, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { RecordDialogNavigation } from "@/components/ui/record-dialog"
import DesempenoPrint from "@/components/content/desempeno-print"
import { useFirmasEvaluacion } from "@/lib/desempeno/firmas"
import { ScoreBadge } from "@/components/content/desempeno-score-badge"
import { PRINT_GUIDE_TITLE, PrintInstructions } from "@/components/content/print-instruction-dialog"
import { esPeriodoSemestral } from "@/lib/desempeno/elegibilidad"
import { HITOS_NUEVO_INGRESO } from "@/lib/desempeno/hitos-nuevo-ingreso"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { hoyISO } from "@/lib/fechas"
import type { Employee } from "@/lib/hooks"
import { useDesempeno, type EvaluacionHistorial } from "@/lib/hooks/useDesempeno"
import { notify } from "@/lib/notify"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { UMBRAL_CALIFICACION_APROBATORIA } from "@/lib/types/desempeno"
import { cn } from "@/lib/utils"
import { SECTION_TITLE } from "@/components/ui/section-title"

interface EvaluacionRegistro extends EvaluacionHistorial {
  compromisos: string | null
  fecha_revision: string | null
}

type Estado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: EvaluacionRegistro[] }

type RevisionStatus = "vencido" | "proximo" | "pendiente" | "sin_fecha"

const REVISION_CFG: Record<RevisionStatus, { label: string; className: string }> = {
  vencido: { label: "Revisión vencida", className: "text-destructive" },
  proximo: { label: "Revisión próxima", className: "text-warning-deep" },
  pendiente: { label: "Revisión programada", className: "text-foreground" },
  sin_fecha: { label: "Sin fecha de revisión", className: "text-muted-foreground" },
}

function getRevisionStatus(fechaRevision: string | null): RevisionStatus {
  if (!fechaRevision) return "sin_fecha"
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaRevision)) return "pendiente"
  if (fechaRevision < hoyISO()) return "vencido"
  const diff = (new Date(`${fechaRevision}T00:00:00`).getTime() - Date.now()) / 86_400_000
  if (diff <= 14) return "proximo"
  return "pendiente"
}

function formatRevisionDate(value: string | null): string | null {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-")
    return `${d}/${m}/${y}`
  }
  return value
}

const CONFIRM_WORD = "ELIMINAR"
const CACHE_TTL_MS = 60_000
const evalsCache = new Map<string, { items: EvaluacionRegistro[]; at: number }>()
let authResetRegistered = false

function ensureCacheAuthReset() {
  if (authResetRegistered || typeof window === "undefined") return
  authResetRegistered = true
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") evalsCache.clear()
  })
}

const NAV_BUTTON = "w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground focus-inset"
const ROW_ACTION_BUTTON = "w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground focus-inset"

function isInteractiveInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable) return true
  return Boolean(target.closest('[role="combobox"], [role="listbox"], [role="menu"]'))
}

function IconAction({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function etiquetaPeriodo(ev: EvaluacionHistorial): string {
  const base = ev.periodo || "Sin periodo"
  return ev.hito_nuevo_ingreso ? `${base} · ${HITOS_NUEVO_INGRESO[ev.hito_nuevo_ingreso - 1].etiqueta}` : base
}

/**
 * Historial de evaluaciones de desempeño de un empleado dentro de /plantilla.
 * Permite editar, imprimir y eliminar (con confirmación escribiendo ELIMINAR dentro del
 * misma ficha vía ModalViews) y recorrer empleados con ‹ › sin cerrar. Va en la ficha junto a la tabla.
 */
export function EmployeeEvaluationsModal({ employee, open, canEdit, navigation, onCommitmentsChange, onClose }: {
  employee: Employee
  open: boolean
  canEdit: boolean
  navigation?: RecordDialogNavigation
  onCommitmentsChange?: (numero: string, hasCommitments: boolean) => void
  onClose: () => void
}) {
  const numero = employee.numero ?? ""
  const confirmId = useId()
  const cachedInitial = numero ? evalsCache.get(numero) : undefined
  const [estado, setEstado] = useState<Estado>(() =>
    cachedInitial ? { status: "ready", items: cachedInitial.items } : { status: "loading" },
  )
  const [deletingTarget, setDeletingTarget] = useState<EvaluacionRegistro | null>(null)
  const [typed, setTyped] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [pendingPrintId, setPendingPrintId] = useState<string | null>(null)
  const [showPrintDialog, setShowPrintDialog] = useState(false)
  const requestIdRef = useRef(0)
  const printLockRef = useRef(false)

  const { data: printData, setData: setPrintData, evaluacionId, loading: loadingEval, cargarEvaluacion, eliminarEvaluacion } = useDesempeno()

  // Al cambiar de empleado con ‹ ›, reinicia subvista y parte del caché si existe.
  const [estadoDe, setEstadoDe] = useState(employee.id)
  if (estadoDe !== employee.id) {
    setEstadoDe(employee.id)
    setEstado(cachedInitial ? { status: "ready", items: cachedInitial.items } : { status: "loading" })
    setDeletingTarget(null)
    setTyped("")
    setDeleting(false)
    setPendingPrintId(null)
    setShowPrintDialog(false)
  }

  const cargar = useCallback(async (force = false) => {
    const requestId = ++requestIdRef.current
    if (!numero) {
      setEstado({ status: "ready", items: [] })
      return
    }
    const cached = evalsCache.get(numero)
    if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) return

    const { data, error } = await supabase
      .from("evaluaciones_desempeno")
      .select("id, numero_empleado, evaluador_nombre, tipo, periodo, hito_nuevo_ingreso, calificacion_final, compromisos, fecha_revision, created_at")
      .eq("numero_empleado", numero)
      .order("created_at", { ascending: false })

    if (requestId !== requestIdRef.current) return
    if (error) throw new Error(describeSupabaseError(error, "No se pudieron cargar las evaluaciones"))

    const items: EvaluacionRegistro[] = (data ?? []).map(row => ({
      id: row.id as string,
      numero_empleado: row.numero_empleado as string,
      nombre: employee.nombre,
      puesto: employee.puesto ?? "",
      evaluador_nombre: (row.evaluador_nombre as string) ?? "",
      tipo: (row.tipo as string) ?? "",
      periodo: (row.periodo as string) ?? "",
      hito_nuevo_ingreso: (row.hito_nuevo_ingreso as EvaluacionHistorial["hito_nuevo_ingreso"]) ?? null,
      calificacion_final: (row.calificacion_final as number) ?? 0,
      compromisos: (row.compromisos as string | null) ?? null,
      fecha_revision: (row.fecha_revision as string | null) ?? null,
      created_at: row.created_at as string,
    }))
    evalsCache.set(numero, { items, at: Date.now() })
    setEstado({ status: "ready", items })
    onCommitmentsChange?.(numero, items.some(item => Boolean(item.compromisos?.trim())))
  }, [numero, employee.nombre, employee.puesto, onCommitmentsChange])

  useEffect(() => {
    ensureCacheAuthReset()
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos al abrir; sin número, cargar solo deja la lista vacía.
    cargar(false).catch(cause => {
      if (active) {
        setEstado({
          status: "error",
          message: describeSupabaseError(cause, "No se pudieron cargar las evaluaciones"),
        })
      }
    })
    return () => {
      active = false
      requestIdRef.current += 1
    }
  }, [cargar])

  const inDelete = Boolean(deletingTarget)
  const hasNavigation = Boolean(navigation && navigation.total > 1)

  useEffect(() => {
    if (!open || inDelete || !hasNavigation || !navigation || deleting || showPrintDialog) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isInteractiveInput(event.target)) return
      if (event.key === "ArrowLeft" && navigation.index > 1) {
        event.preventDefault()
        navigation.onPrevious()
      } else if (event.key === "ArrowRight" && navigation.index < navigation.total) {
        event.preventDefault()
        navigation.onNext()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, inDelete, hasNavigation, navigation, deleting, showPrintDialog])

  // Cuando la evaluación cargada para imprimir se bloquea por falta de compromisos, avisa y no abre impresión.
  const requiereCompromisos = printData ? printData.calificacion_final < UMBRAL_CALIFICACION_APROBATORIA : false
  const bloqueadoImpresion = requiereCompromisos && !printData?.compromisos?.trim()
  // Si se firmó en pantalla, el formato sale con las firmas.
  const { firmas } = useFirmasEvaluacion(showPrintDialog ? evaluacionId : null)

  const handlePrint = async (evalId: string) => {
    if (printLockRef.current) return
    printLockRef.current = true
    setShowPrintDialog(false)
    setPrintData(null)
    setPendingPrintId(evalId)
    try {
      const result = await cargarEvaluacion(evalId)
      if (result) {
        setShowPrintDialog(true)
      }
    } finally {
      setPendingPrintId(null)
      printLockRef.current = false
    }
  }

  useEffect(() => {
    if (!showPrintDialog || !printData || loadingEval) return
    if (bloqueadoImpresion) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- la evaluación llega después de pedir imprimir; solo entonces se sabe si falta capturar compromisos.
      setShowPrintDialog(false)
      notify.error("Faltan los compromisos", {
        description: `La calificación es menor a ${UMBRAL_CALIFICACION_APROBATORIA}%. Edita la evaluación para agregarlos.`,
      })
    }
  }, [showPrintDialog, printData, loadingEval, bloqueadoImpresion])

  const confirmDelete = async () => {
    if (!deletingTarget || deleting || typed.trim() !== CONFIRM_WORD) return
    setDeleting(true)
    const targetId = deletingTarget.id
    const ok = await eliminarEvaluacion(targetId)
    setDeleting(false)
    if (!ok) return

    const currentItems = estado.status === "ready" ? estado.items : null
    if (currentItems) {
      const next = currentItems.filter(item => item.id !== targetId)
      if (numero) {
        evalsCache.set(numero, { items: next, at: Date.now() })
        onCommitmentsChange?.(numero, next.some(item => Boolean(item.compromisos?.trim())))
      }
      setEstado({ status: "ready", items: next })
    }
    setTyped("")
    setDeletingTarget(null)
  }

  const close = () => {
    if (deleting) return
    setShowPrintDialog(false)
    setPrintData(null)
    onClose()
  }

  const heading = employee.numero ? `Empleado ${employee.numero}` : nombrePropio(employee.nombre)
  // Preparar impresión es una vista más de la ficha, como la confirmación de borrado.
  const enImpresion = !inDelete && showPrintDialog && Boolean(printData) && !loadingEval && !bloqueadoImpresion
  const headerTitle = inDelete ? "¿Eliminar evaluación?" : enImpresion ? PRINT_GUIDE_TITLE : heading

  const headerAside = !inDelete && !enImpresion && hasNavigation && navigation ? (
    <nav aria-label="Cambiar de empleado" className="flex shrink-0 items-center">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={NAV_BUTTON}
        aria-label="Anterior"
        disabled={navigation.index <= 1}
        onClick={navigation.onPrevious}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={NAV_BUTTON}
        aria-label="Siguiente"
        disabled={navigation.index >= navigation.total}
        onClick={navigation.onNext}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
      <span aria-hidden="true" className="ml-1 h-4 w-px bg-border" />
    </nav>
  ) : undefined

  const confirmReady = typed.trim() === CONFIRM_WORD

  return (
    <>
      <FichaLateral open={open} titulo={headerTitle} aside={headerAside} onClose={close}>

        <ModalViews view={inDelete ? "delete" : enImpresion ? "print" : "list"} direction={inDelete || enImpresion ? 1 : -1} focusOnEnter={inDelete || enImpresion}>
          {enImpresion ? (
            <PrintInstructions />
          ) : inDelete && deletingTarget ? (
            <div className="space-y-4">
              <p className="text-body-md text-muted-foreground">
                Se eliminará la evaluación <span className="font-medium text-foreground">{etiquetaPeriodo(deletingTarget)}</span> de {heading}. No se puede deshacer.
              </p>
              <Field label={<>Escribe {CONFIRM_WORD}</>}>
                <Input
                  id={confirmId}
                  value={typed}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled={deleting}
                  maxLength={CONFIRM_WORD.length}
                  onChange={event => setTyped(event.target.value.toUpperCase())}
                />
              </Field>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2.5">
                <p className={SECTION_TITLE}>Evaluaciones de desempeño</p>
                {estado.status === "ready" && estado.items.length > 0 && (
                  <span className="shrink-0 text-body-sm text-muted-foreground">
                    {estado.items.length === 1 ? "1 registrada" : `${estado.items.length} registradas`}
                  </span>
                )}
              </div>

              {estado.status === "loading" ? (
                <div
                  role="status"
                  aria-label="Cargando evaluaciones"
                  className="divide-y divide-border"
                >
                  {[0, 1].map(i => (
                    <div key={i} className="flex items-center justify-between gap-3 py-3.5 last:pb-0">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-4 w-36" />
                        <Skeleton className="h-3.5 w-44" />
                      </div>
                      <Skeleton className="h-6 w-14 rounded-md" />
                    </div>
                  ))}
                </div>
              ) : estado.status === "error" ? (
                <Alert variant="destructive" className="mt-4 flex flex-wrap items-center justify-between gap-3 [&>svg]:top-1/2 [&>svg]:-translate-y-1/2">
                  <BadgeAlert className="size-4" aria-hidden="true" />
                  <AlertDescription className="min-w-0 flex-1">{estado.message}</AlertDescription>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      if (!numero || !evalsCache.get(numero)) setEstado({ status: "loading" })
                      void cargar(true).catch(cause => {
                        setEstado({
                          status: "error",
                          message: describeSupabaseError(cause, "No se pudieron cargar las evaluaciones"),
                        })
                      })
                    }}
                  >
                    <RotateCw aria-hidden="true" />Reintentar
                  </Button>
                </Alert>
              ) : estado.items.length === 0 ? (
                <p className="py-8 text-center text-body-sm text-muted-foreground">
                  Sin evaluaciones de desempeño registradas.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {estado.items.map(ev => {
                    const periodoBase = ev.periodo || "Sin periodo"
                    const hito = ev.hito_nuevo_ingreso ? HITOS_NUEVO_INGRESO[ev.hito_nuevo_ingreso - 1].etiqueta : null
                    const periodoLabel = etiquetaPeriodo(ev)
                    const fecha = new Date(ev.created_at).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })
                    const printing = loadingEval && pendingPrintId === ev.id
                    const compromisos = ev.compromisos?.trim() || null
                    const revision = REVISION_CFG[getRevisionStatus(ev.fecha_revision)]
                    const revisionFecha = formatRevisionDate(ev.fecha_revision)
                    return (
                      <li key={ev.id} className="py-3.5 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <p className="truncate text-label-sm text-foreground">{periodoBase}</p>
                              {hito && <span className="shrink-0 text-body-sm text-muted-foreground">{hito}</span>}
                            </div>
                            <p className="mt-0.5 truncate text-body-sm text-muted-foreground">
                              {ev.periodo && <>{esPeriodoSemestral(ev.periodo) ? DESEMPENO.modes.semestrales : DESEMPENO.modes.mensuales}{" · "}</>}
                              <time dateTime={ev.created_at}>{fecha}</time>
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {ev.calificacion_final != null ? (
                              <ScoreBadge score={ev.calificacion_final} />
                            ) : (
                              <Badge variant="outline" size="sm">Sin calif.</Badge>
                            )}
                            <span aria-hidden="true" className="h-4 w-px bg-border" />
                            <div className="flex items-center">
                              <IconAction label="Editar">
                                <Button variant="ghost" size="sm" asChild className={ROW_ACTION_BUTTON} aria-label={`Editar: ${periodoLabel}`}>
                                  <Link href={`${DESEMPENO.routes.home}?evalId=${ev.id}`}>
                                    <Pencil aria-hidden="true" />
                                  </Link>
                                </Button>
                              </IconAction>
                              <IconAction label="Imprimir">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className={ROW_ACTION_BUTTON}
                                  disabled={loadingEval}
                                  aria-busy={printing}
                                  aria-label={`${printing ? "Preparando impresión" : "Imprimir"}: ${periodoLabel}`}
                                  onClick={() => void handlePrint(ev.id)}
                                >
                                  {printing ? <Spinner /> : <Printer aria-hidden="true" />}
                                </Button>
                              </IconAction>
                              {canEdit && (
                                <IconAction label="Eliminar">
                                  <Button destructive
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="focus-inset"
                                    aria-label={`Eliminar: ${periodoLabel}`}
                                    onClick={() => { setTyped(""); setDeletingTarget(ev) }}
                                  >
                                    <Trash2 aria-hidden="true" />
                                  </Button>
                                </IconAction>
                              )}
                            </div>
                          </div>
                        </div>

                        {compromisos && (
                          <div className="mt-2.5 space-y-1 border-l-2 border-border pl-3">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                              <p className={SECTION_TITLE}>Compromisos</p>
                              <span className={cn("text-body-sm", revision.className)}>
                                {revision.label}{revisionFecha ? ` · ${revisionFecha}` : ""}
                              </span>
                            </div>
                            <p className="whitespace-pre-line break-words text-body-sm text-foreground">{compromisos}</p>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </ModalViews>

        {inDelete && (
          <ModalFooter
            onCancel={() => { setTyped(""); setDeletingTarget(null) }}
            cancelLabel="Atrás"
            onConfirm={() => void confirmDelete()}
            confirmLabel="Eliminar"
            confirmVariant="destructive"
            confirmDisabled={!confirmReady || deleting}
            saving={deleting}
          />
        )}
        {enImpresion && (
          <ModalFooter
            onCancel={() => setShowPrintDialog(false)}
            cancelLabel="Atrás"
            onConfirm={() => {
              // window.print() bloquea hasta cerrar la ventana de impresión; después la ficha vuelve a la lista.
              window.print()
              setShowPrintDialog(false)
            }}
            confirmLabel="Continuar"
            confirmIcon={<Printer aria-hidden="true" />}
          />
        )}
      </FichaLateral>

      {printData && !loadingEval && typeof document !== "undefined" && createPortal(
        <div className="print-area hidden print:block">
          <DesempenoPrint data={printData} firmas={firmas} />
        </div>,
        document.body,
      )}
    </>
  )
}
