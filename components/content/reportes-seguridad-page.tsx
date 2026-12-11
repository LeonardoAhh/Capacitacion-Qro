"use client"

import { Spinner } from "@/components/ui/spinner"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type jsPDF from "jspdf"
import { CalendarDays, Download, HeartPulse, LayoutDashboard } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { SectionNavFiltros, SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { PanelError } from "@/components/dashboard-panel"
import { loadFindings } from "@/components/content/safety-home/findings-data"
import { FINDING_STATUSES, isFindingOverdue, type FindingPreview, type FindingStatus } from "@/components/content/safety-home/finding-constraints"
import { hoyISO, inicioSemana, semanaIso, sumarDias } from "@/lib/fechas"
import { crearReporteAccidentes, nombreArchivoAccidentes } from "@/lib/reportes-seguridad/accidentes-pdf"
import { cederTurno } from "@/lib/reportes-seguridad/pdf-base"
import { crearReporteSafeWalk, nombreArchivoSafeWalk, type AvanceReporte } from "@/lib/reportes-seguridad/safe-walk-pdf"
import { cargarAccidentes, type Accidente } from "@/lib/salud-ocupacional"
import { describeSupabaseError } from "@/lib/supabase/errors"

type Reporte = "safe-walk" | "accidentes"
type TipoReporteSafeWalk = "todos" | "vencidos" | FindingStatus

/** Etapa visible mientras se genera: una semana con muchas fotos tarda, y así se ve que avanza. */
type Etapa = { fase: "buscando" } | AvanceReporte | { fase: "vista" }

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const TIPOS_REPORTE_SAFE_WALK: { value: TipoReporteSafeWalk; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "vencidos", label: "Vencidos" },
  ...FINDING_STATUSES.map((status) => ({ value: status, label: status })),
]
const FILTRO_TIPO_REPORTE: FilterFieldDef = {
  id: "estado",
  label: "Estado",
  operators: [],
  options: TIPOS_REPORTE_SAFE_WALK,
}

const SEMANAS_DISPONIBLES = 52

function construirOpcionesSemana(lunesActual: string): { value: string; label: string }[] {
  return Array.from({ length: SEMANAS_DISPONIBLES }, (_, index) => {
    const iso = sumarDias(lunesActual, -index * 7)
    const { semana, anio } = semanaIso(iso)
    return {
      value: iso,
      label: index === 0 ? `${semana} · ${anio} · Actual` : `${semana} · ${anio}`,
    }
  })
}

/** Texto, detalle y porcentaje de cada etapa (las fotos son lo más lento: llevan la mayor parte). */
function describirEtapa(etapa: Etapa): { texto: string; detalle?: string; avance: number } {
  switch (etapa.fase) {
    case "buscando": return { texto: "Buscando hallazgos de la semana…", avance: 5 }
    case "fotos": return {
      texto: "Descargando fotos",
      detalle: etapa.total ? `${etapa.hechas} de ${etapa.total}` : undefined,
      avance: 5 + (etapa.total ? (etapa.hechas / etapa.total) * 70 : 70),
    }
    case "armando": return {
      texto: "Armando el reporte",
      detalle: etapa.total ? `${etapa.hechas} de ${plural(etapa.total, "hallazgo", "hallazgos")}` : undefined,
      avance: 75 + (etapa.total ? (etapa.hechas / etapa.total) * 20 : 20),
    }
    case "vista": return { texto: "Preparando la vista previa…", avance: 97 }
  }
}

/** Mismos nombres e íconos que el menú de Seguridad e Higiene. */
const REPORTES: readonly SectionNavItem<Reporte>[] = [
  { id: "safe-walk", label: "Safe Walk", icon: LayoutDashboard },
  { id: "accidentes", label: "Occupational Health", icon: HeartPulse },
]

/**
 * Reportes semanales en PDF (carta) para dirección, gerencia y jefaturas. La vista previa es
 * el mismo PDF que se descarga, generado en el navegador para la semana elegida.
 */
export function ReportesSeguridadPage() {
  const [reporte, setReporte] = useState<Reporte>("safe-walk")
  const [actual] = useState(() => inicioSemana(hoyISO()))
  const [lunes, setLunes] = useState(actual)
  const [tipoReporte, setTipoReporte] = useState<TipoReporteSafeWalk>("todos")
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null)
  const [generando, setGenerando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [etapa, setEtapa] = useState<Etapa>({ fase: "buscando" })
  const docRef = useRef<jsPDF | null>(null)
  const accidentesRef = useRef<Accidente[] | null>(null)
  const hallazgosPorSemanaRef = useRef<Map<string, FindingPreview[]>>(new Map())
  const solicitudRef = useRef(0)

  // Solo cambia el estado después del primer await; `generar` marca antes la carga.
  const leer = useCallback(async () => {
    const solicitud = ++solicitudRef.current
    // Solo la generación vigente mueve el avance (cambiar de semana deja atrás la anterior).
    const avanzar = (siguiente: Etapa) => { if (solicitud === solicitudRef.current) setEtapa(siguiente) }
    try {
      let doc: jsPDF
      if (reporte === "safe-walk") {
        let hallazgos = hallazgosPorSemanaRef.current.get(lunes)
        if (!hallazgos) {
          hallazgos = await loadFindings({ desde: lunes, hasta: sumarDias(lunes, 6) })
          hallazgosPorSemanaRef.current.set(lunes, hallazgos)
        }
        const filtrados = tipoReporte === "todos"
          ? hallazgos
          : hallazgos.filter((hallazgo) => tipoReporte === "vencidos"
            ? isFindingOverdue(hallazgo)
            : hallazgo.status === tipoReporte)
        doc = await crearReporteSafeWalk(filtrados, lunes, avanzar)
      } else {
        // Los accidentes no traen fotos: se cargan una vez y cada semana se filtra en memoria.
        accidentesRef.current ??= await cargarAccidentes()
        avanzar({ fase: "armando", hechas: 0, total: 0 })
        doc = await crearReporteAccidentes(accidentesRef.current, lunes)
      }
      if (solicitud !== solicitudRef.current) return
      // Convertir a PDF bloquea un momento: primero se pinta el aviso.
      avanzar({ fase: "vista" })
      await cederTurno()
      if (solicitud !== solicitudRef.current) return
      docRef.current = doc
      setVistaPrevia(URL.createObjectURL(doc.output("blob")))
    } catch (caught) {
      if (solicitud === solicitudRef.current) setError(describeSupabaseError(caught, "No se pudo generar el reporte"))
    } finally {
      if (solicitud === solicitudRef.current) setGenerando(false)
    }
  }, [reporte, lunes, tipoReporte])

  const generar = useCallback(() => {
    hallazgosPorSemanaRef.current.delete(lunes)
    setGenerando(true)
    setError(null)
    setEtapa({ fase: "buscando" })
    return leer()
  }, [leer, lunes])

  // Al cambiar de reporte, semana o estado, se vuelve a mostrar la generación.
  const clave = `${reporte}|${lunes}|${tipoReporte}`
  const [generadoPara, setGeneradoPara] = useState(clave)
  if (generadoPara !== clave) {
    setGeneradoPara(clave)
    setGenerando(true)
    setError(null)
    setEtapa({ fase: "buscando" })
  }
  useEffect(() => { void leer() }, [leer])
  // Libera el PDF anterior al cambiar de vista previa y el último al salir de la página.
  useEffect(() => () => { if (vistaPrevia) URL.revokeObjectURL(vistaPrevia) }, [vistaPrevia])

  const descargar = () => {
    docRef.current?.save(reporte === "safe-walk" ? nombreArchivoSafeWalk(lunes) : nombreArchivoAccidentes(lunes))
  }

  const filtroSemana: FilterFieldDef = useMemo(() => ({
    id: "semana",
    label: "Semana",
    icon: <CalendarDays aria-hidden="true" />,
    operators: [],
    options: construirOpcionesSemana(actual),
  }), [actual])

  const camposFiltro: FilterFieldDef[] = reporte === "safe-walk"
    ? [filtroSemana, FILTRO_TIPO_REPORTE]
    : [filtroSemana]

  const filtrosActivos: Filter[] = [
    { id: "semana", field: "semana", operator: "is", values: [lunes], locked: true },
    ...(reporte === "safe-walk"
      ? [{ id: "estado", field: "estado", operator: "is", values: [tipoReporte], locked: true } satisfies Filter]
      : []),
  ]

  return (
    <SectionNavLayout label="Reportes semanales" items={REPORTES} value={reporte} onValueChange={setReporte} fill>
      {/* Desde lg la vista previa toma el alto restante: el main no hace scroll. */}
      <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        {/* Semana y tipo a la izquierda; descarga a la derecha. En móvil los controles se apilan. */}
        <div className="flex flex-wrap items-center gap-2">
          {/* En celular, Filtros va en el renglón del select de reporte. */}
          <SectionNavFiltros>
            <FilterBar
              aria-label="Filtros del reporte"
              fields={camposFiltro}
              value={filtrosActivos}
              onChange={(filters) => {
                const semanaElegida = filters.find((filter) => filter.field === "semana")?.values[0]
                if (semanaElegida && semanaElegida !== lunes) setLunes(semanaElegida)
                const estadoElegido = filters.find((filter) => filter.field === "estado")?.values[0]
                const option = TIPOS_REPORTE_SAFE_WALK.find((item) => item.value === estadoElegido)
                if (option && option.value !== tipoReporte) setTipoReporte(option.value)
              }}
              hideAdd
            />
          </SectionNavFiltros>
          <Button type="button" size="sm" className="touch-target w-full sm:ml-auto sm:w-auto" onClick={descargar} disabled={generando || Boolean(error)} aria-busy={generando || undefined}>
            <Download aria-hidden="true" />Descargar PDF
          </Button>
        </div>

        {error ? (
          <PanelError message={error} onRetry={() => void generar()} />
        ) : (
          <div className="relative min-h-[70dvh] overflow-hidden rounded-xl border bg-muted lg:min-h-0 lg:flex-1">
            {/* min-h: misma altura que la vista previa también mientras se genera la primera (si no, el aviso queda aplastado). */}
            {vistaPrevia && (
              <iframe key={vistaPrevia} src={vistaPrevia} title="Vista previa del reporte en PDF"
                className="block h-[70dvh] w-full lg:h-full" />
            )}
            {generando && <EstadoGeneracion etapa={etapa} />}
          </div>
        )}
      </div>
    </SectionNavLayout>
  )
}

/**
 * Mientras se genera: la silueta de la hoja y, encima, qué se está haciendo y cuánto falta.
 * El giro y la barra siguen moviéndose aunque el navegador trabaje, así no parece congelado.
 */
function EstadoGeneracion({ etapa }: { etapa: Etapa }) {
  const { texto, detalle, avance } = describirEtapa(etapa)
  const muchasFotos = etapa.fase === "fotos" && etapa.total > 20
  return (
    <div className="absolute inset-0 grid grid-cols-[minmax(0,1fr)] place-items-center bg-muted p-(--card-padding)">
      <Skeleton aria-hidden="true" className="col-start-1 row-start-1 aspect-[8.5/11] h-full max-h-[70dvh] max-w-full rounded-md" />
      <div role="status" aria-live="polite"
        className="col-start-1 row-start-1 z-10 grid w-full max-w-xs gap-3 rounded-md border border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <Spinner className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <p className="text-label-sm text-foreground">{texto}</p>
            {detalle && <p className="text-body-sm tabular-nums text-muted-foreground">{detalle}</p>}
          </div>
        </div>
        <Progress value={avance} className="h-1" aria-label={detalle ? `${texto}: ${detalle}` : texto} />
        {muchasFotos && <p className="text-body-sm text-muted-foreground">Esta semana tiene muchas fotos; puede tardar un poco.</p>}
      </div>
    </div>
  )
}
