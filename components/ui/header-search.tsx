"use client"

import { createContext, useContext, useEffect, useRef, useState, type ComponentProps } from "react"
import { createPortal } from "react-dom"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd, useTeclaMod } from "@/components/ui/kbd"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { SearchInput } from "@/components/ui/search-input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { cn } from "@/lib/utils"

/**
 * Aviso de "la búsqueda está aquí": un globo anclado a la lupa, con un pulso en su contorno,
 * que no se va solo. Sale en cada página con búsqueda hasta que la persona usa la lupa o
 * responde "Entendido"; cerrarlo de otra forma solo lo oculta en esa visita.
 * Se guarda por navegador; si el almacenamiento no está disponible, no se muestra.
 */
const HINT_KEY = "header-search-hint"
const HINT_DELAY_MS = 1200

type HintState = { usada: boolean; entendido: boolean }

function readHint(): HintState | null {
  try {
    const raw = window.localStorage.getItem(HINT_KEY)
    return { usada: false, entendido: false, ...(raw ? JSON.parse(raw) : {}) }
  } catch {
    return null
  }
}

function writeHint(next: HintState) {
  try { window.localStorage.setItem(HINT_KEY, JSON.stringify(next)) } catch { /* sin almacenamiento: sin aviso */ }
}

/** Lugar del header donde cada página coloca su búsqueda (lo crea el Dashboard). */
export const HeaderSearchSlot = createContext<HTMLElement | null>(null)

/** Atributo del lugar de búsqueda: en escritorio muestra la lupa sola en vez del campo a la vista. */
export const BUSQUEDA_COMPACTA_ATTR = "data-busqueda-compacta"

/**
 * Búsqueda de la página en el header. En escritorio, un campo a la vista ("Buscar… Ctrl K") que se
 * vuelve el campo real (SearchInput, mismo ancho) al hacer clic o con Ctrl K; en celular, una lupa.
 * En tablet y escritorio vuelve a ser el campo a la vista al salir vacía o con Esc; con texto se queda abierta para que se vea qué se está filtrando. En celular no hay
 * espacio junto al título: se abre un panel flotante arriba con el fondo desenfocado y, al
 * cerrarlo (Esc, Enter o tocar fuera), la lista ya queda filtrada y la lupa lo indica con un punto.
 */
export function HeaderSearch({ label, value, onValueChange, ...props }: ComponentProps<typeof SearchInput>) {
  const slot = useContext(HeaderSearchSlot)
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const [open, setOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const wasExpanded = useRef(false)
  const [hint, setHint] = useState(false)
  const [hover, setHover] = useState(false)
  const teclaMod = useTeclaMod()
  // Solo en tablet y escritorio la barra se queda abierta en el header.
  const expanded = desktop && (open || value !== "")
  // Barra superior: en escritorio la lupa sola, que abre el mismo campo en su lugar.
  const compacta = slot?.hasAttribute(BUSQUEDA_COMPACTA_ATTR) ?? false

  // Aviso tras un momento en la página, mientras no se haya usado la lupa ni respondido "Entendido".
  useEffect(() => {
    const state = readHint()
    if (!state || state.usada || state.entendido) return
    // En escritorio el campo ya se ve: el aviso solo hace falta con la lupa sola (celular).
    const show = window.setTimeout(() => { if (!window.matchMedia(DESKTOP_QUERY).matches) setHint(true) }, HINT_DELAY_MS)
    return () => window.clearTimeout(show)
  }, [])

  // Ctrl+K / ⌘K abre la búsqueda desde cualquier lugar; si ya está abierta, lleva el foco al campo.
  const atajo = useRef<() => void>(() => {})
  useEffect(() => {
    atajo.current = () => {
      if (expanded) slot?.querySelector("input")?.focus()
      else openSearch()
    }
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return
      event.preventDefault()
      atajo.current()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  function entendido() {
    setHint(false)
    const state = readHint()
    if (state) writeHint({ ...state, entendido: true })
  }

  function openSearch() {
    setHint(false)
    const state = readHint()
    if (state && !state.usada) writeHint({ ...state, usada: true })
    setOpen(true)
  }

  // Al cerrar, el foco regresa a la lupa (no se pierde en el documento).
  useEffect(() => {
    if (wasExpanded.current && !expanded) toggleRef.current?.focus()
    wasExpanded.current = expanded
  }, [expanded])

  if (!slot) return null

  const active = value !== ""
  const toggle = (
    <Popover open={hint} onOpenChange={next => { if (!next) setHint(false) }}>
      <>
        <Tooltip open={hover && !hint} onOpenChange={setHover}>
          <TooltipTrigger asChild>
            <PopoverAnchor asChild>
              <Button ref={toggleRef} type="button" variant="ghost" size="icon-sm" className={cn("relative shrink-0", compacta && "size-7 [&_svg]:size-3.5")}
                aria-label={active ? `${label}. Filtrando por: ${value}` : label} aria-keyshortcuts="Control+K Meta+K" aria-expanded={open} onClick={openSearch}>
                <Search aria-hidden="true" />
                {active && <span aria-hidden="true" className="absolute right-2 top-2 size-2 rounded-sm bg-primary ring-2 ring-card" />}
                {/* Pulso del contorno mientras el aviso está abierto; sin animación con movimiento reducido. */}
                {hint && <span aria-hidden="true" className="pointer-events-none absolute inset-0 animate-ping rounded-md border-2 border-primary" />}
              </Button>
            </PopoverAnchor>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="end" className="flex items-center gap-2">Buscar<Kbd>{teclaMod} K</Kbd></TooltipContent>
        </Tooltip>
      </>
      {/* No roba el foco: quien está trabajando sigue donde estaba. */}
      <PopoverContent side="bottom" align="end" sideOffset={8} aria-label="La búsqueda está aquí" className="w-auto"
        onOpenAutoFocus={event => event.preventDefault()}>
        <p className="text-label-sm text-foreground">La búsqueda está aquí</p>
        <div className="mt-3 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={entendido}>Entendido</Button>
          <Button type="button" size="sm" onClick={openSearch}>Probar</Button>
        </div>
      </PopoverContent>
    </Popover>
  )

  if (!desktop) {
    return createPortal(
      <>
        {toggle}
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="ui-scrim fixed inset-0 z-(--z-superpuesto) bg-background/40 backdrop-blur-sm" />
            {/* data-dialog-layout="standard": anula el relleno inferior global de los diálogos (globals.css). */}
            <DialogPrimitive.Content data-dialog-layout="standard" data-side="bottom" aria-describedby={undefined}
              className="ui-pop ui-floating-surface fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top,0px))] z-(--z-superpuesto) overflow-hidden rounded-xl">
              <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
              <div className="flex items-center gap-2 p-2">
                <SearchInput {...props} label={label} value={value} onValueChange={onValueChange} autoFocus
                  className="flex-1 [&_input]:border-0 [&_input]:shadow-none"
                  onKeyDown={event => { if (event.key === "Enter") setOpen(false) }} />
                <DialogPrimitive.Close asChild>
                  <Button type="button" variant="ghost" size="sm" className="shrink-0 text-muted-foreground hover:text-foreground">
                    Cerrar
                  </Button>
                </DialogPrimitive.Close>
              </div>
              <p className="border-t border-border px-4 py-6 text-center text-body-sm text-muted-foreground">
                {active ? "Cierra para ver la lista filtrada." : "Filtra la lista de esta página."}
              </p>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </>,
      slot,
    )
  }

  // Escritorio sin búsqueda activa: un campo a la vista ("Buscar… Ctrl K") que al hacer clic se
  // vuelve el campo real, del mismo ancho, en su lugar.
  const campo = (
    <button ref={toggleRef} type="button" onClick={openSearch} aria-label={label} aria-keyshortcuts="Control+K Meta+K" aria-expanded={open}
      className="header-search flex h-(--control-height-sm) items-center gap-2 rounded-md border border-border bg-background px-3 text-left text-body-md text-muted-foreground transition-colors hover:border-muted-foreground hover:bg-row-hover hover:text-foreground md:text-body-sm">
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{props.placeholder ?? "Buscar…"}</span>
      <Kbd>{teclaMod} K</Kbd>
    </button>
  )

  return createPortal(
    expanded ? (
      <div className="header-search"
        onBlur={event => {
          if (!value && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
        }}>
        {/* Compacto: mismo alto y texto que el campo a la vista, para que al cambiar no se mueva nada. */}
        <SearchInput {...props} size={compacta ? "xs" : "sm"} label={label} value={value} onValueChange={onValueChange} autoFocus={open}
          className="[&_input]:border-border [&_input]:bg-background [&_input]:hover:border-muted-foreground [&_input]:focus:border-muted-foreground"
          onKeyDown={event => {
            if (event.key !== "Escape") return
            event.preventDefault()
            onValueChange("")
            props.onSearch?.("")
            setOpen(false)
          }} />
      </div>
    ) : compacta ? toggle : campo,
    slot,
  )
}
