"use client"

import { esCampoEditable } from "@/components/ui/kbd"
import { useCallback, useEffect, useState } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { usePathname } from "next/navigation"
import { LogOut, Monitor, Moon, Settings, Sun, X, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { SidebarUpdateCard } from "@/components/sidebar-update-card"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { DESKTOP_NAV_ID, MAIN_CONTENT_ID, MOBILE_NAV_ID, SIDEBAR_COLLAPSED_ATTR, SIDEBAR_COLLAPSED_KEY, SIDEBAR_COMPACT_MEDIA, type WorkspaceId } from "@/lib/navigation"
import { WorkspaceBrand } from "@/components/workspace-switcher"
import { ChangelogButton } from "@/components/changelog"
import { SettingsDialog } from "@/components/settings-dialog"
import { SidebarNav } from "@/components/sidebar-nav"
import { KanbanAvisos } from "@/components/kanban-avisos"
import { useLogout } from "@/components/use-logout"
import { useTheme } from "@/components/theme-context"
import { useRole } from "@/lib/hooks/useRole"
import { THEME_MODE_LABELS, type ThemeMode } from "@/lib/theme/constants"
import { SIDEBAR_ICON, SIDEBAR_ICON_BOX, SIDEBAR_ROW, SIDEBAR_ROW_ACTIVE, SIDEBAR_ROW_BASE, SIDEBAR_ROW_IDLE } from "@/components/sidebar-density"
// Mismo límite que `md`; la visibilidad del panel sigue en CSS.
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"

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

/** Margen por si `transitionend` no llega (pestaña en segundo plano, transición cancelada). */
const FREEZE_FALLBACK_MS = 600

/**
 * Mientras la barra cambia de ancho, el contenido del header y del main toma de una vez su ancho
 * final y solo se recorta: los dos se reacomodan una vez (no en cada cuadro) y se deslizan juntos
 * con el borde de la barra.
 */
function freezeMainDuringToggle() {
  const sidebar = document.getElementById(DESKTOP_NAV_ID)
  const inner = sidebar?.firstElementChild
  const root = document.documentElement
  if (!sidebar || !(inner instanceof HTMLElement) || !sidebar.offsetParent) return
  if (root.classList.contains("reduce-motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

  const opening = sidebar.dataset.collapsed === "true"
  const delta = opening ? -inner.offsetWidth : inner.offsetWidth
  const panels = [document.getElementById(MAIN_CONTENT_ID), sidebar.parentElement?.querySelector<HTMLElement>(".workspace-header")]
    .filter((panel): panel is HTMLElement => panel instanceof HTMLElement && panel.offsetParent !== null)
  for (const panel of panels) {
    panel.style.setProperty("--frozen-width", `${panel.clientWidth + delta}px`)
    panel.dataset.frozen = "true"
  }

  const release = (event?: TransitionEvent) => {
    if (event && (event.target !== sidebar || event.propertyName !== "width")) return
    sidebar.removeEventListener("transitionend", release)
    window.clearTimeout(timer)
    for (const panel of panels) {
      delete panel.dataset.frozen
      panel.style.removeProperty("--frozen-width")
    }
  }
  sidebar.addEventListener("transitionend", release)
  const timer = window.setTimeout(release, FREEZE_FALLBACK_MS)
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
        "relative mx-3 mb-2 flex min-h-[var(--workspace-header-height)] shrink-0 items-center py-2",
        showDivider && "border-b border-sidebar-border",
      )}
    >
      <WorkspaceBrand workspace={workspace} mobile onWorkspaceChange={onWorkspaceChange} onChanged={onClose} />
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
  onOpenSettings,
  settingsOpen,
  signingOut,
  onLogout,
}: {
  onOpenSettings: () => void
  settingsOpen: boolean
  signingOut: boolean
  onLogout: () => void
}) {
  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={onOpenSettings}
        className={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, settingsOpen ? SIDEBAR_ROW_ACTIVE : SIDEBAR_ROW_IDLE)}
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
  const { isEvaluador } = useRole()
  const { signingOut, logout } = useLogout()
  const [settingsOpen, setSettingsOpen] = useState(false)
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
            <SidebarNav pathname={pathname} onNavigate={closeMobile} workspace={workspace} />
            <SidebarUpdateCard />
            {showNovedades && (
              <div className="flex shrink-0 items-center gap-1 px-3 pb-2">
                <ChangelogButton onOpen={closeMobile}
                  triggerClassName={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE)} iconBoxClassName={SIDEBAR_ICON_BOX} iconClassName={SIDEBAR_ICON} />
              </div>
            )}
            <div className="safe-bottom-content mx-3 shrink-0 border-t border-sidebar-border pt-2">
              {isEvaluador ? (
                <SidebarEvaluadorFooter
                  showStatus={showStatus}
                  signingOut={signingOut}
                  onLogout={() => { closeMobile(); void logout() }}
                />
              ) : (
                <SidebarFooterActions
                  settingsOpen={settingsOpen}
                  onOpenSettings={() => { closeMobile(); setSettingsOpen(true) }}
                  signingOut={signingOut}
                  onLogout={() => { closeMobile(); void logout() }}
                />
              )}
            </div>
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
            isEvaluador ? "mx-3 min-h-[var(--workspace-header-height)] border-b border-sidebar-border py-2" : "h-(--workspace-header-height) px-3",
          )}
        >
          <WorkspaceBrand workspace={workspace} onWorkspaceChange={isEvaluador ? undefined : onWorkspaceChange} />
        </div>
        <SidebarNav pathname={pathname} workspace={workspace} />
        <SidebarUpdateCard />
        {showNovedades && (
          <div className="flex shrink-0 items-center gap-1 px-3 pb-2">
            <ChangelogButton
              triggerClassName={cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, SIDEBAR_ROW_IDLE)} iconBoxClassName={SIDEBAR_ICON_BOX} iconClassName={SIDEBAR_ICON} />
          </div>
        )}
        <div className="mx-3 shrink-0 border-t border-sidebar-border py-2">
          {isEvaluador ? (
            <SidebarEvaluadorFooter
              showStatus={showStatus}
              signingOut={signingOut}
              onLogout={() => { void logout() }}
            />
          ) : (
            <SidebarFooterActions
              settingsOpen={settingsOpen}
              onOpenSettings={() => setSettingsOpen(true)}
              signingOut={signingOut}
              onLogout={() => { void logout() }}
            />
          )}
        </div>
        </div>
      </aside>

      {!isEvaluador && <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />}
    </>
  )
}
