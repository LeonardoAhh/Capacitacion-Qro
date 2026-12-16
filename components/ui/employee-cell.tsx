import { cn } from "@/lib/utils"
import { nombrePropio } from "@/lib/texto/nombre-propio"

// Los cortes con @ son container queries: úsalos cuando la tabla vive dentro de un `@container`.
type Breakpoint = "sm" | "md" | "lg" | "xl" | "2xl" | "@lg" | "@2xl" | "@3xl" | "@4xl" | "@5xl" | "@6xl" | "@7xl" | "@[82rem]"
const HIDE_FROM: Record<Breakpoint, string> = {
  sm: "sm:hidden", md: "md:hidden", lg: "lg:hidden", xl: "xl:hidden", "2xl": "2xl:hidden",
  "@lg": "@lg:hidden", "@2xl": "@2xl:hidden", "@3xl": "@3xl:hidden", "@4xl": "@4xl:hidden",
  "@5xl": "@5xl:hidden", "@6xl": "@6xl:hidden", "@7xl": "@7xl:hidden", "@[82rem]": "@min-[82rem]:hidden",
}
const ORDER: Breakpoint[] = ["sm", "@lg", "md", "@2xl", "@3xl", "lg", "@4xl", "@5xl", "xl", "@6xl", "@7xl", "@[82rem]", "2xl"]

/**
 * Empleado en una celda de tabla: en una línea ("4412 • Nombre", con nombrePropio) y, debajo, solo lo que ocultan las
 * columnas en pantallas angostas. Cada dato se oculta en el mismo corte que su columna aparece; se
 * ordenan por corte para que el separador nunca quede colgando.
 */
export function EmployeeCell({ numero, nombre, hidden = [] }: {
  numero: string | null
  nombre: string
  /** Datos de columnas ocultas por breakpoint: `from` es el corte donde su columna ya se ve. */
  hidden?: { text: string | null | undefined; from: Breakpoint }[]
}) {
  const items = hidden.filter((item): item is { text: string; from: Breakpoint } => Boolean(item.text))
    .map(item => ({ ...item, text: nombrePropio(item.text) }))
    .sort((a, b) => ORDER.indexOf(a.from) - ORDER.indexOf(b.from))
  const last = items.at(-1)
  return <>
    <span className="block truncate text-label-sm text-foreground">
      {numero && <><span className="text-muted-foreground">{numero}</span> • </>}{nombrePropio(nombre)}
    </span>
    {last && <span className={cn("block truncate text-body-sm text-muted-foreground", HIDE_FROM[last.from])}>
      {items.map((item, index) => <span key={item.from + index} className={HIDE_FROM[item.from]}>
        {item.text}{index < items.length - 1 ? " · " : ""}
      </span>)}
    </span>}
  </>
}
