"use client"

import { esCampoEditable } from "@/components/ui/kbd"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { usePathname } from "next/navigation"
import { LogOut, Monitor, Moon, Settings, Sun, X, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { SidebarUpdateCard } from "@/components/sidebar-update-card"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { congelarMain } from "@/lib/congelar-main"
import { ASSISTANT_SHOWCASE_PATH, DESKTOP_NAV_ID, isActiveRoute, MOBILE_NAV_ID, SIDEBAR_COLLAPSED_ATTR, SIDEBAR_COLLAPSED_KEY, SIDEBAR_COMPACT_MEDIA, type WorkspaceId } from "@/lib/navigation"
import { WorkspaceBrand } from "@/components/workspace-switcher"
import { Guirnalda } from "@/components/navidad"
import { ChangelogButton } from "@/components/changelog"
import { IconoRana } from "@/components/asistente/icono-rana"
import { SidebarNav } from "@/components/sidebar-nav"
import { KanbanAvisos } from "@/components/kanban-avisos"
import { useLogout } from "@/components/use-logout"
import { useTheme } from "@/components/theme-context"
import { useRole } from "@/lib/hooks/useRole"
import { abrirAjustes, useAjustesAbierto } from "@/lib/ajustes"
import { useConteosBarra } from "@/lib/hooks/useConteosBarra"
import { THEME_MODE_LABELS, type ThemeMode } from "@/lib/theme/constants"
import { SIDEBAR_ICON, SIDEBAR_ICON_BOX, SIDEBAR_ROW, SIDEBAR_ROW_ACTIVE, SIDEBAR_ROW_BASE, SIDEBAR_ROW_IDLE } from "@/components/sidebar-density"
// Mismo límite que `md`; la visibilidad del panel sigue en CSS.
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import type { ReactNode } from "react"

type StoredPreference = "true" | "false" | "none"

function leerPreferencia(): StoredPreference {
  try {
    const value = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)
    if (value === "true" || value === "false") return value
    return "none"
  } catch {
    // Sin almacenamiento (se lee en cada render): se trata como sin preferencia manual.
    return "none"
  }
}

export interface SidebarApi {
  showMobileSidebar: boolean
  openMobileSidebar: () => void
  isSidebarCollapsed: boolean
  /** Ya se leyó la preferencia guardada: desde aquí abrir y cerrar se anima. */
  isSidebarReady: boolean
  toggleSidebar: () => void
}

let limpiarToggle: (() => void) | null = null

/** La barra lateral se anima con CSS (transition de width): se suelta al terminar esa transición. */
function freezeMainDuringToggle() {
  limpiarToggle?.()
  const sidebar = document.getElementById(DESKTOP_NAV_ID)
  const inner = sidebar?.firstElementChild
  if (!sidebar || !(inner instanceof HTMLElement) || !sidebar.offsetParent) return

  const opening = sidebar.dataset.collapsed === "true"
  // Con la barra cerrada la bandeja se separa del borde (margen izquierdo = el derecho): main gana o
  // pierde el ancho de la barra menos ese margen, no el ancho completo.
  const bandeja = sidebar.parentElement?.querySelector(".workspace-frame")
  const margen = bandeja ? parseFloat(getComputedStyle(bandeja).marginRight) : 0
  const cambio = inner.offsetWidth - margen
  let soltar = () => {}
  const release = (event: TransitionEvent) => {
    if (event.target !== sidebar || event.propertyName !== "width") return
    soltar()
  }
  const cleanup = () => {
    sidebar.removeEventListener("transitionend", release)
    sidebar.removeEventListener("transitioncancel", release)
    if (limpiarToggle === soltar) limpiarToggle = null
  }
  sidebar.addEventListener("transitionend", release)
  sidebar.addEventListener("transitioncancel", release)
  soltar = congelarMain(opening ? -cambio : cambio, cleanup)
  limpiarToggle = soltar
}

export function useSidebar({ allowToggle = true }: { allowToggle?: boolean } = {}): SidebarApi & {
  setShowMobileSidebar: (v: boolean) => void
} {
  const [showMobileSidebar, setShowMobileSidebar] = useState(false)
  // La preferencia guardada se lee al hidratar (null en el servidor); lo que elija la persona manda.
  const guardada = useLecturaNavegador(leerPreferencia, null)
  const compact = useMediaQuery(SIDEBAR_COMPACT_MEDIA)
  const [elegida, setElegida] = useState<boolean | null>(null)
  const isSidebarCollapsed = elegida !== null
    ? elegida
    : guardada === "true"
      ? true
      : guardada === "false"
        ? false
        : compact
  const preferenceLoaded = guardada !== null

  const openMobileSidebar = useCallback(() => setShowMobileSidebar(true), [])
  const toggleSidebar = useCallback(() => {
    freezeMainDuringToggle()
    setElegida(!isSidebarCollapsed)
  }, [isSidebarCollapsed])

  useEffect(() => {
    if (!preferenceLoaded) return
    document.documentElement.toggleAttribute(SIDEBAR_COLLAPSED_ATTR, isSidebarCollapsed)
    if (elegida === null) return
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(elegida))
    } catch (error) {
      console.error("No se pudo guardar la preferencia de la barra lateral.", error)
    }
  }, [elegida, isSidebarCollapsed, preferenceLoaded])

  // Atajo Ctrl+B / Cmd+B en escritorio para alternar la barra sin soltar el teclado.
  useEffect(() => {
    if (!allowToggle) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() !== "b" || esCampoEditable(event.target)) return
      if (!window.matchMedia(DESKTOP_QUERY).matches) return
      event.preventDefault()
      toggleSidebar()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [allowToggle, toggleSidebar])

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY)
    const closeOnDesktop = () => {
      if (desktop.matches) setShowMobileSidebar(false)
    }
    desktop.addEventListener("change", closeOnDesktop)
    closeOnDesktop()
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])

  return {
    showMobileSidebar,
    setShowMobileSidebar,
    openMobileSidebar,
    isSidebarCollapsed,
    isSidebarReady: preferenceLoaded,
    toggleSidebar,
  }
}

function SidebarBrand({
  onClose,
  workspace,
  onWorkspaceChange,
  showDivider = false,
}: {
  onClose?: () => void
  workspace: WorkspaceId
  onWorkspaceChange?: (workspace: WorkspaceId) => void
  showDivider?: boolean
}) {
  return (
    <div
      className={cn(
        "relative mx-3 mb-2 flex min-h-(--workspace-header-height) shrink-0 items-center py-2",
        showDivider && "border-b border-sidebar-border",
      )}
    >
      <WorkspaceBrand workspace={workspace} mobile={Boolean(onClose)} onWorkspaceChange={onWorkspaceChange} onChanged={onClose} />
      {onClose && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          aria-label="Cerrar menú"
          className="absolute right-0 w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

const THEME_ORDER: readonly ThemeMode[] = ["system", "light", "dark"]
const THEME_ICON: Record<ThemeMode, LucideIcon> = { system: Monitor, light: Sun, dark: Moon }

function SidebarEvaluadorFooter({
  showStatus,
  signingOut,
  onLogout,
}: {
  showStatus: boolean
  signingOut: boolean
  onLogout: () => void
}) {
  const { themeMode, setThemeMode } = useTheme()
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(themeMode) + 1) % THEME_ORDER.length]
  const ThemeIcon = THEME_ICON[themeMode]

  return (
    <div className="space-y-0.5">
      {showStatus && <KanbanAvisos variant="row" />}
      <button
        type="button"
        onClick={() => setThemeMode(nextTheme)}
        aria-label={`Tema: ${THEME_MODE_LABELS[themeMode]}. Cambiar a ${THEME_MODE_LABELS[nextTheme]}`}
        className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE)}
      >
        <span className={cn("grid shrink-0 place-items-center", SIDEBAR_ICON_BOX)} aria-hidden="true">
          <ThemeIcon className={SIDEBAR_ICON} />
        </span>
        <span className="min-w-0 flex-1 truncate text-left">Tema</span>
        <span className="shrink-0 text-body-sm text-muted-foreground">{THEME_MODE_LABELS[themeMode]}</span>
      </button>
      <button
        type="button"
        disabled={signingOut}
        onClick={onLogout}
        className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE, "disabled:pointer-events-none disabled:opacity-50")}
      >
        <span className={cn("grid shrink-0 place-items-center", SIDEBAR_ICON_BOX)} aria-hidden="true">
          {signingOut ? <Spinner className={SIDEBAR_ICON} /> : <LogOut className={SIDEBAR_ICON} />}
        </span>
        <span className="truncate">Cerrar sesión</span>
      </button>
    </div>
  )
}

function SidebarFooterActions({
  settingsActive,
  onNavigate,
  signingOut,
  onLogout,
}: {
  settingsActive: boolean
  onNavigate?: () => void
  signingOut: boolean
  onLogout: () => void
}) {
  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={() => { onNavigate?.(); abrirAjustes() }}
        aria-haspopup="dialog"
        className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, settingsActive ? SIDEBAR_ROW_ACTIVE : SIDEBAR_ROW_IDLE)}
      >
        <span className={cn("grid shrink-0 place-items-center", SIDEBAR_ICON_BOX)} aria-hidden="true">
          <Settings className={SIDEBAR_ICON} />
        </span>
        <span className="truncate">Ajustes</span>
      </button>
      <button
        type="button"
        disabled={signingOut}
        onClick={onLogout}
        className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE, "disabled:pointer-events-none disabled:opacity-50")}
      >
        <span className={cn("grid shrink-0 place-items-center", SIDEBAR_ICON_BOX)} aria-hidden="true">
          {signingOut ? <Spinner className={SIDEBAR_ICON} /> : <LogOut className={SIDEBAR_ICON} />}
        </span>
        <span className="truncate">Cerrar sesión</span>
      </button>
    </div>
  )
}

/**
 * Placa de la máquina al pie de la barra (el panel de la máquina, design.md): marco fino con un
 * remache en cada esquina. Dentro van Ajustes y Cerrar sesión.
 */
function PlacaMaquina({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("placa-maquina relative shrink-0 rounded-md border border-sidebar-border p-1", className)}>{children}</div>
}

/** Fecha, hora y avisos sobre la cuenta (vista sin encabezado). */
interface SidebarProps {
  showMobileSidebar: boolean
  setShowMobileSidebar: (v: boolean) => void
  /** Escritorio: la barra se oculta por completo; se abre y cierra desde el header. */
  isCollapsed: boolean
  /** Hasta que se lee la preferencia, el estado inicial sale del atributo de <html> y no se anima. */
  isReady: boolean
  workspace: WorkspaceId
  onWorkspaceChange: (workspace: WorkspaceId) => void
  /** Campana de avisos en la barra lateral, para la vista sin encabezado (evaluador). */
  showStatus?: boolean
  /** Botón de Novedades del sistema; el evaluador no las ve. */
  showNovedades?: boolean
}

export default function Sidebar({
  showMobileSidebar,
  setShowMobileSidebar,
  isCollapsed,
  isReady,
  workspace,
  onWorkspaceChange,
  showStatus = false,
  showNovedades = true,
}: SidebarProps) {
  const pathname = usePathname()
  const { isEvaluador, role } = useRole()
  const { signingOut, logout } = useLogout()
  // Una sola lectura para la barra de escritorio y el menú de celular.
  const conteos = useConteosBarra(workspace, role === "dev", pathname ?? "")
  const settingsActive = useAjustesAbierto()
  const asistenteActive = isActiveRoute(pathname, ASSISTANT_SHOWCASE_PATH)
  const closeMobile = useCallback(() => setShowMobileSidebar(false), [setShowMobileSidebar])

  return (
    <>
      <Drawer direction="left" shouldScaleBackground={false} open={showMobileSidebar} onOpenChange={setShowMobileSidebar}>
        <DrawerContent
          id={MOBILE_NAV_ID}
          raw
          fullViewport
          showHandle={false}
          // Panel lateral izquierdo: deja ver el velo a la derecha para cerrar al tocar fuera.
          className="inset-y-0 left-0 right-auto mt-0 w-[min(18rem,calc(100vw-3rem))] rounded-none border-y-0 border-l-0 border-r border-sidebar-border shadow-(--floating-shadow)"
        >
          <div className="safe-top safe-left flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
            <DrawerTitle className="sr-only">Menú principal</DrawerTitle>
            <DrawerDescription className="sr-only">
              Navegación entre las secciones de la aplicación
            </DrawerDescription>

            <SidebarBrand
              onClose={closeMobile}
              workspace={workspace}
              onWorkspaceChange={isEvaluador ? undefined : onWorkspaceChange}
              showDivider={isEvaluador}
            />
            <SidebarNav pathname={pathname} onNavigate={closeMobile} workspace={workspace} conteos={conteos} />
            <SidebarUpdateCard />
            {showNovedades && (
              <div className="flex shrink-0 flex-col gap-0.5 px-3 pb-2">
                <Link
                  href={ASSISTANT_SHOWCASE_PATH}
                  onClick={closeMobile}
                  aria-current={asistenteActive ? "page" : undefined}
                  className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, asistenteActive ? SIDEBAR_ROW_ACTIVE : SIDEBAR_ROW_IDLE)}
                >
                  <span className={cn("grid shrink-0 place-items-center rounded-md", SIDEBAR_ICON_BOX, asistenteActive ? "text-primary-text" : "text-muted-foreground")}>
                    <IconoRana className={SIDEBAR_ICON} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">Asistente</span>
                  <Badge size="sm" className="ml-auto shrink-0">Nuevo</Badge>
                </Link>
                <ChangelogButton onOpen={closeMobile}
                  triggerClassName={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE)} iconBoxClassName={SIDEBAR_ICON_BOX} iconClassName={SIDEBAR_ICON} />
              </div>
            )}
            <Guirnalda className="shrink-0 px-3 pb-2" />
            <PlacaMaquina className="safe-bottom-content mx-3 mb-3">
              {isEvaluador ? (
                <SidebarEvaluadorFooter
                  showStatus={showStatus}
                  signingOut={signingOut}
                  onLogout={() => { closeMobile(); void logout() }}
                />
              ) : (
                <SidebarFooterActions
                  settingsActive={settingsActive}
                  onNavigate={closeMobile}
                  signingOut={signingOut}
                  onLogout={() => { closeMobile(); void logout() }}
                />
              )}
            </PlacaMaquina>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Oculta queda fuera del orden de tabulación y lectores de pantalla (inert). */}
      <aside
        id={DESKTOP_NAV_ID}
        aria-label="Menú principal"
        data-collapsed={isCollapsed}
        data-ready={isReady || undefined}
        inert={isCollapsed}
        className="workspace-sidebar hidden flex-col bg-sidebar text-sidebar-foreground md:flex"
      >
        {/* Ancho fijo por dentro: mientras se anima, el contenido se recorta sin reacomodarse. */}
        <div className="workspace-sidebar-inner border-r border-sidebar-border">
        {/* Encabezado alineado al inicio de la barra; solo evaluador conserva divisor inferior. */}
        <div
          className={cn(
            "workspace-sidebar-brand mb-2 flex shrink-0 items-center",
            // Mismo alto que el header, sin línea propia.
            isEvaluador ? "mx-3 min-h-(--workspace-header-height) border-b border-sidebar-border py-2" : "h-(--workspace-header-height) px-3",
          )}
        >
          <WorkspaceBrand workspace={workspace} onWorkspaceChange={isEvaluador ? undefined : onWorkspaceChange} />
        </div>
        <SidebarNav pathname={pathname} workspace={workspace} conteos={conteos} />
        <SidebarUpdateCard />
        {showNovedades && (
          <div className="flex shrink-0 flex-col gap-0.5 px-3 pb-2">
            <Link
              href={ASSISTANT_SHOWCASE_PATH}
              aria-current={asistenteActive ? "page" : undefined}
              className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, asistenteActive ? SIDEBAR_ROW_ACTIVE : SIDEBAR_ROW_IDLE)}
            >
              <span className={cn("grid shrink-0 place-items-center rounded-md", SIDEBAR_ICON_BOX, asistenteActive ? "text-primary-text" : "text-muted-foreground")}>
                <IconoRana className={SIDEBAR_ICON} />
              </span>
              <span className="min-w-0 flex-1 truncate">Asistente</span>
              <Badge size="sm" className="ml-auto shrink-0">Nuevo</Badge>
            </Link>
            <ChangelogButton
              triggerClassName={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE)} iconBoxClassName={SIDEBAR_ICON_BOX} iconClassName={SIDEBAR_ICON} />
          </div>
        )}
        <Guirnalda className="shrink-0 px-3 pb-2" />
        <PlacaMaquina className="mx-3 mb-3">
          {isEvaluador ? (
            <SidebarEvaluadorFooter
              showStatus={showStatus}
              signingOut={signingOut}
              onLogout={() => { void logout() }}
            />
          ) : (
            <SidebarFooterActions
              settingsActive={settingsActive}
              signingOut={signingOut}
              onLogout={() => { void logout() }}
            />
          )}
        </PlacaMaquina>
        </div>
      </aside>
    </>
  )
}
