"use client"

import { useMemo, useState } from "react"
import { CalendarDays } from "lucide-react"
import { CardContent } from "@/components/ui/card"
import { ExpandablePanel, PanelHeader, PanelPager, PanelStats, panelBodyClass } from "@/components/dashboard-panel"
import { isoWeek } from "@/components/content/safety-home/finding-constraints"
import type { FindingSummary } from "@/components/content/safety-home/findings-data"
import { formatFechaCorta, hoyISO, textoAISO } from "@/lib/fechas"
import { MESES } from "@/lib/plan-anual"
import type { CapturaResumen } from "@/lib/recorrido/bandeja"
import { cn } from "@/lib/utils"

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const
const DIA_LARGO = new Intl.DateTimeFormat("es-MX", { weekday: "long" })
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

interface ResumenDia {
  fecha: string
  hallazgos: number
  fotosPendientes: number
  fotosUsadas: number
  areas: string[]
}

/** Cruza hallazgos y fotos de /recorrido por día local (AAAA-MM-DD). */
function resumirPorDia(hallazgos: readonly FindingSummary[], capturas: readonly CapturaResumen[]): Map<string, ResumenDia> {
  const mapa = new Map<string, { hallazgos: number; fotosPendientes: number; fotosUsadas: number; areas: Set<string> }>()
  const obtener = (fecha: string) => {
    let actual = mapa.get(fecha)
    if (!actual) {
      actual = { hallazgos: 0, fotosPendientes: 0, fotosUsadas: 0, areas: new Set<string>() }
      mapa.set(fecha, actual)
    }
    return actual
  }

  for (const hallazgo of hallazgos) {
    const fecha = textoAISO(hallazgo.date)
    if (!fecha) continue
    const dia = obtener(fecha)
    dia.hallazgos++
    if (hallazgo.area) dia.areas.add(hallazgo.area)
  }

  for (const captura of capturas) {
    if (!captura.fecha) continue
    const dia = obtener(captura.fecha)
    if (captura.estado === "pendiente") dia.fotosPendientes++
    else dia.fotosUsadas++
    if (captura.area) dia.areas.add(captura.area)
  }

  const resultado = new Map<string, ResumenDia>()
  for (const [fecha, datos] of mapa) {
    resultado.set(fecha, {
      fecha,
      hallazgos: datos.hallazgos,
      fotosPendientes: datos.fotosPendientes,
      fotosUsadas: datos.fotosUsadas,
      areas: [...datos.areas].sort((a, b) => a.localeCompare(b, "es-MX")),
    })
  }
  return resultado
}

function sumarMes(mes: string, delta: number): string {
  const [anio, m] = mes.split("-").map(Number)
  const fecha = new Date(anio, m - 1 + delta, 1)
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`
}

function etiquetaMes(mes: string): string {
  const [anio, m] = mes.split("-").map(Number)
  return `${MESES[m - 1] ?? ""} ${anio}`
}

function diasDelMes(mes: string): { vaciosInicio: number; fechas: string[]; semanasTotales: number } {
  const [anio, m] = mes.split("-").map(Number)
  const primero = new Date(anio, m - 1, 1)
  const totalDias = new Date(anio, m, 0).getDate()
  // Lunes = 0 ... Domingo = 6
  const vaciosInicio = (primero.getDay() + 6) % 7
  const fechas: string[] = []
  const semanas = new Set<string>()
  for (let d = 1; d <= totalDias; d++) {
    const iso = `${anio}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    fechas.push(iso)
    semanas.add(`${iso.slice(0, 4)}-${isoWeek(iso)}`)
  }
  return { vaciosInicio, fechas, semanasTotales: semanas.size }
}

function nombreDiaSemana(iso: string): string {
  const raw = DIA_LARGO.format(new Date(`${iso}T12:00:00`))
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

/** Calendario mensual de días con recorrido (cruzando hallazgos y fotos de /recorrido). */
export function RecorridosCalendarPanel({ hallazgos, capturas }: {
  hallazgos: readonly FindingSummary[]
  capturas: readonly CapturaResumen[]
}) {
  const hoy = hoyISO()
  const mesActual = hoy.slice(0, 7)
  const porDia = useMemo(() => resumirPorDia(hallazgos, capturas), [hallazgos, capturas])

  // Mes más antiguo con actividad (o al menos 12 meses atrás para poder navegar).
  const mesMinimo = useMemo(() => {
    const limiteBase = sumarMes(mesActual, -11)
    let menor = limiteBase
    for (const fecha of porDia.keys()) {
      const m = fecha.slice(0, 7)
      if (m < menor) menor = m
    }
    return menor
  }, [porDia, mesActual])

  const [mes, setMes] = useState(mesActual)
  const [diaElegido, setDiaElegido] = useState<string | null>(null)

  const { vaciosInicio, fechas, semanasTotales } = useMemo(() => diasDelMes(mes), [mes])

  const diasActivosMes = useMemo(
    () => fechas.map(fecha => porDia.get(fecha)).filter((item): item is ResumenDia => Boolean(item)),
    [fechas, porDia],
  )

  const semanasCubiertas = useMemo(
    () => new Set(diasActivosMes.map(dia => `${dia.fecha.slice(0, 4)}-${isoWeek(dia.fecha)}`)).size,
    [diasActivosMes],
  )

  const totalHallazgosMes = useMemo(
    () => diasActivosMes.reduce((sum, dia) => sum + dia.hallazgos, 0),
    [diasActivosMes],
  )

  // Si el usuario no eligió un día de este mes, muestra el día con recorrido más reciente del mes.
  const diaActivo = useMemo(() => {
    if (diaElegido && diaElegido.startsWith(`${mes}-`) && porDia.has(diaElegido)) {
      return porDia.get(diaElegido) ?? null
    }
    return diasActivosMes[diasActivosMes.length - 1] ?? null
  }, [diaElegido, mes, porDia, diasActivosMes])

  const puedeAnterior = mes > mesMinimo
  const puedeSiguiente = mes < mesActual

  const cambiarMes = (delta: number) => {
    setMes(actual => sumarMes(actual, delta))
    setDiaElegido(null)
  }

  return (
    <ExpandablePanel label="Calendario de recorridos">
      {({ expanded, expandButton }) => (
        <>
          <PanelHeader actions={<>
            <PanelPager
              label="Mes"
              previousLabel={puedeAnterior ? `Mes anterior: ${etiquetaMes(sumarMes(mes, -1))}` : "Sin mes anterior"}
              nextLabel={puedeSiguiente ? `Mes siguiente: ${etiquetaMes(sumarMes(mes, 1))}` : "Mes actual"}
              onPrevious={puedeAnterior ? () => cambiarMes(-1) : undefined}
              onNext={puedeSiguiente ? () => cambiarMes(1) : undefined}
            >
              {etiquetaMes(mes)}
            </PanelPager>
            {expandButton}
          </>}>
            <PanelStats items={[
              { label: "Días con recorrido", value: diasActivosMes.length },
              { label: "Semanas cubiertas", value: `${semanasCubiertas} de ${semanasTotales}` },
              { label: "Hallazgos", value: totalHallazgosMes },
            ]} />
          </PanelHeader>

          <CardContent className={cn(panelBodyClass(expanded), "space-y-4")}>
            <div role="grid" aria-label={`Recorridos de ${etiquetaMes(mes)}`} className="space-y-1.5">
              <div role="row" className="grid grid-cols-7 gap-1.5">
                {DIAS_SEMANA.map(dia => (
                  <div key={dia} role="columnheader" className="py-1 text-center text-eyebrow uppercase text-muted-foreground">
                    {dia}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: vaciosInicio }, (_, i) => (
                  <span key={`vacio-${i}`} aria-hidden="true" className="min-h-11 sm:min-h-14" />
                ))}

                {fechas.map(fecha => {
                  const numero = Number(fecha.slice(8, 10))
                  const info = porDia.get(fecha)
                  const esHoy = fecha === hoy
                  const esFuturo = fecha > hoy
                  const seleccionado = diaActivo?.fecha === fecha

                  if (!info) {
                    return (
                      <div
                        key={fecha}
                        aria-label={`${formatFechaCorta(fecha)}, sin recorrido`}
                        className={cn(
                          "flex min-h-11 flex-col items-center justify-center rounded-md border text-body-sm tabular-nums sm:min-h-14",
                          esHoy
                            ? "border-border bg-muted/60 font-medium text-foreground"
                            : "border-transparent text-muted-foreground",
                          esFuturo && "opacity-50",
                        )}
                      >
                        <span>{numero}</span>
                      </div>
                    )
                  }

                  const totalEventos = info.hallazgos + info.fotosPendientes
                  const resumenAria = [
                    formatFechaCorta(fecha),
                    info.hallazgos > 0 ? plural(info.hallazgos, "hallazgo", "hallazgos") : null,
                    info.fotosPendientes > 0 ? plural(info.fotosPendientes, "foto sin clasificar", "fotos sin clasificar") : null,
                    info.hallazgos === 0 && info.fotosPendientes === 0 ? "recorrido registrado" : null,
                  ].filter(Boolean).join(", ")

                  return (
                    <button
                      key={fecha}
                      type="button"
                      aria-pressed={seleccionado}
                      aria-label={resumenAria}
                      onClick={() => setDiaElegido(fecha)}
                      className={cn(
                        "flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border transition-colors sm:min-h-14 motion-reduce:transition-none",
                        seleccionado
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-primary/40 bg-primary/10 text-foreground hover:border-primary hover:bg-primary/15",
                      )}
                    >
                      <span className="text-label-sm tabular-nums leading-none">{numero}</span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "text-body-sm tabular-nums leading-none",
                          seleccionado ? "text-primary-foreground/90" : "text-muted-foreground",
                        )}
                      >
                        {totalEventos > 0 ? totalEventos : info.fotosUsadas}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-body-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm border border-primary/50 bg-primary/20" />
                Día con recorrido
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm border border-border bg-muted/60" />
                Hoy
              </span>
            </div>

            <div className="border-t border-border pt-4">
              {diaActivo ? (
                <div className="space-y-2" aria-live="polite">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-label-sm text-foreground">
                      {nombreDiaSemana(diaActivo.fecha)} {formatFechaCorta(diaActivo.fecha)}
                    </p>
                    <p className="text-body-sm tabular-nums text-muted-foreground">
                      {[
                        diaActivo.hallazgos > 0 ? plural(diaActivo.hallazgos, "hallazgo", "hallazgos") : null,
                        diaActivo.fotosPendientes > 0 ? plural(diaActivo.fotosPendientes, "foto sin clasificar", "fotos sin clasificar") : null,
                        diaActivo.hallazgos === 0 && diaActivo.fotosPendientes === 0 && diaActivo.fotosUsadas > 0
                          ? plural(diaActivo.fotosUsadas, "foto de recorrido", "fotos de recorrido")
                          : null,
                      ].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {diaActivo.areas.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5" aria-label="Áreas recorridas">
                      {diaActivo.areas.map(area => (
                        <li key={area} className="rounded-md border border-border bg-card px-2 py-0.5 text-body-sm text-foreground">
                          {area}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-body-sm text-muted-foreground">
                  <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                  <span>Sin recorridos registrados en {etiquetaMes(mes).toLocaleLowerCase("es-MX")}.</span>
                </div>
              )}
            </div>
          </CardContent>
        </>
      )}
    </ExpandablePanel>
  )
}
