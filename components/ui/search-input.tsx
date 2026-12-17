"use client"

import { useEffect, useRef, type ComponentProps } from "react"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const SEARCH_DELAY_MS = 300

interface SearchInputProps extends Omit<ComponentProps<"input">, "type" | "value" | "onChange" | "aria-label" | "size"> {
  value: string
  onValueChange: (value: string) => void
  /**
   * Búsqueda que consulta datos: se lanza sola al dejar de escribir y al
   * instante con Enter o al limpiar. Sin ella, el campo solo filtra en vivo.
   */
  onSearch?: (value: string) => void
  /** Al limpiar con la X, además de buscar vacío (p. ej. reiniciar una selección). */
  onClear?: () => void
  loading?: boolean
  /** Nombre accesible del campo. */
  label: string
  /** "sm": alto compacto y texto de 13px; "xs": 28px para barra superior compacta. */
  size?: "default" | "sm" | "xs"
}

/**
 * Barra de búsqueda única de la app: lupa (o carga) a la izquierda y X para
 * limpiar a la derecha. Sin botón "Buscar" aparte: no se repite el ícono.
 */
export function SearchInput({
  value, onValueChange, onSearch, onClear, loading = false, label, size = "default", className, onKeyDown, ...props
}: SearchInputProps) {
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const searchNow = (next: string) => {
    window.clearTimeout(timer.current)
    onSearch?.(next)
  }


  const xs = size === "xs"

  return (
    <div className={cn("relative min-w-0", className)}>
      {loading
        ? <Spinner className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground", xs ? "left-2.5 size-3.5" : "left-3")} />
        : <Search aria-hidden="true" className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground", xs ? "left-2.5 size-3.5" : "left-3 size-4")} />}
      <Input
        type="search"
        aria-label={label}
        value={value}
        className={cn(
          "[&::-webkit-search-cancel-button]:appearance-none",
          xs ? "h-7 pl-8 md:text-body-sm" : "pl-9",
          value && (xs ? "pr-7" : "pr-9"),
          size === "sm" && "h-(--control-height-sm) md:text-body-sm",
        )}
        onChange={(event) => {
          const next = event.target.value
          onValueChange(next)
          if (!onSearch) return
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => onSearch(next), SEARCH_DELAY_MS)
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.key === "Enter") searchNow(value)
        }}
        {...props}
      />
      {value && (
        <button type="button" aria-label="Limpiar búsqueda"
          className={cn(
            "absolute top-1/2 grid -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground",
            xs ? "right-0.5 size-6" : size === "sm" ? "right-1 size-7" : "right-1 size-8",
          )}
          onClick={() => {
            onValueChange("")
            searchNow("")
            onClear?.()
          }}>
          <X className={xs ? "size-3.5" : "size-4"} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
