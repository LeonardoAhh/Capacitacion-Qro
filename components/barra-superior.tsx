"use client"

import { Fragment, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ChevronDown, CircleUserRound, LogOut, Megaphone, Settings, UserCheck } from "lucide-react"
import { UserAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { BUSQUEDA_COMPACTA_ATTR } from "@/components/ui/header-search"
import { LinkPendingIcon } from "@/components/ui/link-pending-icon"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { WorkspaceContainer } from "@/components/ui/workspace-container"
import { WorkspaceBrand } from "@/components/workspace-switcher"
import { useNavVisible } from "@/components/sidebar-nav"
import { BotonAsistente } from "@/components/header"
import { useMostrarPerfil } from "@/components/sidebar"
import { PuntoNuevo } from "@/components/changelog"
import { useLogout } from "@/components/use-logout"
import { abrirAjustes } from "@/lib/ajustes"
import { RECRUITMENT_PROFILE_PATH } from "@/lib/workspace-paths"
import { abrirChangelog } from "@/lib/changelog"
import { ROLE_POLICIES } from "@/lib/constants/roles"
import { useChangelog } from "@/lib/hooks/useChangelog"
import { useProfile } from "@/lib/hooks/useProfile"
import { useRole } from "@/lib/hooks/useRole"
import { useUser } from "@/lib/hooks/useUser"
import type { NavLeaf, WorkspaceId } from "@/lib/navigation"
import { confirmUnsavedChanges, hasUnsavedChanges } from "@/lib/unsaved-changes"
import { cn } from "@/lib/utils"

// Elegido = tecla levantada (.ui-seleccion), como la ruta actual en la barra lateral.
const ELEGIDO = "ui-seleccion font-medium text-primary-text hover:text-primary-text"

/** Con una captura sin guardar, confirma antes de salir de la página. */
function useAlNavegar() {
  const router = useRouter()
  return (event: { preventDefault: () => void }, href: string) => {
    if (!hasUnsavedChanges()) return
    event.preventDefault()
    void confirmUnsavedChanges().then(confirmed => { if (confirmed) router.push(href) })
  }
}

/** Perfil, Ajustes, Novedades y Cerrar sesión: lo que en la barra lateral va al pie. */
function MenuCuenta() {
  const { role } = useRole()
  const { user } = useUser()
  const { profile } = useProfile(user?.id)
  const { nuevo } = useChangelog()
  const { signingOut, logout } = useLogout()
  const mostrarPerfil = useMostrarPerfil()
  const alNavegar = useAlNavegar()
  const etiqueta = nuevo ? "Cuenta, hay una novedad sin leer" : "Cuenta"
  const iniciales = `${profile?.firstName?.[0] ?? ""}${profile?.lastName?.[0] ?? ""}`.toUpperCase() || "?"

  return (
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={etiqueta} className="size-7 shrink-0">
              {/* La foto o Avvvatar del perfil (Ajustes > Perfil); sin avatar, el ícono de persona. */}
              <UserAvatar
                src={profile?.avatar}
                initials={iniciales}
                size={24}
                fallback={<CircleUserRound aria-hidden="true" />}
                fallbackClassName="bg-transparent"
              />
              {nuevo && <PuntoNuevo />}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">Cuenta</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{ROLE_POLICIES[role].label}</DropdownMenuLabel>
        {/* Perfil: onboarding ILUO 30-60-90 de Reclutamiento, con la misma regla de la barra lateral. */}
        {mostrarPerfil && (
          <DropdownMenuItem asChild conIcono>
            <Link href={RECRUITMENT_PROFILE_PATH} onNavigate={event => alNavegar(event, RECRUITMENT_PROFILE_PATH)}>
              <UserCheck aria-hidden="true" />Perfil
            </Link>
          </DropdownMenuItem>
        )}
        {/* Los mismos íconos que la barra lateral (Perfil, Ajustes, Novedades, Cerrar sesión). */}
        <DropdownMenuItem conIcono onSelect={() => abrirAjustes()}><Settings aria-hidden="true" />Ajustes</DropdownMenuItem>
        <DropdownMenuItem conIcono onSelect={abrirChangelog}>
          <Megaphone aria-hidden="true" />Novedades
          {nuevo && <span className="sr-only">, hay una sin leer</span>}
          {/* El mismo punto del botón Cuenta: dice cuál opción lo encendió. */}
          {nuevo && <PuntoNuevo className="static ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem conIcono disabled={signingOut} onSelect={() => { void logout() }}>
          {signingOut ? <Spinner /> : <LogOut aria-hidden="true" />}Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface BarraSuperiorProps {
  workspace: WorkspaceId
  onWorkspaceChange: (workspace: WorkspaceId) => void
  /** Lugar donde la página pone su búsqueda (HeaderSearch). */
  searchSlotRef?: (element: HTMLDivElement | null) => void
  quickActions?: ReactNode
}

/**
 * Barra superior de escritorio (todos menos el evaluador, useBarraSuperior): en una sola fila de 48px van la marca con
 * el cambio de espacio, el menú del espacio y las herramientas. Va dentro de la bandeja de trabajo, arriba de
 * main. Reemplaza a la barra lateral y al header desde md; en celular siguen el header y el menú lateral.
 */
export function BarraSuperior({ workspace, onWorkspaceChange, searchSlotRef, quickActions }: BarraSuperiorProps) {
  const pathname = usePathname() ?? ""
  const { flat, groups, activeHref } = useNavVisible(workspace, pathname)
  // Primero los enlaces directos (rutas sueltas y grupos de una sola ruta, que no abren menú), luego los menús.
  const directos = [...flat, ...groups.filter(group => group.items.length === 1).map(group => group.items[0])]
  const menus = groups.filter(group => group.items.length > 1)
  const alNavegar = useAlNavegar()
  // Enlace directo: escala compacta de barra (13px, ícono 14px, 28px visual con área táctil de 44px).
  const enlace = (leaf: NavLeaf) => {
    const activo = leaf.href === activeHref
    const boton = (
      <Button asChild variant="ghost" size={activo ? "xs" : "icon-sm"} className={cn(
        "shrink-0 [&_svg]:size-3.5",
        activo ? cn("gap-1.5 px-2.5", ELEGIDO) : "size-7 text-muted-foreground",
      )}>
        <Link href={leaf.href} aria-current={activo ? "page" : undefined} onNavigate={event => alNavegar(event, leaf.href)}>
          <LinkPendingIcon icon={leaf.icon} className="size-3.5" />
          <span className={activo ? undefined : "sr-only"}>{leaf.label}</span>
        </Link>
      </Button>
    )
    if (activo) return <Fragment key={leaf.href}>{boton}</Fragment>
    return (
      <Tooltip key={leaf.href}>
        <TooltipTrigger asChild>{boton}</TooltipTrigger>
        <TooltipContent side="bottom">{leaf.label}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    // Altura y fondo: .workspace-header en globals.css. La línea inferior la separa de main dentro de la bandeja.
    <header className="workspace-header hidden shrink-0 border-b border-border md:block" style={{ viewTransitionName: "workspace-header" }}>
      <WorkspaceContainer fullWidth className="flex h-full items-center gap-1">
        {/* La marca mide lo que su texto, hasta el ancho que tendría en la barra lateral. */}
        <div className="flex max-w-(--workspace-sidebar-width) shrink-0">
          <WorkspaceBrand workspace={workspace} onWorkspaceChange={onWorkspaceChange} compacta />
        </div>
        <span aria-hidden="true" className="mx-1 h-3.5 w-px shrink-0 bg-border" />

        {/* shortcut: si las rutas no caben se desplazan de lado; agrupar las sobrantes en "Más" si molesta en monitores chicos.
            overflow-y-hidden: el área de toque de 44px de los botones sobresale de la barra y sacaba un scroll vertical. */}
        <nav aria-label="Menú principal" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden">
          {directos.map(enlace)}
          {menus.map(group => {
            // Con la página actual dentro, el menú muestra su nombre (Cumplimiento) en vez del grupo (Desempeño).
            const actual = group.items.find(leaf => leaf.href === activeHref)
            return (
              <DropdownMenu key={group.label} modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="xs" className={cn(
                    "shrink-0 gap-1.5 px-2.5 [&_svg]:size-3.5",
                    actual ? ELEGIDO : "font-normal text-muted-foreground",
                  )}>
                    {actual?.label ?? group.label}
                    {actual && <span className="sr-only">, en {group.label}, página actual</span>}
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {group.items.map(leaf => {
                    const activo = leaf.href === activeHref
                    return (
                      <DropdownMenuItem key={leaf.href} asChild conIcono className={activo ? "ui-seleccion text-primary-text" : undefined}>
                        <Link href={leaf.href} aria-current={activo ? "page" : undefined} onNavigate={event => alNavegar(event, leaf.href)}>
                          {/* El ícono de la ruta en la barra lateral; si la página tarda, pasa a spinner. */}
                          <LinkPendingIcon icon={leaf.icon} className={cn("size-4", activo ? "text-primary-text" : "text-muted-foreground")} />
                          {leaf.label}
                        </Link>
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            )
          })}
        </nav>

        {/* Herramientas de la página (búsqueda) | de todo el sistema, como en el header. */}
        <div ref={searchSlotRef} {...{ [BUSQUEDA_COMPACTA_ATTR]: "" }} className="peer flex min-w-0 shrink items-center" />
        <span aria-hidden="true" className="mx-1 h-3.5 w-px shrink-0 bg-border peer-empty:hidden" />
        {quickActions}
        <BotonAsistente soloIcono />
        <MenuCuenta />
      </WorkspaceContainer>
    </header>
  )
}
