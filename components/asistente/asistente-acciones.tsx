"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { BadgeCheck, Copy } from "lucide-react"
import { cn } from "@/lib/utils"

/** Acción pequeña y siempre visible bajo un mensaje: ícono con su nombre escrito. */
export function AccionMensaje({ onClick, children, className, ...aria }: {
  onClick: () => void
  children: ReactNode
  className?: string
  "aria-label"?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...aria}
      className={cn(
        "relative touch-target inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-body-sm text-muted-foreground transition-colors duration-(--motion-fast-duration) hover:bg-row-hover hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Copia el texto y confirma con "Copiado" un momento. */
export function BotonCopiar({ texto, nombre = "respuesta" }: { texto: string; nombre?: "respuesta" | "mensaje" }) {
  const [copiado, setCopiado] = useState(false)
  const timerRef = useRef<number | null>(null)
  useEffect(() => () => { if (timerRef.current !== null) window.clearTimeout(timerRef.current) }, [])

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopiado(false), 1600)
    } catch {
      // Portapapeles no disponible (contexto sin permiso).
    }
  }

  return (
    <AccionMensaje onClick={() => void copiar()} aria-label={copiado ? `${nombre === "mensaje" ? "Mensaje copiado" : "Respuesta copiada"}` : `Copiar ${nombre}`}>
      {copiado
        ? <><BadgeCheck className="size-3.5 text-success" aria-hidden="true" /><span className="text-success">Copiado</span></>
        : <><Copy className="size-3.5" aria-hidden="true" /><span>Copiar</span></>}
    </AccionMensaje>
  )
}
