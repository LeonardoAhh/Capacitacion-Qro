"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useSyncExternalStore } from "react"
import { Building2 } from "lucide-react"
import { FilterBar, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { FINDING_DEPARTMENTS } from "@/components/content/safety-home/finding-constraints"

/** Área: contexto obligatorio del recorrido, como Mes o Semana en otras vistas (token fijo de FilterBar). */
const AREA_FIELD: FilterFieldDef = {
  id: "area",
  label: "Área",
  icon: <Building2 aria-hidden="true" />,
  operators: [],
  options: FINDING_DEPARTMENTS.map(area => ({ value: area, label: nombrePropio(area) })),
}

/** Última área usada en este teléfono. La primera vez queda vacía: se elige antes de disparar para no etiquetar mal. */
const AREA_KEY = "walk-capture-area"
const leerArea = () => {
  try {
    const area = window.localStorage.getItem(AREA_KEY) ?? ""
    return FINDING_DEPARTMENTS.includes(area) ? area : ""
  } catch {
    return ""
  }
}
const escucharArea = (avisar: () => void) => {
  window.addEventListener("storage", avisar)
  return () => window.removeEventListener("storage", avisar)
}

/** Área del recorrido y cómo cambiarla (la recuerda en el teléfono). */
export function useAreaRecorrido() {
  const guardada = useSyncExternalStore(escucharArea, leerArea, () => "")
  const [elegida, setElegida] = useState<string | null>(null)
  const elegir = (area: string) => {
    setElegida(area)
    try { window.localStorage.setItem(AREA_KEY, area) } catch { /* sin almacenamiento: solo dura esta visita */ }
  }
  return [elegida ?? guardada, elegir] as const
}

export function AreaFilter({ area, onChange, className }: { area: string; onChange: (area: string) => void; className?: string }) {
  return <FilterBar hideAdd aria-label="Área del recorrido" className={className} fields={[AREA_FIELD]}
    value={[{ id: "area", field: "area", operator: "is", values: area ? [area] : [], locked: true }]}
    onChange={next => {
      const valor = next.find(filtro => filtro.field === "area")?.values[0]
      if (valor && valor !== area) onChange(valor)
    }} />
}
