"use client"

import { ChevronDown, GraduationCap, HardHat } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AppMark } from "@/components/app-transition"
import { cn } from "@/lib/utils"
import { APP_NAME, COMPANY_NAME } from "@/lib/constants/company"
import { WORKSPACE_OPTIONS, type WorkspaceId } from "@/lib/navigation"
import { useRole } from "@/lib/hooks/useRole"
import { SIDEBAR_MENU_ITEM, SIDEBAR_MENU_ROW } from "@/components/sidebar-density"

export const WORKSPACE_ICON = { training: GraduationCap, safety: HardHat } satisfies Record<WorkspaceId, unknown>

function workspaceLabel(workspace: WorkspaceId) {
  return workspace === "safety" ? "Seguridad e Higiene" : APP_NAME
}

interface WorkspaceBrandProps {
  workspace: WorkspaceId
  mobile?: boolean
  onWorkspaceChange?: (workspace: WorkspaceId) => void
  /** Tras cambiar de espacio (p. ej. cerrar el drawer móvil). */
  onChanged?: () => void
}

/**
 * Encabezado de la barra lateral: logo, nombre del espacio actual y subtítulo de empresa.
 * Si el rol tiene más de un espacio, abre el selector debajo.
 */
export function WorkspaceBrand({ workspace, mobile = false, onWorkspaceChange, onChanged }: WorkspaceBrandProps) {
  const { workspaces, isEvaluador } = useRole()
  const title = isEvaluador ? "ViñoPlastic" : workspaceLabel(workspace)
  const subtitle = isEvaluador ? APP_NAME : COMPANY_NAME
  const canSwitch = Boolean(onWorkspaceChange) && workspaces.length > 1

  const identity = (
    <>
      <AppMark className="size-6 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="truncate text-label-sm leading-tight text-foreground">{title}</span>
        <span className="truncate text-body-sm leading-tight text-muted-foreground">{subtitle}</span>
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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Espacio de trabajo: ${title}. Cambiar espacio`}
          className={cn(
            "group flex min-h-(--control-height-sm) min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1 text-left transition-colors duration-(--motion-fast-duration) hover:bg-muted/60 data-[state=open]:bg-muted/60 motion-reduce:transition-none focus-inset",
            mobile && "mr-11",
          )}
        >
          {identity}
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration) group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="w-[calc(var(--workspace-sidebar-width)-1.5rem)] space-y-0.5 p-1.5"
      >
        {WORKSPACE_OPTIONS.map((option) => {
          const active = option.id === workspace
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
                "min-h-11 rounded-md px-2.5 text-body-md md:min-h-9",
                active
                  ? "bg-muted font-medium text-foreground focus:bg-muted"
                  : "font-normal text-muted-foreground hover:text-foreground focus:text-foreground",
              )}
            >
              {option.label}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface WorkspaceMenuSubProps {
  workspace: WorkspaceId
  onWorkspaceChange: (workspace: WorkspaceId) => void
  /** Tras cambiar (p. ej. cerrar el menú móvil). */
  onChanged?: () => void
  /** Estilo de la fila, el mismo que las demás opciones del menú de cuenta. */
  triggerClassName?: string
  /** Estilo de cada espacio dentro del submenú. */
  itemClassName?: string
  /** Si se da, una línea debajo (solo cuando el submenú se muestra). */
  separatorClassName?: string
}

/** Submenú "Espacio de trabajo" dentro del menú de cuenta. Los espacios que el rol no tiene se ven deshabilitados. */
export function WorkspaceMenuSub({ workspace, onWorkspaceChange, onChanged, triggerClassName, itemClassName, separatorClassName }: WorkspaceMenuSubProps) {
  const { workspaces } = useRole()
  // Sin espacios de trabajo (evaluador) no hay nada que cambiar.
  if (workspaces.length === 0) return null

  return (
    <>
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={triggerClassName ?? SIDEBAR_MENU_ITEM}>
        <span className="flex-1">Espacio de trabajo</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent sideOffset={4}>
        <DropdownMenuRadioGroup
          value={workspace}
          onValueChange={(value) => {
            const next = WORKSPACE_OPTIONS.find((option) => option.id === value)
            if (!next || next.id === workspace) return
            onWorkspaceChange(next.id)
            onChanged?.()
          }}
        >
          {WORKSPACE_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.id} value={option.id}
              disabled={!workspaces.includes(option.id)} className={itemClassName ?? SIDEBAR_MENU_ROW}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
    {separatorClassName && <DropdownMenuSeparator className={separatorClassName} />}
    </>
  )
}
