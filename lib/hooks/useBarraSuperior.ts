"use client"

import { useRole } from "@/lib/hooks/useRole"

/**
 * Barra superior (components/barra-superior.tsx) en lugar de barra lateral y header en escritorio,
 * para todos los roles. El evaluador conserva su vista sin header: solo la barra lateral.
 */
export function useBarraSuperior() {
  const { isEvaluador } = useRole()
  return !isEvaluador
}
