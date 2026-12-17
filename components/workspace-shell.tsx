"use client"

import { createContext, useEffect, useRef, useState, type ReactNode, useCallback, useMemo } from "react"
import { usePathname, useRouter } from "next/navigation"
import Sidebar, { useSidebar } from "@/components/sidebar"
import { InstallPrompt } from "@/components/install-prompt"
import { Changelog } from "@/components/changelog"
import { SettingsDialog } from "@/components/content/settings/settings-dialog"
import { AccountSetupDialog } from "@/components/account-setup-dialog"
import { useMarcarPaginaLista } from "@/lib/asistente/disponible"
import { registrarLugarPanel } from "@/lib/panel-derecho"
import Header, { RutaPagina, type HeaderCrumb } from "@/components/header"
import { BarraSuperior } from "@/components/barra-superior"
import { useRole, useUser } from "@/lib/hooks"
import { homeFor } from "@/lib/constants/roles"
import { WorkspaceContainer } from "@/components/ui/workspace-container"
import { Nieve } from "@/components/navidad"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { AppTransition } from "@/components/app-transition"
import { useActiveWorkspace } from "@/lib/hooks/useActiveWorkspace"
import { useBarraSuperior } from "@/lib/hooks/useBarraSuperior"
import { getRouteLabel, LOGIN_PATH, MAIN_CONTENT_ID, type WorkspaceId } from "@/lib/navigation"
import { useSignOut } from "@/components/signout-overlay"
import { HeaderSearchSlot } from "@/components/ui/header-search"
import { HeaderTrailContext, type HeaderTrailSetter, type TrailLevel } from "@/components/ui/header-trail"
import { QuickActions } from "@/components/quick-actions"
import { notify } from "@/lib/notify"
import { confirmUnsavedChanges } from "@/lib/unsaved-changes"
import { cn } from "@/lib/utils"

/** Lo que cada página pide al marco (lo declara con <Dashboard>). */
export interface ConfigPagina {
  headerTitle?: string
  /** Niveles anteriores de la ruta del header (p. ej. Plantilla › Puestos). */
  headerParents?: readonly HeaderCrumb[]
  /** Desde lg, el contenido ocupa exactamente el alto del panel (vistas de una sola pantalla, p. ej. calendarios). */
  fillHeight: boolean
}

const SIN_CONFIG: ConfigPagina = { fillHeight: false }

/** Para que <Dashboard> de cada página configure el marco (título, ruta del header y alto). */
export const ConfigPaginaContext = createContext<((config: ConfigPagina) => void) | null>(null)

/**
 * Marco del espacio de trabajo: barra lateral, header y main. Vive en el layout de (workspace), así
 * que Next lo conserva al cambiar de página: la barra no se vuelve a montar (estado, scroll, datos).
 * Cada página manda su configuración con <Dashboard> y su contenido entra como children.
 */
export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ConfigPagina>(SIN_CONFIG)
  // Solo cambia si la página pide otra cosa: el mismo pedido no vuelve a pintar el marco.
  const configurar = useCallback((siguiente: ConfigPagina) => {
    setConfig(actual => JSON.stringify(actual) === JSON.stringify(siguiente) ? actual : siguiente)
  }, [])
  const { headerTitle, headerParents, fillHeight } = config
  const pathname = usePathname()
  const router = useRouter()
  // En escritorio el scroll ocurre en <main>; en móvil, en la ventana (las líneas lo siguen por defecto).
  const mainRef = useRef<HTMLElement>(null)
  // Lugar del header para la búsqueda de la página (HeaderSearch).
  const [searchSlot, setSearchSlot] = useState<HTMLDivElement | null>(null)
  // Niveles que la página suma a la ruta del header (apartado activo, detalle abierto).
  const [trail, setTrail] = useState<Record<number, TrailLevel>>({})
  const setTrailLevel = useCallback<HeaderTrailSetter>((nivel, valor) => {
    setTrail(actual => {
      if (!valor && !(nivel in actual)) return actual
      const siguiente = { ...actual }
      if (valor) siguiente[nivel] = valor
      else delete siguiente[nivel]
      return siguiente
    })
  }, [])
  const trailOrdenado = useMemo(() => Object.entries(trail).sort(([a], [b]) => Number(a) - Number(b)).map(([, nivel]) => nivel), [trail])
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const { user, loading: userLoading } = useUser()
  const { signingOut } = useSignOut()
  const { role, workspaces, canAccess, isEvaluador, loading: roleLoading } = useRole()
  const [storedWorkspace, setWorkspace] = useActiveWorkspace()
  // Un espacio guardado que el rol ya no tiene cae en su primero permitido (o Capacitación si no elige espacio).
  const workspace = storedWorkspace && !workspaces.includes(storedWorkspace)
    ? workspaces[0] ?? "training"
    : storedWorkspace
  // Prueba de Desarrollador: barra superior en escritorio en lugar de barra lateral y header, en todos sus espacios.
  const barraSuperior = useBarraSuperior()
  const esSubpagina = Boolean(headerParents?.length) || trailOrdenado.some(nivel => nivel.volver)
  const {
    showMobileSidebar,
    setShowMobileSidebar,
    openMobileSidebar,
    isSidebarCollapsed,
    toggleSidebar,
    isSidebarReady,
  } = useSidebar({ allowToggle: !isEvaluador && !barraSuperior, forzarOculta: barraSuperior })
  const allowed = canAccess(pathname ?? "")

  const handleWorkspaceChange = async (nextWorkspace: WorkspaceId) => {
    if (nextWorkspace === workspace || !workspaces.includes(nextWorkspace)) return
    try {
      if (!(await confirmUnsavedChanges())) return
    } catch (error) {
      console.error("Could not confirm unsaved changes before switching workspace:", error)
      notify.error("No se pudieron revisar los cambios")
      return
    }
    const targetPath = homeFor(role, nextWorkspace, { mobile: !desktop })
    // Sin capa de carga: el marco se queda, la barra lateral funde sus rutas nuevas (step-enter) y
    // la página cambia con el mismo fundido que cualquier navegación.
    setWorkspace(nextWorkspace)
    if (pathname !== targetPath) router.push(targetPath)
  }

  // El tono del espacio (--workspace-tone) va en <html> para que también lo lean el menú móvil y
  // los menús desplegables, que se pintan fuera del shell.
  useEffect(() => {
    if (!workspace || isEvaluador) return
    document.documentElement.dataset.workspace = workspace
    return () => { delete document.documentElement.dataset.workspace }
  }, [workspace, isEvaluador])

  // Cada rol solo abre sus rutas (lib/constants/roles); durante el cierre de sesión no redirige al inicio del rol por defecto.
  useEffect(() => {
    if (roleLoading || userLoading || signingOut) return
    if (!user) {
      router.replace(LOGIN_PATH)
      return
    }
    if (!allowed) {
      router.replace(homeFor(role, workspace ?? undefined, { mobile: !desktop }))
    }
  }, [allowed, desktop, role, roleLoading, router, signingOut, user, userLoading, workspace])

  // Header y barra lateral se muestran ya con el rol resuelto: no necesitan revisar la carga.
  // El espacio de trabajo solo falta al hidratar; al navegar entre páginas ya está.
  const cargando = roleLoading || userLoading || !user || !workspace || !allowed
  // El asistente aparece solo con la página ya cargada (nunca en pantallas de carga ni al cerrar sesión).
  useMarcarPaginaLista(!cargando && !signingOut)
  if (cargando) return <AppTransition message="Cargando espacio de trabajo…" />

  return (
    // La barra de estado la reserva el header en móvil y el contenedor en escritorio (globals.css).
    // .workspace-panel agrupa barra lateral, .workspace-frame (bandeja de header + main) y el panel derecho.
    <div className="workspace-shell bg-background" data-layout="app" data-desktop-header={isEvaluador ? "none" : undefined}>
      {/* Skip link accesible */}
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only transition-colors focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-(--z-capa)
                   focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-3
                   focus:text-body-md focus:font-medium"
      >
        Saltar al contenido
      </a>

      {/* Solo dentro del workspace: en el login no se invita a instalar ni se anuncian novedades. */}
      <InstallPrompt waitForChangelog />
      <Changelog />
      <SettingsDialog />
      <AccountSetupDialog />

      <div className="workspace-panel">
        <Sidebar
          showMobileSidebar={showMobileSidebar}
          setShowMobileSidebar={setShowMobileSidebar}
          // El evaluador no tiene header en escritorio (sin control para mostrarla): su barra siempre se ve.
          isCollapsed={isSidebarCollapsed && !isEvaluador}
          isReady={isSidebarReady}
          workspace={workspace}
          onWorkspaceChange={handleWorkspaceChange}
          showStatus={isEvaluador}
          showNovedades
        />

        <div className="workspace-frame ui-bandeja">
          {barraSuperior && (
            <BarraSuperior
              workspace={workspace}
              onWorkspaceChange={handleWorkspaceChange}
              searchSlotRef={desktop ? setSearchSlot : undefined}
              quickActions={<QuickActions workspace={workspace} />}
            />
          )}
          <Header
            className={barraSuperior ? "md:hidden" : undefined}
            sinAvisos={barraSuperior}
            title={headerTitle}
            parents={headerParents}
            trail={trailOrdenado}
            showMobileSidebar={showMobileSidebar}
            onOpenSidebar={openMobileSidebar}
            sidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={toggleSidebar}
            mobileOnly={isEvaluador}
            searchSlotRef={barraSuperior && desktop ? undefined : setSearchSlot}
            // Acciones es solo de escritorio: con barra superior las pone ella (una sola, para que N abra un menú).
            quickActions={barraSuperior ? undefined : <QuickActions workspace={workspace} />}
          />
          <div className="workspace-stage relative isolate">
            {/* Detrás de todo lo de main: en móvil fija a la pantalla, que es la que hace scroll. */}
            <Nieve className="fixed inset-0 -z-10 md:absolute" />
            <main
              ref={mainRef}
              id={MAIN_CONTENT_ID}
              tabIndex={-1}
              className="workspace-main min-w-0 flex-1 safe-left safe-right"
            >
              {/* Un solo margen inferior: el del contenido, o el área segura del teléfono si es mayor. */}
              <WorkspaceContainer
                fullWidth
                className={cn(
                  "pt-(--workspace-content-padding-y) pb-[max(var(--workspace-content-padding-y),env(safe-area-inset-bottom,0px))]",
                  fillHeight && "lg:flex lg:h-full lg:flex-col",
                )}
              >
                {/* Con barra superior, la ruta solo se ve en subpáginas (hay un nivel al cual volver); en las demás el h1
                    queda para el lector de pantalla. En celular, ambas cosas las pone el header. */}
                {barraSuperior && (esSubpagina
                  ? <RutaPagina title={headerTitle} parents={headerParents} trail={trailOrdenado} className="mb-(--workspace-content-padding-y) hidden md:flex" />
                  : <h1 className="sr-only hidden md:block">{headerTitle ?? getRouteLabel(pathname)}</h1>)}
                <ConfigPaginaContext.Provider value={configurar}>
                  <HeaderTrailContext.Provider value={setTrailLevel}>
                    <HeaderSearchSlot.Provider value={searchSlot}>{children}</HeaderSearchSlot.Provider>
                  </HeaderTrailContext.Provider>
                </ConfigPaginaContext.Provider>
              </WorkspaceContainer>
            </main>
          </div>
        </div>
        {/* Lugar del panel derecho en escritorio (asistente y avisos, SidePanel): angosta main. */}
        <div ref={registrarLugarPanel} className="contents" />
      </div>
    </div>
  )
}
