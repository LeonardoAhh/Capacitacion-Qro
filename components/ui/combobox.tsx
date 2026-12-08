"use client"

import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react"
import { Check, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SearchInput } from "@/components/ui/search-input"
import { selectTriggerClasses } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Pista } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

export interface ComboboxOption {
  value: string
  /** Texto de la opción; también se usa para filtrar y como pista si se corta. */
  label: string
  /** Contenido propio de la opción (por defecto, el label). */
  content?: ReactNode
  /** Segunda línea en gris (puesto, departamento…). */
  description?: string
}

interface ComboboxProps {
  id?: string
  options: readonly ComboboxOption[]
  value: string | null
  onSelect: (value: string) => void
  /** Lo que muestra el botón con un valor elegido (por defecto, el label de la opción). */
  valueLabel?: ReactNode
  placeholder: string
  searchLabel: string
  searchPlaceholder?: string
  emptyLabel?: string
  invalid?: boolean
  disabled?: boolean
  className?: string
  /** Dentro de un Dialog: bloquea el fondo mientras la lista está abierta. */
  modal?: boolean
  /**
   * Búsqueda en servidor: el padre recibe el texto y entrega las opciones ya
   * filtradas. Sin ella, la lista se filtra aquí sin acentos.
   */
  onQueryChange?: (query: string) => void
  /** Limpia lo que se escribe (p. ej. solo dígitos). */
  normalizeQuery?: (query: string) => string
  /** Mensaje con el buscador vacío en búsqueda en servidor. */
  idleLabel?: string
  loading?: boolean
  error?: string | null
  /** Tope de opciones visibles en filtro local; el resto se alcanza escribiendo. */
  maxVisible?: number
  inputMode?: "text" | "numeric"
  maxLength?: number
  /** Al elegir, el foco va aquí en vez de volver al botón. */
  onAfterSelect?: () => void
}

const sinAcentos = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

/**
 * Selector con buscador: botón con aspecto de Select que abre una lista
 * filtrable. Flechas y Enter eligen sin ratón.
 */
export function Combobox({
  id, options, value, onSelect, valueLabel, placeholder, searchLabel, searchPlaceholder,
  emptyLabel = "Sin coincidencias.", invalid, disabled, className, modal,
  onQueryChange, normalizeQuery, idleLabel, loading = false, error, maxVisible = 50,
  inputMode, maxLength, onAfterSelect,
}: ComboboxProps) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activo, setActivo] = useState(0)
  const [elegido, setElegido] = useState(false)
  const remoto = Boolean(onQueryChange)

  const filtradas = useMemo(() => {
    if (remoto) return options
    const q = sinAcentos(query)
    return q ? options.filter(option => sinAcentos(option.label).includes(q)) : options
  }, [options, query, remoto])
  const visibles = remoto ? filtradas : filtradas.slice(0, maxVisible)
  const ocultas = filtradas.length - visibles.length

  const cambiarQuery = (next: string) => {
    const limpio = normalizeQuery ? normalizeQuery(next) : next
    setQuery(limpio)
    setActivo(0)
    onQueryChange?.(limpio)
  }

  const cambiarOpen = (next: boolean) => {
    setOpen(next)
    if (!next && query) cambiarQuery("")
  }

  const elegir = (option: ComboboxOption) => {
    setElegido(true)
    onSelect(option.value)
    cambiarOpen(false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!visibles.length) return
    if (event.key === "ArrowDown") { event.preventDefault(); setActivo(i => Math.min(i + 1, visibles.length - 1)) }
    if (event.key === "ArrowUp") { event.preventDefault(); setActivo(i => Math.max(i - 1, 0)) }
    if (event.key === "Enter") { event.preventDefault(); if (visibles[activo]) elegir(visibles[activo]) }
  }

  const seleccionada = value ? options.find(option => option.value === value) : undefined
  const etiqueta = value ? (valueLabel ?? seleccionada?.label) : null
  const estado = remoto && !query.trim() ? idleLabel
    : error ? error
    : visibles.length ? null : emptyLabel

  return (
    <Popover modal={modal} open={open} onOpenChange={cambiarOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} aria-controls={listId}
          aria-invalid={invalid || undefined} disabled={disabled}
          className={cn(selectTriggerClasses(), invalid && "border-destructive", className)}>
          <span className={cn("min-w-0 truncate text-left", !etiqueta && "text-muted-foreground")}>
            {etiqueta ?? placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="bottom"
        onCloseAutoFocus={event => {
          if (!elegido || !onAfterSelect) return setElegido(false)
          event.preventDefault()
          setElegido(false)
          onAfterSelect()
        }}
        className="grid w-[var(--radix-popover-trigger-width)] min-w-[min(18rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] gap-1 p-1">
        <SearchInput label={searchLabel} placeholder={searchPlaceholder ?? searchLabel} autoFocus size="sm"
          inputMode={inputMode} maxLength={maxLength} value={query} onValueChange={cambiarQuery} onKeyDown={onKeyDown}
          loading={loading} role="combobox" aria-expanded={visibles.length > 0} aria-controls={listId}
          aria-activedescendant={visibles[activo] ? `${listId}-${activo}` : undefined} />
        {loading && query.trim()
          ? (
            <div role="status" aria-label="Buscando" className="grid gap-1 p-1">
              {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
            </div>
          )
          : estado
          ? <p role="status" className="px-2 py-2 text-body-sm text-muted-foreground">{estado}</p>
          : (
            <ul id={listId} role="listbox" aria-label={searchLabel} className="grid max-h-60 overflow-y-auto overscroll-contain">
              {visibles.map((option, index) => (
                <Pista key={option.value} texto={option.label}><li id={`${listId}-${index}`} role="option" aria-selected={option.value === value}
                  onMouseDown={event => event.preventDefault()}
                  onMouseEnter={() => setActivo(index)} onClick={() => elegir(option)}
                  className={cn("flex min-h-(--control-height) cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5", index === activo && "bg-muted")}>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate text-body-md text-foreground">{option.content ?? option.label}</span>
                    {option.description && <span className="truncate text-body-sm text-muted-foreground">{option.description}</span>}
                  </span>
                  <Check className={cn("size-4 shrink-0 text-primary-text", option.value === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                </li></Pista>
              ))}
              {ocultas > 0 && !query && (
                <li role="presentation" className="px-2 py-2 text-center text-body-sm text-muted-foreground">
                  Escribe para buscar entre {filtradas.length.toLocaleString("es-MX")}.
                </li>
              )}
            </ul>
          )}
      </PopoverContent>
    </Popover>
  )
}
