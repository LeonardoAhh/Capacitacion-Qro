"use client"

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
  options: FINDING_DEPARTMENTS.map(area => ({ value: area, label: area })),
}

/** Última área usada en este teléfono; si es la primera vez, parte de la primera para no bloquear el disparo. */
const AREA_KEY = "walk-capture-area"
const AREA_INICIAL = FINDING_DEPARTMENTS[0] ?? ""
const leerArea = () => {
  try {
    const area = window.localStorage.getItem(AREA_KEY) ?? ""
    return FINDING_DEPARTMENTS.includes(area) ? area : AREA_INICIAL
  } catch {
    return AREA_INICIAL
  }
}
const escucharArea = (avisar: () => void) => {
  window.addEventListener("storage", avisar)
  return () => window.removeEventListener("storage", avisar)
}

/** Área del recorrido y cómo cambiarla (la recuerda en el teléfono). */
export function useAreaRecorrido() {
  const guardada = useSyncExternalStore(escucharArea, leerArea, () => AREA_INICIAL)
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
