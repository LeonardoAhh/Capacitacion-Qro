import { ChoiceToggle } from "@/components/ui/choice-toggle"

/** Año dentro de un formulario (`choice-toggle`); con una sola opción no se muestra. */
export function YearChoice({ id, years, value, onChange }: {
  id: string
  years: readonly number[]
  value: number
  onChange: (year: number) => void
}) {
  if (years.length < 2) return null
  return (
    <ChoiceToggle id={id} label="Año" value={String(value)}
      options={years.map(year => ({ value: String(year), label: String(year) }))}
      onChange={year => onChange(Number(year))} />
  )
}
