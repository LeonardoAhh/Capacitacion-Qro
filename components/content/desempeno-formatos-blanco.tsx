"use client"

import { useState } from "react"
import { Briefcase, HardHat, Printer, UserCog } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import DesempenoPrint from "./desempeno-print"
import {
  DEFAULT_OBJETIVOS_POR_TIPO,
  DEFAULT_CUMPLIMIENTO,
  DEFAULT_CUMPLIMIENTO_POR_TIPO,
  DEFAULT_COMPETENCIAS_POR_TIPO,
  type DesempenoData,
  type DesempenoTipo,
} from "@/lib/types/desempeno"

const FORMATOS: readonly SectionNavItem<DesempenoTipo>[] = [
  { id: "operativo", label: "Personal Operativo", icon: HardHat },
  { id: "administrativo", label: "Personal Administrativo", icon: Briefcase },
  { id: "jefe", label: "Jefes", icon: UserCog },
]

function buildBlankData(tipo: DesempenoTipo): DesempenoData {
  return {
    numero_empleado: "",
    nombre: "",
    puesto: "",
    evaluador_nombre: "",
    evaluador_puesto: "",
    tipo,
    periodo: "",
    objetivos: DEFAULT_OBJETIVOS_POR_TIPO[tipo].map((o) => ({
      ...o,
      descripcion: "",
      resultado: "NA",
      porcentaje: "NA",
      comentarios: "",
    })),
    cumplimiento_responsabilidades: (DEFAULT_CUMPLIMIENTO_POR_TIPO[tipo] ?? DEFAULT_CUMPLIMIENTO).map((c) => ({
      ...c,
      porcentaje: "",
      comentarios: "",
    })),
    competencias: (DEFAULT_COMPETENCIAS_POR_TIPO[tipo] ?? DEFAULT_COMPETENCIAS_POR_TIPO.operativo).map((c) => ({
      ...c,
      calificacion: 0,
      comentarios: "",
    })),
    compromisos: "",
    fecha_revision: "",
    observaciones: "",
    calificacion_final: 0,
    incidencias: [],
  }
}

export default function FormatosBlanco() {
  const [selected, setSelected] = useState<DesempenoTipo>("operativo")
  const activeFormat = FORMATOS.find((formato) => formato.id === selected) ?? FORMATOS[0]
  const data = buildBlankData(selected)

  return (
    <SectionNavLayout
      label="Formatos de evaluación en blanco"
      items={FORMATOS}
      value={selected}
      onValueChange={setSelected}
    >
      <Card className="overflow-hidden print:overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-(--card-padding) py-3 print:hidden">
          <div className="min-w-0">
            <h3 className="truncate text-heading-md text-foreground">{activeFormat.label}</h3>
            <p className="text-body-sm text-muted-foreground">Formato de evaluación en blanco</p>
          </div>
          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            Imprimir
          </Button>
        </div>
        <div className="overflow-x-auto p-(--card-padding) print:overflow-visible print:p-0">
          <DesempenoPrint data={data} blankMode />
        </div>
      </Card>
    </SectionNavLayout>
  )
}
