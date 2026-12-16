"use client"

import { UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Botón cuadrado con solo el ícono cuando la barra es angosta. */
export const SOLO_ICONO = "@max-3xl:w-(--control-height) @max-3xl:px-0"
const TEXTO = "hidden @3xl:inline"

/** Alta de empleados desde la barra de acciones de Plantilla; la ficha la pone Plantilla junto a la tabla. */
export function IngresoAcciones({ onNuevo }: { onNuevo: () => void }) {
  return (
    <Button size="sm" className={SOLO_ICONO} onClick={onNuevo} aria-label="Nuevo empleado">
      <UserPlus aria-hidden="true" />
      <span className={TEXTO}>Nuevo empleado</span>
    </Button>
  )
}
