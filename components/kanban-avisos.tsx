"use client"

import { Spinner } from "@/components/ui/spinner"
import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { BadgeAlert, BadgeCheck, Bell, BellOff, Cake, CalendarDays, CalendarOff, FileClock, HardHat, RotateCw, X } from "lucide-react"
import type { PendienteDia } from "@/app/api/asistente/pulso/route"
import { usePulsoAsistente } from "@/lib/asistente/use-pulso-asistente"
import { SAFETY_HOME_PATH } from "@/lib/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { SIDE_PANEL_QUERY, SidePanel } from "@/components/ui/side-panel"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"
import { useRole, useUser } from "@/lib/hooks"
import { useKanbanAvisos } from "@/lib/hooks/useKanbanAvisos"
import { usePendingEvals } from "@/lib/hooks/usePendingEvals"
import { useKanbanPush } from "@/lib/hooks/useKanbanPush"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { abrirPanel, cerrarPanel, usePanelAbierto } from "@/lib/panel-derecho"
import { KanbanPushControl } from "@/components/kanban-push-control"
import { EvaluationNoticeRows } from "@/components/evaluation-notice-rows"
import { notify } from "@/lib/notify"
import { confirmUnsavedChanges, hasUnsavedChanges } from "@/lib/unsaved-changes"
import { cn } from "@/lib/utils"
import { enlaceTarjeta, formatHace, hoyISO, textoAviso } from "@/lib/kanban"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { RECRUITMENT_LEAVE_PATH, TRAINING_WORKSPACE_PATH } from "@/lib/workspace-paths"
import { useAusenciasAvisos } from "@/lib/reclutamiento/use-ausencias-avisos"
import { ESTADO_AUSENCIA, etiquetaTipo } from "@/lib/reclutamiento/ausencias"
import { formatFechaCorta } from "@/lib/fechas"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { SIDEBAR_ICON, SIDEBAR_ICON_BOX, SIDEBAR_ROW, SIDEBAR_ROW_ACTIVE, SIDEBAR_ROW_BASE, SIDEBAR_ROW_IDLE } from "@/components/sidebar-density"
import { Pista } from "@/components/ui/tooltip"

const SECCION = "px-3 pb-1 pt-3 text-eyebrow text-muted-foreground"
const ITEM = "flex min-h-(--menu-item-height) w-full min-w-0 items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-accent focus-inset"
const PANEL_ID = "panel-avisos"

/** Vencimientos de la campana (del pulso): a dónde lleva cada uno y su ícono. */
const VENCIMIENTOS: Partial<Record<PendienteDia["id"], { href: string; icon: typeof Cake }>> = {
  contratos: { href: "/plantilla", icon: FileClock },
  hallazgos: { href: SAFETY_HOME_PATH, icon: HardHat },
  cumpleanos: { href: "/cumpleanos", icon: Cake },
}

/**
 * Campana del encabezado. Abre los avisos en el panel derecho que comparte con el asistente
 * (SidePanel): en escritorio, a un lado de la página; en teléfono y tablet, a pantalla completa.
 * Evaluaciones: evaluadores ven las suyas (RLS); quienes supervisan, las de toda la empresa.
 * Cada sección solo aparece si el rol puede abrir su pantalla; sin ninguna, no hay campana.
 */
export function KanbanAvisos({ variant = "icon" }: { variant?: "icon" | "row" } = {}) {
  const router = useRouter()
  const { user } = useUser()
  const { canAccess, isEvaluador, loading, role } = useRole()
  const lateral = useMediaQuery(SIDE_PANEL_QUERY)
  // Clave por instancia: el evaluador tiene la campana en la barra y en el menú del teléfono, y
  // solo la que se tocó muestra el panel.
  const clave = `avisos-${useId()}`
  const open = usePanelAbierto(clave)
  const conSesion = Boolean(user) && !loading
  // Cada sección aparece solo si el rol puede abrir su pantalla (lib/constants/roles).
  const kanbanActivo = conSesion && canAccess(TRAINING_WORKSPACE_PATH)
  const evaluacionesActivas = conSesion && canAccess(DESEMPENO.routes.pending)
  // Contratos, hallazgos y cumpleaños: el pulso ya los cuenta según lo que el rol puede ver.
  const vencimientosActivos = conSesion && !isEvaluador
    && (canAccess("/plantilla") || canAccess(SAFETY_HOME_PATH) || canAccess("/cumpleanos"))
  const ausenciasActivas = conSesion && canAccess(RECRUITMENT_LEAVE_PATH)
  const activo = kanbanActivo || evaluacionesActivas || vencimientosActivos || ausenciasActivas
  const [markingAll, setMarkingAll] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Al abrir, el foco va a la lista y no a la primera fila (evita que aparezca marcada).
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) panelRef.current?.focus() }, [open])
  // Se sincroniza al cargar: quien ya dio permiso no vuelve a activarlas.
  const push = useKanbanPush(user?.id ?? null, activo)
  // Con push activo el sistema ya muestra la notificación; el toast sería un duplicado.
  const { avisos, porVencer, loading: kanbanLoading, error: kanbanError, recargar, marcarLeidos } =
    useKanbanAvisos(user?.id ?? null, kanbanActivo,
      aviso => { if (push.state !== "active") notify.info(`${textoAviso(aviso)}: «${aviso.titulo}»`) })
  const { loading: evalLoading, error: evalError, totalVencidas, totalProximas, cargar: recargarEvaluaciones } =
    usePendingEvals(undefined, evaluacionesActivas, { silent: true })

  const pulso = usePulsoAsistente(user?.id, vencimientosActivos)
  const ausencias = useAusenciasAvisos(user?.id ?? null, role === "dev", ausenciasActivas)

  if (!activo) return null

  const vencimientos = (pulso?.pendientes ?? []).filter(pendiente => VENCIMIENTOS[pendiente.id])
  const hayVencimientos = vencimientos.length > 0

  const sinLeer = avisos.filter(aviso => !aviso.leido)
  // El contador solo suma lo que pide acción ahora; las próximas se ven al abrir.
  // Contratos y hallazgos cuentan uno por tipo (no por registro), para no llenar el contador.
  const pendientes = sinLeer.length + porVencer.length + totalVencidas
    + vencimientos.filter(pendiente => pendiente.tono === "alerta").length
    // Ausencias por autorizar cuentan una vez, como los vencimientos; cada resultado nuevo, uno.
    + (ausencias.porAutorizar > 0 ? 1 : 0) + ausencias.resueltas.length
  const hayAusencias = ausencias.porAutorizar > 0 || ausencias.resueltas.length > 0
  const hayEvaluaciones = totalVencidas + totalProximas > 0
  const hayKanban = porVencer.length > 0 || avisos.length > 0
  const cargandoKanban = kanbanActivo && kanbanLoading && !hayKanban
  const cargandoEvaluaciones = evaluacionesActivas && evalLoading && !hayEvaluaciones
  const errores = [kanbanActivo ? kanbanError : null, evaluacionesActivas ? evalError : null, ausenciasActivas ? ausencias.error : null]
    .filter((mensaje): mensaje is string => Boolean(mensaje))
  const errorMensaje = errores.length > 0 ? [...new Set(errores)].join(" ") : null
  const desactivandoPush = push.state === "deactivating"
  const hoy = hoyISO()

  function cambiarAbierto(next: boolean) {
    if (!next) {
      cerrarPanel(clave)
      return
    }
    abrirPanel(clave)
    // Las fechas cambian con el día: al abrir se actualiza lo que vence.
    if (kanbanActivo) void recargar()
    if (evaluacionesActivas) void recargarEvaluaciones()
    if (ausenciasActivas) void ausencias.cargar()
  }

  // Como el asistente: en escritorio el panel sigue abierto junto a la página nueva.
  function abrirRuta(href: string, alConfirmar?: () => void) {
    if (!lateral) cerrarPanel(clave)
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
    if (ausenciasActivas) tareas.push(ausencias.cargar())
    void Promise.allSettled(tareas).finally(() => setRetrying(false))
  }

  const campana = () => {
    if (variant === "row") {
      return (
        <button
          type="button"
          onClick={() => cambiarAbierto(!open)}
          aria-controls={open ? PANEL_ID : undefined}
          aria-expanded={open}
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
        className="relative shrink-0 text-muted-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
        onClick={() => cambiarAbierto(!open)}
        aria-controls={open ? PANEL_ID : undefined}
        aria-expanded={open}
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

      {hayAusencias && (
        <section aria-labelledby="avisos-ausencias" className={cn("pb-1", (hayEvaluaciones || cargandoEvaluaciones || hayVencimientos) && "border-t border-border")}>
          <h3 id="avisos-ausencias" className={SECCION}>Ausencias</h3>
          <ul className="divide-y divide-border">
            {ausencias.porAutorizar > 0 && (
              <li>
                <button type="button" className={ITEM} onClick={() => abrirRuta(RECRUITMENT_LEAVE_PATH)}>
                  <CalendarOff className="size-4 shrink-0 text-warning-deep" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-label-sm text-foreground">
                    <span className="tabular-nums">{ausencias.porAutorizar}</span> {ausencias.porAutorizar === 1 ? "solicitud por autorizar" : "solicitudes por autorizar"}
                  </span>
                </button>
              </li>
            )}
            {ausencias.resueltas.map(ausencia => {
              const autorizada = ausencia.estado === "autorizada"
              const Icono = autorizada ? BadgeCheck : BadgeAlert
              return (
                <li key={ausencia.id}>
                  <button type="button" className={ITEM} onClick={() => abrirRuta(RECRUITMENT_LEAVE_PATH)}>
                    <Icono className={cn("size-4 shrink-0", autorizada ? "text-success" : "text-destructive")} aria-hidden="true" />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-label-sm text-foreground">{etiquetaTipo(ausencia.tipo)}: {ESTADO_AUSENCIA[ausencia.estado].label.toLowerCase()}</span>
                      <span className="truncate text-body-sm tabular-nums text-muted-foreground">
                        {formatFechaCorta(ausencia.inicio)}{ausencia.fin !== ausencia.inicio && ` – ${formatFechaCorta(ausencia.fin)}`}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {(hayKanban || cargandoKanban) && (
        <section aria-labelledby="avisos-kanban" className={cn("pb-1", (hayEvaluaciones || cargandoEvaluaciones || hayVencimientos || hayAusencias) && "border-t border-border")}>
          <h3 id="avisos-kanban" className={SECCION}>Kanban</h3>
          {hayKanban ? (
            <ul className="divide-y divide-border">
              {porVencer.map(tarjeta => (
                <li key={tarjeta.id}>
                  <button type="button" className={ITEM} onClick={() => abrirRuta(enlaceTarjeta(tarjeta.id, tarjeta.tablero))}>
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
                      aviso.tarjeta_id ? enlaceTarjeta(aviso.tarjeta_id, aviso.kanban_tarjetas?.tablero) : "/kanban",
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

      {!hayKanban && !hayEvaluaciones && !hayVencimientos && !hayAusencias && !errorMensaje && !cargandoKanban && !cargandoEvaluaciones && (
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

  // Mismo encabezado que el asistente: en el teléfono cerrar va a la izquierda.
  const cerrar = (
    <Pista texto="Cerrar avisos"><Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground"
      aria-label="Cerrar avisos" onClick={() => cambiarAbierto(false)}>
      <X className="size-4" aria-hidden="true" />
    </Button></Pista>
  )

  const encabezado = (
    <div className="flex min-w-0 items-center gap-2">
      {!lateral && cerrar}
      <h2 className="truncate text-label-sm text-foreground">Avisos</h2>
      {acciones}
      {lateral && cerrar}
    </div>
  )

  return (
    <>
      {conTooltip(campana())}
      <SidePanel open={open} id={PANEL_ID} label="Avisos" encabezado={encabezado} onClose={() => cambiarAbierto(false)}>
        <div ref={panelRef} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">{lista}</div>
        {pie}
      </SidePanel>
    </>
  )
}
