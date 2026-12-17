"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowLeft, Dot, Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { DESKTOP_NAV_ID, getRouteLabel, MOBILE_NAV_ID } from "@/lib/navigation"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { confirmUnsavedChanges, hasUnsavedChanges } from "@/lib/unsaved-changes"
import { WorkspaceContainer } from "@/components/ui/workspace-container"
import { KanbanAvisos } from "@/components/kanban-avisos"
import { SidebarToggleIcon } from "@/components/ui/sidebar-toggle-icon"
import { Kbd, useTeclaMod } from "@/components/ui/kbd"
import type { TrailLevel } from "@/components/ui/header-trail"
import { RanaHeader } from "@/components/asistente/rana-header"
import { ASISTENTE_PANEL_ID } from "@/components/asistente/asistente-ventana"
import { alternarPanel, usePanelAbierto } from "@/lib/panel-derecho"

/** Nivel anterior de la ruta del header (p. ej. Plantilla › Puestos). */
export interface HeaderCrumb {
  label: string
  href: string
  /** Regresa con el historial (conserva búsqueda, filtros y scroll de donde se vino). */
  back?: boolean
}

interface Segmento {
  label: string
  href?: string
  back?: boolean
  onSelect?: () => void
  esPagina?: boolean
}

const CRUMB_LINK = "inline-flex min-h-(--control-height-sm) min-w-0 items-center gap-2 rounded-md text-muted-foreground transition-colors hover:text-foreground [&_*]:hover:text-foreground"

/**
 * Ruta de la página: niveles anteriores como enlaces, la página (h1) y los niveles que la página sumó
 * (apartado, detalle). Va en el header; con barra superior, arriba del contenido de las subpáginas.
 */
export function RutaPagina({ title, parents = [], trail = [], className }: {
  title?: string
  parents?: readonly HeaderCrumb[]
  trail?: readonly TrailLevel[]
  className?: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const pageLabel = title ?? getRouteLabel(pathname)

  // Ruta completa: páginas anteriores, la página y los niveles que la página sumó (apartado, detalle).
  // Un nivel con `volver` vuelve clic el segmento anterior a él.
  const segmentos: Segmento[] = [
    ...parents.map(crumb => ({ label: crumb.label, href: crumb.href, back: crumb.back })),
    ...(pageLabel ? [{ label: pageLabel, esPagina: true }] : []),
  ]
  for (const nivel of trail) {
    if (nivel.volver && segmentos.length) segmentos[segmentos.length - 1] = { ...segmentos[segmentos.length - 1], onSelect: nivel.volver }
    segmentos.push(...nivel.crumbs.map(crumb => ({ label: crumb.label })))
  }

  // Con una captura sin guardar se confirma antes de salir; `back` regresa con el historial.
  const navegar = (event: { preventDefault: () => void }, segmento: Segmento) => {
    if (!segmento.href) return
    const href = segmento.href
    if (hasUnsavedChanges()) {
      event.preventDefault()
      void confirmUnsavedChanges().then(confirmed => {
        if (!confirmed) return
        if (segmento.back) router.back()
        else router.push(href)
      })
      return
    }
    if (segmento.back) {
      event.preventDefault()
      router.back()
    }
  }

  // El último nivel es el actual. En celular solo cabe la flecha y el actual.
  return (
    <nav aria-label="Ruta" className={cn("flex min-w-0 items-center", className)}>
      <ol className="flex min-w-0 items-center gap-1.5">
        {segmentos.map((segmento, index) => {
          const actual = index === segmentos.length - 1
          const previo = index === segmentos.length - 2
          // Mismo tamaño y peso en todos los niveles: solo el color distingue el actual de los anteriores.
          const estilo = cn("truncate text-label-sm", actual ? "text-foreground" : "text-muted-foreground")
          const texto = segmento.esPagina
            ? <h1 className={estilo}>{segmento.label}</h1>
            : <span className={estilo}>{segmento.label}</span>
          const enlace = !actual && (segmento.href || segmento.onSelect)
          // En celular solo la flecha; desde md, el nombre del nivel.
          const volver = (
            <>
              <ArrowLeft className="size-4 shrink-0 md:hidden" aria-hidden="true" />
              <span className="hidden min-w-0 md:flex">{texto}</span>
            </>
          )
          return (
            <li key={`${index}-${segmento.label}`} aria-current={actual ? "page" : undefined}
              className={cn("min-w-0 items-center gap-1", actual || previo ? "flex" : "hidden md:flex")}>
              {enlace ? (
                segmento.href ? (
                  <Link href={segmento.href} onNavigate={event => navegar(event, segmento)}
                    aria-label={`Volver a ${segmento.label}`} className={CRUMB_LINK}>{volver}</Link>
                ) : (
                  <button type="button" onClick={segmento.onSelect} aria-label={`Volver a ${segmento.label}`} className={CRUMB_LINK}>{volver}</button>
                )
              ) : (
                // flex y no inline: un texto suelto hereda la altura de línea del cuerpo y queda 1–2px más abajo
                // que los enlaces. Así todos los niveles se centran igual.
                <span className={cn("flex min-w-0", !actual && "hidden md:flex")}>{texto}</span>
              )}
              {/* Separador: punto medio tenue entre niveles (solo desde md; en celular hay flecha). */}
              {!actual && <Dot aria-hidden="true" className="hidden size-4 shrink-0 text-muted-foreground/60 md:block" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * Botón "Pregúntale" del header: abre o cierra el asistente en el panel derecho.
 * `soloIcono` (barra superior): la rana sola; el texto queda para el lector de pantalla.
 */
export function BotonAsistente({ soloIcono = false }: { soloIcono?: boolean }) {
  const teclaMod = useTeclaMod()
  const asistenteAbierto = usePanelAbierto("asistente")
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={soloIcono ? "icon-sm" : "icon-sm-label"}
          onClick={() => alternarPanel("asistente")}
          aria-controls={asistenteAbierto ? ASISTENTE_PANEL_ID : undefined}
          aria-expanded={asistenteAbierto}
          aria-keyshortcuts="Control+J Meta+J"
          // Abierto se ve seleccionado (.ui-seleccion), no como el hover.
          className={cn("shrink-0", asistenteAbierto ? "ui-seleccion text-primary-text hover:text-primary-text" : "text-muted-foreground")}
        >
          <RanaHeader activa={asistenteAbierto} mini={soloIcono} />
          <span className={soloIcono ? "sr-only" : undefined}>Pregúntale</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="flex items-center gap-2">
        Asistente<Kbd>{teclaMod} J</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

interface HeaderProps {
  title?: string
  /** Niveles anteriores, del más general al más cercano; la página actual va después. */
  parents?: readonly HeaderCrumb[]
  /** Niveles dentro de la página (useHeaderTrail), en orden; van después de la página. */
  trail?: readonly TrailLevel[]
  showMobileSidebar: boolean
  onOpenSidebar: () => void
  /** Escritorio: la barra lateral está oculta por completo. */
  sidebarCollapsed: boolean
  onToggleSidebar: () => void
  /** Solo en móvil (menú y título): en escritorio la hora y los avisos van en la barra lateral. */
  mobileOnly?: boolean
  /** Lugar donde la página pone su búsqueda (HeaderSearch), antes de los avisos. */
  searchSlotRef?: (element: HTMLDivElement | null) => void
  /** Botón de acciones rápidas del workspace (QuickActions), entre la búsqueda y los avisos. */
  quickActions?: ReactNode
  /** Sin la campana de Avisos (con barra superior). */
  sinAvisos?: boolean
  className?: string
}

export default function Header({
  title,
  parents = [],
  trail = [],
  showMobileSidebar,
  onOpenSidebar,
  sidebarCollapsed,
  onToggleSidebar,
  mobileOnly = false,
  searchSlotRef,
  quickActions,
  sinAvisos = false,
  className,
}: HeaderProps) {
  const sidebarLabel = sidebarCollapsed ? "Mostrar Menú" : "Ocultar Menú"
  const teclaMod = useTeclaMod()

  return (
    // Altura y barra de estado: .workspace-header en globals.css.
    // Móvil: sticky con bg-background y hairline inferior; escritorio: estático y transparente sobre --workspace-tray con hairline inferior.
    // viewTransitionName: el header queda fijo y encima al cambiar de página (globals.css).
    <header className={cn("workspace-header sticky top-0 z-20 shrink-0 border-b border-border bg-background md:static", mobileOnly && "md:hidden", className)}
      style={{ viewTransitionName: "workspace-header" }}>
      {/* Mismo contenedor que el contenido (a todo lo ancho): título y botones alineados con la página de abajo. */}
      <WorkspaceContainer fullWidth className="flex h-full items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenSidebar}
          aria-label="Abrir menú de navegación"
          aria-controls={showMobileSidebar ? MOBILE_NAV_ID : undefined}
          aria-expanded={showMobileSidebar}
          className="shrink-0 md:hidden"
        >
          <Menu aria-hidden="true" />
        </Button>
        {/* Escritorio: muestra u oculta la barra lateral, antes del título. */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onToggleSidebar}
              aria-label={sidebarLabel}
              aria-controls={DESKTOP_NAV_ID}
              aria-expanded={!sidebarCollapsed}
              className="-ml-2 hidden shrink-0 md:inline-flex"
            >
              <SidebarToggleIcon collapsed={sidebarCollapsed} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="flex items-center gap-2">
            {sidebarLabel}<Kbd>{teclaMod} B</Kbd>
          </TooltipContent>
        </Tooltip>

        <RutaPagina title={title} parents={parents} trail={trail} className="flex-1" />

        {/* Herramientas de la página (búsqueda) | herramientas de todo el sistema (acciones y avisos).
            La línea solo aparece cuando la página puso su búsqueda. */}
        <div ref={searchSlotRef} className="peer flex min-w-0 shrink items-center" />
        {!mobileOnly && <span aria-hidden="true" className="mx-1 hidden h-4 w-px shrink-0 bg-border peer-empty:hidden md:block" />}

        {!mobileOnly && quickActions}
        {!mobileOnly && <BotonAsistente />}
        {!mobileOnly && !sinAvisos && <KanbanAvisos />}
      </WorkspaceContainer>
    </header>
  )
}
