"use client"

import { Spinner } from "@/components/ui/spinner"
import { useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { BadgeAlert, Bell, BellOff, Cake, CalendarDays, FileClock, HardHat, RotateCw, X } from "lucide-react"
import type { PendienteDia } from "@/app/api/asistente/pulso/route"
import { usePulsoAsistente } from "@/lib/asistente/use-pulso-asistente"
import { SAFETY_HOME_PATH } from "@/lib/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"
import { useRole, useUser } from "@/lib/hooks"
import { useKanbanAvisos } from "@/lib/hooks/useKanbanAvisos"
import { usePendingEvals } from "@/lib/hooks/usePendingEvals"
import { useKanbanPush } from "@/lib/hooks/useKanbanPush"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { KanbanPushControl } from "@/components/kanban-push-control"
import { EvaluationNoticeRows } from "@/components/evaluation-notice-rows"
import { notify } from "@/lib/notify"
import { confirmUnsavedChanges, hasUnsavedChanges } from "@/lib/unsaved-changes"
import { cn } from "@/lib/utils"
import { formatHace, hoyISO, PARAM_TARJETA, textoAviso } from "@/lib/kanban"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { TRAINING_WORKSPACE_PATH } from "@/lib/workspace-paths"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { SIDEBAR_ICON, SIDEBAR_ICON_BOX, SIDEBAR_ROW, SIDEBAR_ROW_ACTIVE, SIDEBAR_ROW_BASE, SIDEBAR_ROW_IDLE } from "@/components/sidebar-density"
import { Pista } from "@/components/ui/tooltip"

const SECCION = "px-3 pb-1 pt-3 text-eyebrow text-muted-foreground"
const ITEM = "flex min-h-(--menu-item-height) w-full min-w-0 items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-accent focus-inset"
const DESCRIPCION = "Evaluaciones, vencimientos, tarjetas por vencer y avisos del Kanban"

/** Vencimientos de la campana (del pulso): a dónde lleva cada uno y su ícono. */
const VENCIMIENTOS: Partial<Record<PendienteDia["id"], { href: string; icon: typeof Cake }>> = {
  contratos: { href: "/plantilla", icon: FileClock },
  hallazgos: { href: SAFETY_HOME_PATH, icon: HardHat },
  cumpleanos: { href: "/cumpleanos", icon: Cake },
}

/**
 * Campana del encabezado. En celular abre un popover; en tablet y escritorio,
 * un panel lateral que aprovecha el alto de la pantalla.
 * Evaluaciones: evaluadores ven las suyas (RLS); quienes supervisan, las de toda la empresa.
 * Cada sección solo aparece si el rol puede abrir su pantalla; sin ninguna, no hay campana.
 */
export function KanbanAvisos({ variant = "icon" }: { variant?: "icon" | "row" } = {}) {
  const router = useRouter()
  const { user } = useUser()
  const { canAccess, isEvaluador, loading } = useRole()
  const lateral = useMediaQuery(DESKTOP_QUERY)
  const conSesion = Boolean(user) && !loading
  // Cada sección aparece solo si el rol puede abrir su pantalla (lib/constants/roles).
  const kanbanActivo = conSesion && canAccess(TRAINING_WORKSPACE_PATH)
  const evaluacionesActivas = conSesion && canAccess(DESEMPENO.routes.pending)
  // Contratos, hallazgos y cumpleaños: el pulso ya los cuenta según lo que el rol puede ver.
  const vencimientosActivos = conSesion && !isEvaluador
    && (canAccess("/plantilla") || canAccess(SAFETY_HOME_PATH) || canAccess("/cumpleanos"))
  const activo = kanbanActivo || evaluacionesActivas || vencimientosActivos
  const [open, setOpen] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Al abrir, el foco va al panel y no a la primera fila (evita que aparezca marcada).
  const panelRef = useRef<HTMLDivElement>(null)
  const enfocarPanel = (event: Event) => {
    event.preventDefault()
    panelRef.current?.focus()
  }
  // Se sincroniza al cargar: quien ya dio permiso no vuelve a activarlas.
  const push = useKanbanPush(user?.id ?? null, activo)
  // Con push activo el sistema ya muestra la notificación; el toast sería un duplicado.
  const { avisos, porVencer, loading: kanbanLoading, error: kanbanError, recargar, marcarLeidos } =
    useKanbanAvisos(user?.id ?? null, kanbanActivo,
      aviso => { if (push.state !== "active") notify.info(`${textoAviso(aviso)}: «${aviso.titulo}»`) })
  const { loading: evalLoading, error: evalError, totalVencidas, totalProximas, cargar: recargarEvaluaciones } =
    usePendingEvals(undefined, evaluacionesActivas, { silent: true })

  const pulso = usePulsoAsistente(user?.id, vencimientosActivos)

  if (!activo) return null

  const vencimientos = (pulso?.pendientes ?? []).filter(pendiente => VENCIMIENTOS[pendiente.id])
  const hayVencimientos = vencimientos.length > 0

  const sinLeer = avisos.filter(aviso => !aviso.leido)
  // El contador solo suma lo que pide acción ahora; las próximas se ven al abrir.
  // Contratos y hallazgos cuentan uno por tipo (no por registro), para no llenar el contador.
  const pendientes = sinLeer.length + porVencer.length + totalVencidas
    + vencimientos.filter(pendiente => pendiente.tono === "alerta").length
  const hayEvaluaciones = totalVencidas + totalProximas > 0
  const hayKanban = porVencer.length > 0 || avisos.length > 0
  const cargandoKanban = kanbanActivo && kanbanLoading && !hayKanban
  const cargandoEvaluaciones = evaluacionesActivas && evalLoading && !hayEvaluaciones
  const errores = [kanbanActivo ? kanbanError : null, evaluacionesActivas ? evalError : null]
    .filter((mensaje): mensaje is string => Boolean(mensaje))
  const errorMensaje = errores.length > 0 ? [...new Set(errores)].join(" ") : null
  const desactivandoPush = push.state === "deactivating"
  const hoy = hoyISO()

  function cambiarAbierto(next: boolean) {
    setOpen(next)
    // Las fechas cambian con el día: al abrir se actualiza lo que vence.
    if (next) {
      if (kanbanActivo) void recargar()
      if (evaluacionesActivas) void recargarEvaluaciones()
    }
  }

  function abrirRuta(href: string, alConfirmar?: () => void) {
    setOpen(false)
    if (hasUnsavedChanges()) {
      void confirmUnsavedChanges().then(confirmed => {
        if (!confirmed) return
        alConfirmar?.()
        router.push(href)
      })
      return
    }
    alConfirmar?.()
    router.push(href)
  }

  function configurarPush(accion: () => Promise<void>, exito: string) {
    accion()
      .then(() => notify.success(exito))
      .catch(cause => notify.error(describeSupabaseError(cause, "No se pudieron configurar las notificaciones")))
  }

  function marcar(ids: string[], bloquearTodo = false) {
    if (bloquearTodo) setMarkingAll(true)
    marcarLeidos(ids)
      .catch(cause => notify.error(describeSupabaseError(cause, "No se pudieron marcar los avisos")))
      .finally(() => { if (bloquearTodo) setMarkingAll(false) })
  }

  function reintentar() {
    if (retrying) return
    setRetrying(true)
    const tareas: Promise<unknown>[] = []
    if (kanbanActivo) tareas.push(recargar())
    if (evaluacionesActivas) tareas.push(recargarEvaluaciones())
    void Promise.allSettled(tareas).finally(() => setRetrying(false))
  }

  const campana = (props?: { onClick?: () => void; expanded?: boolean }) => {
    if (variant === "row") {
      return (
        <button
          type="button"
          onClick={props?.onClick}
          aria-haspopup={props?.expanded !== undefined ? "dialog" : undefined}
          aria-expanded={props?.expanded}
          aria-label={pendientes ? `Notificaciones, ${pendientes} pendientes` : "Notificaciones"}
          className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, open ? SIDEBAR_ROW_ACTIVE : SIDEBAR_ROW_IDLE)}
        >
          <span className={cn("grid shrink-0 place-items-center", SIDEBAR_ICON_BOX)} aria-hidden="true">
            <Bell className={SIDEBAR_ICON} />
          </span>
          <span className="min-w-0 flex-1 truncate text-left">Notificaciones</span>
          {pendientes > 0 && (
            <span
              aria-hidden="true"
              className="flex min-w-5 shrink-0 items-center justify-center rounded-sm bg-destructive px-1 text-eyebrow tabular-nums text-destructive-foreground"
            >
              {pendientes > 9 ? "9+" : pendientes}
            </span>
          )}
        </button>
      )
    }
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="relative shrink-0 text-muted-foreground"
        onClick={props?.onClick}
        aria-haspopup={props?.expanded !== undefined ? "dialog" : undefined}
        aria-expanded={props?.expanded}
        aria-label={pendientes ? `Avisos, ${pendientes} pendientes` : "Avisos"}
      >
        <Bell aria-hidden="true" />
        {pendientes > 0 && (
          <span aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-sm bg-destructive px-1 text-eyebrow tabular-nums text-destructive-foreground ring-2 ring-background">
            {pendientes > 9 ? "9+" : pendientes}
          </span>
        )}
      </Button>
    )
  }

  // El ícono del header dice qué es al pasar el cursor; la fila de la barra lateral ya trae su texto.
  const conTooltip = (disparador: ReactNode) => variant === "row" ? disparador : (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>{disparador}</TooltipTrigger>
        <TooltipContent side="bottom" align="end">Avisos</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )

  const acciones = (
    <div className="ml-auto flex items-center gap-1">
      {sinLeer.length > 0 && (
        <Button type="button" variant="ghost" size="xs" className="text-muted-foreground"
          loading={markingAll}
          onClick={() => marcar(sinLeer.map(aviso => aviso.id), true)}>
          Marcar como leídos
        </Button>
      )}
      {(push.state === "active" || desactivandoPush) && (
        <Pista texto={"Desactivar notificaciones en este dispositivo"}><Button type="button" variant="ghost" size="xs" className="px-1 text-muted-foreground"
          disabled={desactivandoPush} aria-busy={desactivandoPush || undefined}
          aria-label={desactivandoPush ? "Desactivando notificaciones en este dispositivo" : "Desactivar notificaciones en este dispositivo"}
          onClick={() => configurarPush(push.desactivar, "Notificaciones desactivadas en este dispositivo")}>
          {desactivandoPush
            ? <Spinner />
            : <BellOff aria-hidden="true" />}
        </Button></Pista>
      )}
    </div>
  )

  const lista: ReactNode = (
    <>
      {errorMensaje && (
        <div className="p-3">
          <Alert variant="destructive" className="grid gap-2 p-3 [&>svg]:left-3 [&>svg]:top-3">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="text-body-sm">{errorMensaje}</AlertDescription>
            <div>
              <Button type="button" variant="outline" size="xs" loading={retrying} onClick={reintentar}>
                <RotateCw aria-hidden="true" />
                Reintentar
              </Button>
            </div>
          </Alert>
        </div>
      )}

      {(hayEvaluaciones || cargandoEvaluaciones) && (
        <section aria-labelledby="avisos-evaluaciones" className="pb-1">
          <h3 id="avisos-evaluaciones" className={SECCION}>Evaluaciones</h3>
          {hayEvaluaciones ? (
            <EvaluationNoticeRows vencidas={totalVencidas} proximas={totalProximas} onOpen={abrirRuta} />
          ) : (
            <div role="status" aria-label="Cargando evaluaciones" className="px-3 py-3">
              <span className="sr-only">Cargando evaluaciones…</span>
              <Skeleton className="h-4 w-1/2" />
            </div>
          )}
        </section>
      )}

      {hayVencimientos && (
        <section aria-labelledby="avisos-vencimientos" className={cn("pb-1", (hayEvaluaciones || cargandoEvaluaciones) && "border-t border-border")}>
          <h3 id="avisos-vencimientos" className={SECCION}>Vencimientos</h3>
          <ul className="divide-y divide-border">
            {vencimientos.map(pendiente => {
              const destino = VENCIMIENTOS[pendiente.id]!
              const Icono = destino.icon
              return (
                <li key={pendiente.id}>
                  <button type="button" className={ITEM} onClick={() => abrirRuta(destino.href)}>
                    <Icono className={cn("size-4 shrink-0", pendiente.tono === "alerta" ? "text-destructive" : "text-primary-text")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-label-sm text-foreground">
                      <span className="tabular-nums">{pendiente.cantidad.toLocaleString("es-MX")}</span> {pendiente.texto}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {(hayKanban || cargandoKanban) && (
        <section aria-labelledby="avisos-kanban" className={cn("pb-1", (hayEvaluaciones || cargandoEvaluaciones || hayVencimientos) && "border-t border-border")}>
          <h3 id="avisos-kanban" className={SECCION}>Kanban</h3>
          {hayKanban ? (
            <ul className="divide-y divide-border">
              {porVencer.map(tarjeta => (
                <li key={tarjeta.id}>
                  <button type="button" className={ITEM} onClick={() => abrirRuta(`/kanban?${PARAM_TARJETA}=${tarjeta.id}`)}>
                    <CalendarDays className="size-4 shrink-0 text-warning-deep" aria-hidden="true" />
                    <Pista texto={tarjeta.titulo}><span className="grid min-w-0 flex-1">
                      <span className="truncate text-label-sm text-foreground">{tarjeta.titulo}</span>
                      <span className="text-body-sm text-muted-foreground">
                        {tarjeta.fecha_limite === hoy ? "Vence hoy" : "Vence mañana"}
                      </span>
                    </span></Pista>
                  </button>
                </li>
              ))}
              {avisos.map(aviso => (
                <li key={aviso.id}>
                  <button type="button" className={ITEM} onClick={() => {
                    abrirRuta(
                      aviso.tarjeta_id ? `/kanban?${PARAM_TARJETA}=${aviso.tarjeta_id}` : "/kanban",
                      () => { if (!aviso.leido) marcar([aviso.id]) },
                    )
                  }}>
                    <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
                      <span className={cn("size-1.5 rounded-sm", aviso.leido ? "bg-transparent" : "bg-primary")} />
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <Pista texto={aviso.titulo}><span className={cn("min-w-0 flex-1 truncate text-label-sm", aviso.leido ? "text-muted-foreground" : "text-foreground")}>
                          {!aviso.leido && <span className="sr-only">Sin leer: </span>}{aviso.titulo}
                        </span></Pista>
                        <time dateTime={aviso.created_at} className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
                          {formatHace(aviso.created_at)}
                        </time>
                      </span>
                      <Pista texto={textoAviso(aviso)}><span className="truncate text-body-sm text-muted-foreground">{textoAviso(aviso)}</span></Pista>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div role="status" aria-label="Cargando avisos de Kanban" className="grid gap-3 px-3 py-3">
              <span className="sr-only">Cargando avisos de Kanban…</span>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          )}
        </section>
      )}

      {!hayKanban && !hayEvaluaciones && !hayVencimientos && !errorMensaje && !cargandoKanban && !cargandoEvaluaciones && (
        <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
          <Bell className="size-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-body-sm text-muted-foreground">Sin avisos por ahora.</p>
        </div>
      )}
    </>
  )

  const pie = (
    <KanbanPushControl state={push.state}
      onActivate={() => configurarPush(push.activar, "Notificaciones activadas en este dispositivo")} />
  )

  const cerrar = (
    <Button type="button" variant="ghost" size="xs" className="px-1 text-muted-foreground"
      aria-label="Cerrar avisos" onClick={() => cambiarAbierto(false)}>
      <X aria-hidden="true" />
    </Button>
  )

  if (lateral) {
    return (
      <>
        {conTooltip(campana({ onClick: () => cambiarAbierto(!open), expanded: open }))}
        <Drawer direction="right" shouldScaleBackground={false} open={open} onOpenChange={cambiarAbierto}>
          <DrawerContent
            raw
            fullViewport
            showHandle={false}
            onOpenAutoFocus={enfocarPanel}
            className="inset-y-0 left-auto right-0 mt-0 w-96 max-w-[calc(100vw-3rem)] overflow-hidden rounded-none border-y-0 border-r-0 border-l border-border shadow-(--floating-shadow)"
          >
            <div ref={panelRef} tabIndex={-1} className="safe-top safe-right flex h-full min-h-0 flex-col outline-none">
              {/* Misma altura que el encabezado de la app. */}
              <div className="flex h-[var(--workspace-header-height)] shrink-0 items-center gap-2 border-b border-border pl-3 pr-1">
                <DrawerTitle className="text-label-sm text-foreground">Avisos</DrawerTitle>
                <DrawerDescription className="sr-only">{DESCRIPCION}</DrawerDescription>
                {acciones}
                {cerrar}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{lista}</div>
              {pie}
            </div>
          </DrawerContent>
        </Drawer>
      </>
    )
  }

  return (
    <Popover open={open} onOpenChange={cambiarAbierto}>
      {conTooltip(<PopoverTrigger asChild>{campana()}</PopoverTrigger>)}
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] overflow-hidden p-0 outline-none" aria-label="Avisos"
        onOpenAutoFocus={enfocarPanel}>
        <div className="flex min-h-(--control-height) items-center gap-2 border-b border-border pl-3 pr-1">
          <h2 className="text-label-sm text-foreground">Avisos</h2>
          {acciones}
          {cerrar}
        </div>
        <div ref={panelRef} tabIndex={-1} className="max-h-[min(28rem,70dvh)] overflow-y-auto overscroll-contain outline-none">{lista}</div>
        {pie}
      </PopoverContent>
    </Popover>
  )
}
