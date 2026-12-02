"use client"

import type { ReactNode } from "react"
import { useRole } from "@/lib/hooks"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"

interface RoleGateProps {
  children: ReactNode
  /** Contenido a mostrar cuando el usuario no tiene permiso (opcional) */
  fallback?: ReactNode
  /** Si true, oculta completamente el elemento en vez de deshabilitarlo */
  hide?: boolean
}

/**
 * Envuelve elementos que solo los usuarios con rol 'dev' pueden usar.
 * - Por defecto muestra los children deshabilitados con tooltip explicativo.
 * - Con hide=true, oculta completamente el contenido para 'admin'.
 */
export function RoleGate({ children, fallback, hide = false }: RoleGateProps) {
  const { canEdit, loading } = useRole()

  if (loading) return <Skeleton className="h-8 w-8 rounded-md inline-block shrink-0" />

  if (canEdit) return <>{children}</>

  if (hide) return null

  if (fallback) return <>{fallback}</>

  // Default: mostrar deshabilitado con tooltip
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="inline-flex opacity-50 pointer-events-none select-none" aria-disabled="true">
            {children}
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p>Tu rol no permite editar.</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
