"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowRightLeft, ChevronsUpDown, FlaskConical, GraduationCap, HardHat, UserSearch } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AppMark } from "@/components/app-transition"
import { cn } from "@/lib/utils"
import { APP_NAME } from "@/lib/constants/company"
import { WORKSPACE_OPTIONS, type WorkspaceId } from "@/lib/navigation"
import { useRole } from "@/lib/hooks/useRole"
import { ROLE_POLICIES } from "@/lib/constants/roles"

const WORKSPACE_ICON = { training: GraduationCap, safety: HardHat, recruitment: UserSearch, lab: FlaskConical } satisfies Record<WorkspaceId, unknown>

function workspaceLabel(workspace: WorkspaceId) {
  if (workspace === "training") return APP_NAME
  return WORKSPACE_OPTIONS.find(option => option.id === workspace)?.label ?? APP_NAME
}

interface WorkspaceBrandProps {
  workspace: WorkspaceId
  mobile?: boolean
  onWorkspaceChange?: (workspace: WorkspaceId) => void
  /** Tras cambiar de espacio (p. ej. cerrar el drawer móvil). */
  onChanged?: () => void
  /** Barra superior: tecla levantada con el nombre y chevron arriba/abajo, sin logo ni rol. */
  compacta?: boolean
}

/**
 * Encabezado de la barra lateral: logo, nombre del espacio actual y rol de quien usa la app
 * (el evaluador ve empresa y app).
 * Si el rol tiene más de un espacio, abre el selector debajo.
 */
export function WorkspaceBrand({ workspace, mobile = false, onWorkspaceChange, onChanged, compacta = false }: WorkspaceBrandProps) {
  const { workspaces, isEvaluador, role, loading } = useRole()
  const title = isEvaluador ? "ViñoPlastic" : workspaceLabel(workspace)
  // Mientras carga, el rol es el de respaldo: no se muestra para no enseñar uno equivocado.
  const subtitle = isEvaluador ? APP_NAME : loading ? null : ROLE_POLICIES[role].label
  const canSwitch = Boolean(onWorkspaceChange) && workspaces.length > 1
  const [isOpen, setIsOpen] = useState(false)
  const openedByHoverRef = useRef(false)
  const closingByHoverRef = useRef(false)
  const hoverOpenTimeoutRef = useRef<number | null>(null)
  const hoverCloseTimeoutRef = useRef<number | null>(null)

  const clearHoverTimers = () => {
    if (hoverOpenTimeoutRef.current !== null) {
      window.clearTimeout(hoverOpenTimeoutRef.current)
      hoverOpenTimeoutRef.current = null
    }
    if (hoverCloseTimeoutRef.current !== null) {
      window.clearTimeout(hoverCloseTimeoutRef.current)
      hoverCloseTimeoutRef.current = null
    }
  }

  const scheduleHoverOpen = () => {
    clearHoverTimers()
    hoverOpenTimeoutRef.current = window.setTimeout(() => {
      hoverOpenTimeoutRef.current = null
      openedByHoverRef.current = true
      setIsOpen(true)
    }, 80)
  }

  const scheduleHoverClose = () => {
    clearHoverTimers()
    hoverCloseTimeoutRef.current = window.setTimeout(() => {
      hoverCloseTimeoutRef.current = null
      openedByHoverRef.current = false
      closingByHoverRef.current = true
      setIsOpen(false)
    }, 180)
  }

  useEffect(() => () => clearHoverTimers(), [])

  const SwitchIcon = compacta ? ChevronsUpDown : ArrowRightLeft
  const identity = (
    <>
      {!compacta && <AppMark className="size-6 shrink-0" />}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className={cn("truncate", !compacta && "text-label-sm text-foreground")}>{title}</span>
        {subtitle && !compacta && <span className="truncate text-body-sm text-muted-foreground">{subtitle}</span>}
      </span>
    </>
  )

  if (!canSwitch || !onWorkspaceChange) {
    return (
      <div className={cn("flex min-h-(--control-height-sm) min-w-0 flex-1 items-center gap-2.5 px-2 py-1", mobile && "mr-11")}>
        {identity}
      </div>
    )
  }

  return (
    <DropdownMenu
      modal={false}
      open={isOpen}
      onOpenChange={(open) => {
        clearHoverTimers()
        if (!open) openedByHoverRef.current = false
        setIsOpen(open)
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Espacio de trabajo: ${title}. Cambiar espacio`}
          onPointerEnter={(event) => {
            if (event.pointerType !== "mouse") return
            if (isOpen) clearHoverTimers()
            else scheduleHoverOpen()
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") scheduleHoverClose()
          }}
          onPointerDown={(event) => {
            // Si ya se abrió al pasar el mouse, hacer clic no lo cierra de golpe; lo deja fijado.
            if (event.pointerType === "mouse" && isOpen && openedByHoverRef.current) {
              event.preventDefault()
              openedByHoverRef.current = false
            }
          }}
          // Compacta: la misma tecla levantada (.ui-seleccion) y medida (Button sm) que la sección activa de la barra.
          className={compacta ? "group ui-seleccion flex h-(--control-height-sm) min-w-0 items-center gap-2 rounded-md px-3 text-body-md font-medium text-primary-text focus-inset" : cn(
            "group flex min-h-(--control-height-sm) min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover data-[state=open]:bg-row-hover focus-inset",
            mobile && "mr-11",
          )}
        >
          {identity}
          <SwitchIcon
            // Compacta: el chevron toma el color de la tecla, como el de "Desempeño".
            className={cn("size-4 shrink-0", !compacta && "text-muted-foreground transition-colors duration-(--motion-fast-duration) group-hover:text-foreground group-data-[state=open]:text-foreground")}
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={6}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") clearHoverTimers()
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") scheduleHoverClose()
        }}
        onCloseAutoFocus={(event) => {
          if (!closingByHoverRef.current) return
          closingByHoverRef.current = false
          event.preventDefault()
        }}
        className="w-(--radix-dropdown-menu-trigger-width) space-y-0.5 p-1.5"
      >
        <DropdownMenuLabel className="pt-1">Workspace</DropdownMenuLabel>
        {WORKSPACE_OPTIONS.map((option) => {
          const active = option.id === workspace
          const Icon = WORKSPACE_ICON[option.id]
          return (
            <DropdownMenuItem
              key={option.id}
              disabled={!workspaces.includes(option.id)}
              aria-current={active || undefined}
              onSelect={() => {
                if (active) return
                onWorkspaceChange(option.id)
                onChanged?.()
              }}
              className={cn(
                "min-h-(--control-height) gap-2 rounded-md px-2.5 text-body-sm md:min-h-(--control-height-sm)",
                active
                  ? "ui-seleccion font-medium text-primary-text"
                  : "font-normal text-muted-foreground hover:text-foreground focus:text-foreground",
              )}
            >
              <span data-workspace={option.id} className="grid shrink-0 place-items-center text-workspace" aria-hidden="true">
                <Icon />
              </span>
              <span className="truncate">{option.label}</span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
