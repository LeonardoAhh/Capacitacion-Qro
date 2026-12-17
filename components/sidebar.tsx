"use client"

import { useCallback, useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import Link from "next/link"
import { LogOut, Monitor, Moon, Settings, Sun, UserCheck, X, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { LinkPendingIcon } from "@/components/ui/link-pending-icon"
import { SidebarUpdateCard } from "@/components/sidebar-update-card"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { DESKTOP_NAV_ID, MOBILE_NAV_ID, isActiveRoute, type WorkspaceId } from "@/lib/navigation"
import { RECRUITMENT_PROFILE_PATH } from "@/lib/workspace-paths"
import { confirmUnsavedChanges, hasUnsavedChanges } from "@/lib/unsaved-changes"
import { WorkspaceBrand } from "@/components/workspace-switcher"
import { Guirnalda } from "@/components/navidad"
import { ChangelogButton } from "@/components/changelog"
import { SidebarNav } from "@/components/sidebar-nav"
import { KanbanAvisos } from "@/components/kanban-avisos"
import { useLogout } from "@/components/use-logout"
import { useTheme } from "@/components/theme-context"
import { useRole } from "@/lib/hooks/useRole"
import { useUser } from "@/lib/hooks/useUser"
import { consultarAccesoPerfil } from "@/lib/reclutamiento/perfil-datos"
import { abrirAjustes, useAjustesAbierto } from "@/lib/ajustes"
import { useConteosBarra } from "@/lib/hooks/useConteosBarra"
import { THEME_MODE_LABELS, type ThemeMode } from "@/lib/theme/constants"
import { SIDEBAR_ICON } from "@/components/sidebar-density"
import { SidebarRowContent, sidebarRowClass } from "@/components/sidebar-row"
// Mismo límite que `md`; la visibilidad del panel sigue en CSS.
import { DESKTOP_QUERY } from "@/lib/hooks/useMediaQuery"
import type { ReactNode } from "react"

/**
 * Menú lateral de celular (drawer): abrirlo y cerrarlo. En escritorio no hay barra que plegar: la
 * barra superior reemplaza a la lateral, y el evaluador la tiene siempre abierta.
 */
export function useSidebar() {
  const [showMobileSidebar, setShowMobileSidebar] = useState(false)
  const openMobileSidebar = useCallback(() => setShowMobileSidebar(true), [])

  // Al pasar a escritorio el drawer se cierra solo.
  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY)
    const closeOnDesktop = () => {
      if (desktop.matches) setShowMobileSidebar(false)
    }
    desktop.addEventListener("change", closeOnDesktop)
    closeOnDesktop()
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])

  return { showMobileSidebar, setShowMobileSidebar, openMobileSidebar }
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
          size="icon-sm"
          onClick={onClose}
          aria-label="Cerrar menú"
          className="absolute right-0 hover:text-foreground"
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

const THEME_ORDER: readonly ThemeMode[] = ["system", "light", "dark"]
const THEME_ICON: Record<ThemeMode, LucideIcon> = { system: Monitor, light: Sun, dark: Moon }

/** Tema en la barra (solo el evaluador, que no tiene Ajustes): cada toque pasa al siguiente modo. */
function TemaRow() {
  const { themeMode, setThemeMode } = useTheme()
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(themeMode) + 1) % THEME_ORDER.length]
  const ThemeIcon = THEME_ICON[themeMode]
  return (
    <button
      type="button"
      onClick={() => setThemeMode(nextTheme)}
      aria-label={`Tema: ${THEME_MODE_LABELS[themeMode]}. Cambiar a ${THEME_MODE_LABELS[nextTheme]}`}
      className={sidebarRowClass()}
    >
      <SidebarRowContent
        icon={<ThemeIcon className={SIDEBAR_ICON} />}
        label="Tema"
        aside={<span className="shrink-0 text-body-sm text-muted-foreground">{THEME_MODE_LABELS[themeMode]}</span>}
      />
    </button>
  )
}

/** Pie de la barra dentro de la placa: Ajustes (o Avisos y Tema para el evaluador) y Cerrar sesión. */
function SidebarFooter({
  isEvaluador,
  showStatus,
  settingsActive,
  signingOut,
  onNavigate,
  onLogout,
}: {
  isEvaluador: boolean
  showStatus: boolean
  settingsActive: boolean
  signingOut: boolean
  onNavigate?: () => void
  onLogout: () => void
}) {
  return (
    <div className="space-y-0.5">
      {isEvaluador ? (
        <>
          {showStatus && <KanbanAvisos variant="row" />}
          <TemaRow />
        </>
      ) : (
        <button
          type="button"
          onClick={() => { onNavigate?.(); abrirAjustes() }}
          aria-haspopup="dialog"
          className={sidebarRowClass(settingsActive)}
        >
          <SidebarRowContent icon={<Settings className={SIDEBAR_ICON} />} label="Ajustes" />
        </button>
      )}
      <button
        type="button"
        disabled={signingOut}
        onClick={onLogout}
        className={sidebarRowClass(false, "disabled:pointer-events-none disabled:opacity-50")}
      >
        <SidebarRowContent
          icon={signingOut ? <Spinner className={SIDEBAR_ICON} /> : <LogOut className={SIDEBAR_ICON} />}
          label="Cerrar sesión"
        />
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

function PerfilRow({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const router = useRouter()
  const active = isActiveRoute(pathname, RECRUITMENT_PROFILE_PATH)
  return (
    <Link
      href={RECRUITMENT_PROFILE_PATH}
      onNavigate={(event) => {
        if (!hasUnsavedChanges()) return onNavigate?.()
        event.preventDefault()
        void confirmUnsavedChanges().then((confirmed) => {
          if (!confirmed) return
          onNavigate?.()
          router.push(RECRUITMENT_PROFILE_PATH)
        })
      }}
      aria-current={active ? "page" : undefined}
      className={sidebarRowClass(active)}
    >
      <SidebarRowContent icon={<LinkPendingIcon icon={UserCheck} className={SIDEBAR_ICON} />} label="Perfil" />
    </Link>
  )
}

/**
 * Quién ve "Perfil" (onboarding ILUO 30-60-90 de Reclutamiento): quien puede abrir la ruta y, salvo
 * Desarrollador, tiene acceso registrado. Lo usan la barra lateral y el menú Cuenta de la barra superior.
 */
export function useMostrarPerfil() {
  const { user } = useUser()
  const { role, canAccess } = useRole()
  const puedeVerRutaPerfil = canAccess(RECRUITMENT_PROFILE_PATH)
  const [accesoPerfil, setAccesoPerfil] = useState<{ userId: string; tiene: boolean } | null>(null)

  useEffect(() => {
    if (!puedeVerRutaPerfil || role === "dev" || !user?.id) return
    let activo = true
    const uid = user.id
    void consultarAccesoPerfil(uid).then(tiene => { if (activo) setAccesoPerfil({ userId: uid, tiene }) })
    return () => { activo = false }
  }, [puedeVerRutaPerfil, role, user?.id])

  return puedeVerRutaPerfil && (role === "dev" || Boolean(accesoPerfil && accesoPerfil.userId === user?.id && accesoPerfil.tiene))
}

/** Todo lo que va bajo la marca, igual en el menú de celular y en la barra de escritorio. */
function SidebarCuerpo({
  pathname,
  workspace,
  conteos,
  showPerfil,
  showNovedades,
  placaClassName,
  onNavigate,
  ...footer
}: {
  pathname: string
  workspace: WorkspaceId
  conteos: ReturnType<typeof useConteosBarra>
  showPerfil: boolean
  showNovedades: boolean
  placaClassName?: string
} & Parameters<typeof SidebarFooter>[0]) {
  return (
    <>
      <SidebarNav key={workspace} pathname={pathname} onNavigate={onNavigate} workspace={workspace} conteos={conteos} />
      <SidebarUpdateCard />
      {(showPerfil || showNovedades) && (
        <div className="flex shrink-0 flex-col gap-0.5 px-3 pb-2">
          {showPerfil && <PerfilRow pathname={pathname} onNavigate={onNavigate} />}
          {showNovedades && <ChangelogButton onOpen={onNavigate} />}
        </div>
      )}
      <Guirnalda className="shrink-0 px-3 pb-2" />
      <PlacaMaquina className={cn("mx-3 mb-3", placaClassName)}>
        <SidebarFooter {...footer} onNavigate={onNavigate} />
      </PlacaMaquina>
    </>
  )
}

/** Fecha, hora y avisos sobre la cuenta (vista sin encabezado). */
interface SidebarProps {
  showMobileSidebar: boolean
  setShowMobileSidebar: (v: boolean) => void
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
  const closeMobile = useCallback(() => setShowMobileSidebar(false), [setShowMobileSidebar])
  const showPerfil = useMostrarPerfil()
  // Lo que comparten el menú de celular y la barra de escritorio.
  const cuerpo = { pathname: pathname ?? "", workspace, conteos, showPerfil, showNovedades, isEvaluador, showStatus, settingsActive, signingOut }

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
            <SidebarCuerpo
              {...cuerpo}
              placaClassName="safe-bottom-content"
              onNavigate={closeMobile}
              onLogout={() => { closeMobile(); void logout() }}
            />
          </div>
        </DrawerContent>
      </Drawer>

      {/* Barra de escritorio: solo la vista del evaluador (sin header); los demás usan la barra superior. */}
      {isEvaluador && (
        <aside id={DESKTOP_NAV_ID} aria-label="Menú principal"
          className="workspace-sidebar hidden flex-col bg-sidebar text-sidebar-foreground md:flex">
          <div className="workspace-sidebar-inner border-r border-sidebar-border">
            <div className="workspace-sidebar-brand mx-3 mb-2 flex min-h-(--workspace-header-height) shrink-0 items-center border-b border-sidebar-border py-2">
              <WorkspaceBrand workspace={workspace} />
            </div>
            <SidebarCuerpo {...cuerpo} onLogout={() => { void logout() }} />
          </div>
        </aside>
      )}
    </>
  )
}
