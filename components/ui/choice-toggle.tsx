import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface ChoiceOption<T extends string> {
  value: T
  label: string
  /** Nombre accesible cuando la etiqueta visible es corta (p. ej. solo un número de escala). */
  ariaLabel?: string
  /** Clase de fondo de un punto de color antes del texto (p. ej. severidad). */
  dot?: string
}

/**
 * Pregunta de opción única (design.md, `choice-toggle`): botones del alto de los campos,
 * sobre blanco con borde y en columnas iguales. La elegida lleva borde y texto en primario,
 * sin relleno; el hover es el gris de los botones con borde. Sin círculos de opción.
 */
export function ChoiceToggle<T extends string>({ id, label, hideLabel, value, options, onChange, className }: {
  /** Prefijo de ids: `${id}-label` y `${id}-${valor}` (para enfocar una opción). */
  id: string
  label: string
  /** La pregunta ya se ve en otro lado (p. ej. el título de su tarjeta): la etiqueta queda solo para lectores. */
  hideLabel?: boolean
  value: T | "" | null | undefined
  options: readonly ChoiceOption<T>[]
  onChange: (value: T) => void
  /** Columnas u otros ajustes de la fila de opciones; por defecto, una por opción. */
  className?: string
}) {
  return (
    <div className="grid min-w-0 content-start gap-2">
      <p id={`${id}-label`} className={hideLabel ? "sr-only" : "text-label-sm text-foreground"}>{label}</p>
      <div role="group" aria-labelledby={`${id}-label`}
        className={cn("grid gap-2", className ?? (options.length === 3 ? "grid-cols-3" : "grid-cols-2"))}>
        {options.map(option => {
          const elegida = value === option.value
          return (
            <Button key={option.value} id={`${id}-${option.value}`} type="button" variant="outline" aria-pressed={elegida} aria-label={option.ariaLabel}
              className={cn("min-w-0 px-3 text-body-md", elegida ? "border-primary text-primary-text hover:text-primary-text" : "font-normal text-foreground")}
              onClick={() => onChange(option.value)}>
              {option.dot && <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-sm", option.dot)} />}
              <span className="truncate">{option.label}</span>
            </Button>
          )
        })}
      </div>
    </div>
  )
}
