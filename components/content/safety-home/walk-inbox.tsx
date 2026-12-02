"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState } from "react"
import { AlertCircle, Check, CircleCheck, Maximize2, Plus, RotateCw, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { aISO, formatFechaCorta, hoyISO } from "@/lib/fechas"
import { descartarCapturas, marcarCapturasUsadas, type CapturaBandeja } from "@/lib/recorrido/bandeja"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cn } from "@/lib/utils"
import { CloseFindingDialog } from "./close-finding-dialog"
import { CreateFindingDialog, type FindingFromCaptures } from "./create-finding-dialog"
import { MAX_FINDING_DESCRIPTION_LENGTH, MAX_FINDING_IMAGES, type FindingPreview } from "./finding-constraints"
import { ImageExpansion } from "./image-expansion"

const HORA = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit" })
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

interface GrupoArea {
  area: string
  fotos: CapturaBandeja[]
}

interface GrupoDia {
  dia: string
  total: number
  areas: GrupoArea[]
}

/** Días completos entre una fecha y hoy (para el aviso de la foto más antigua). */
function diasDesde(iso: string): number {
  const dia = new Date(`${aISO(new Date(iso))}T00:00:00`)
  const hoy = new Date(`${hoyISO()}T00:00:00`)
  return Math.round((hoy.getTime() - dia.getTime()) / 86_400_000)
}

/** Agrupa por día (local, del más reciente al más antiguo) y dentro de cada día por área. */
function porDiaYArea(capturas: CapturaBandeja[]): GrupoDia[] {
  const dias = new Map<string, Map<string, CapturaBandeja[]>>()
  for (const captura of capturas) {
    const dia = aISO(new Date(captura.tomadaEn))
    let porArea = dias.get(dia)
    if (!porArea) {
      porArea = new Map<string, CapturaBandeja[]>()
      dias.set(dia, porArea)
    }
    const lista = porArea.get(captura.area)
    if (lista) lista.push(captura)
    else porArea.set(captura.area, [captura])
  }
  return [...dias.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dia, porArea]) => {
      const areas = [...porArea.entries()].map(([area, fotos]) => ({ area, fotos }))
      const total = areas.reduce((acc, item) => acc + item.fotos.length, 0)
      return { dia, total, areas }
    })
}

/** Área que más se repite en la selección (la de la primera foto si empatan). */
function areaDominante(seleccion: CapturaBandeja[]): string {
  const conteo = new Map<string, number>()
  for (const captura of seleccion) conteo.set(captura.area, (conteo.get(captura.area) ?? 0) + 1)
  return [...conteo.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""
}

/**
 * Fotos del recorrido (PC): bandeja compartida del equipo agrupada por día y área. Se eligen
 * de 1 a 6 fotos (manualmente o por grupo) para crear un hallazgo en 1 paso, cerrar uno abierto
 * con ellas como evidencia de cumplimiento, o descartarlas.
 */
export function WalkInbox({ capturas, cargando, error, findings, onReload, onFindingCreated, onFindingClosed }: {
  capturas: CapturaBandeja[]
  cargando: boolean
  error: string | null
  /** Hallazgos cargados; el cierre ofrece los que no están cerrados. */
  findings: FindingPreview[]
  onReload: () => Promise<void>
  /** Para recargar la lista de hallazgos en la semana del nuevo. */
  onFindingCreated: (week: number, year: number) => Promise<void>
  onFindingClosed: () => Promise<void>
}) {
  const [seleccion, setSeleccion] = useState<string[]>([])
  const [creando, setCreando] = useState<FindingFromCaptures | null>(null)
  const [cerrando, setCerrando] = useState<{ fotos: CapturaBandeja[]; area: string } | null>(null)
  const [descartando, setDescartando] = useState(false)
  const [ampliada, setAmpliada] = useState<{ src: string; alt: string; evidences: string[]; thumbs: string[] } | null>(null)
  // Lo que ya no está en la bandeja (descartado o usado en otra PC) sale de la selección.
  const elegidas = capturas.filter(captura => seleccion.includes(captura.id))
  const excede = elegidas.length > MAX_FINDING_IMAGES

  const alternar = (id: string) =>
    setSeleccion(actual => actual.includes(id) ? actual.filter(item => item !== id) : [...actual, id])

  const alternarGrupo = (fotos: CapturaBandeja[]) => {
    const ids = fotos.map(foto => foto.id)
    setSeleccion(actual => {
      const todasElegidas = ids.every(id => actual.includes(id))
      if (todasElegidas) return actual.filter(id => !ids.includes(id))
      const faltantes = ids.filter(id => !actual.includes(id))
      return [...actual, ...faltantes]
    })
  }

  const crear = (fotos: CapturaBandeja[]) => {
    const ordenadas = [...fotos].sort((a, b) => a.tomadaEn.localeCompare(b.tomadaEn))
    const notas = [...new Set(ordenadas.map(captura => captura.nota.trim()).filter(Boolean))]
    setCreando({
      area: areaDominante(ordenadas),
      // La fecha del hallazgo es el día de la primera foto.
      dateIso: aISO(new Date(ordenadas[0].tomadaEn)),
      note: notas.join("\n").slice(0, MAX_FINDING_DESCRIPTION_LENGTH),
      photos: ordenadas.map(captura => ({ id: captura.id, path: captura.ruta, url: captura.miniatura })),
    })
  }

  const descartar = async () => {
    const confirmado = await notify.confirm({
      title: "Descartar fotos",
      description: `Se borrarán ${plural(elegidas.length, "foto", "fotos")} de la bandeja. No se pueden recuperar.`,
      confirmLabel: "Descartar",
      tone: "destructive",
      appearance: "minimal",
    })
    if (!confirmado) return
    setDescartando(true)
    try {
      await descartarCapturas(elegidas.map(captura => captura.id))
      setSeleccion([])
      notify.success(elegidas.length === 1 ? "Foto descartada" : "Fotos descartadas")
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudieron descartar las fotos"))
    } finally {
      setDescartando(false)
      await onReload()
    }
  }

  if (cargando) return <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6" aria-label="Cargando fotos del recorrido">
    {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-xl" />)}
  </div>

  if (error) return <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 [&>svg]:top-1/2 [&>svg]:-translate-y-1/2">
    <AlertCircle className="size-4" aria-hidden="true" />
    <AlertDescription className="min-w-0 flex-1">{error}</AlertDescription>
    <Button type="button" variant="outline" size="sm" onClick={() => void onReload()}><RotateCw aria-hidden="true" />Reintentar</Button>
  </Alert>

  if (capturas.length === 0) return <p className="rounded-xl border border-dashed p-(--card-padding) text-center text-body-md text-muted-foreground">
    No hay fotos por clasificar. Las fotos de Walk Capture aparecen aquí al subirse.
  </p>

  const masAntigua = diasDesde(capturas[capturas.length - 1].tomadaEn)
  const grupos = porDiaYArea(capturas)

  return <section aria-label="Fotos del recorrido" className="space-y-6 dense:space-y-4">
    {/* Fija al bajar por la bandeja. Su relleno da fondo cuando queda sobre las fotos; -mt y mb lo
        compensan para conservar el mismo ritmo que space-y (24px, 16px en compacto), sin línea extra. */}
    <div className="sticky top-0 z-10 -mt-2 mb-4 flex flex-col gap-3 bg-background py-2 dense:mb-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:min-w-0 sm:flex-1">
        <p className="text-body-md text-muted-foreground" aria-live="polite">
          {elegidas.length
            ? <><span className="text-label-sm text-foreground tabular-nums">{plural(elegidas.length, "foto elegida", "fotos elegidas")}</span>
                {excede && <span className="text-destructive"> · máximo {MAX_FINDING_IMAGES} por hallazgo</span>}</>
            : <><span className="text-label-sm text-foreground tabular-nums">{plural(capturas.length, "foto sin clasificar", "fotos sin clasificar")}</span>
                {masAntigua > 0 && <> · la más antigua es de hace {plural(masAntigua, "día", "días")}</>}</>}
        </p>
        {elegidas.length > 0 && (
          <Button type="button" variant="ghost" size="xs" className="text-muted-foreground" onClick={() => setSeleccion([])}>
            Limpiar
          </Button>
        )}
      </div>
      {/* En pantalla angosta, Crear ocupa una fila y las otras dos se reparten la siguiente. */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Button type="button" variant="outline" size="sm" disabled={!elegidas.length || descartando} loading={descartando}
          onClick={() => void descartar()}>
          <Trash2 aria-hidden="true" />Descartar
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={!elegidas.length || excede}
          onClick={() => setCerrando({ fotos: [...elegidas].sort((a, b) => a.tomadaEn.localeCompare(b.tomadaEn)), area: areaDominante(elegidas) })}>
          <CircleCheck aria-hidden="true" />Cerrar hallazgo
        </Button>
        <Button type="button" size="sm" className="order-first col-span-2 sm:order-none" disabled={!elegidas.length || excede} onClick={() => crear(elegidas)}>
          <Plus aria-hidden="true" />Crear hallazgo
        </Button>
      </div>
    </div>

    {grupos.map(({ dia, total, areas }) => <section key={dia} aria-labelledby={`recorrido-${dia}`} className="space-y-4">
      <h2 id={`recorrido-${dia}`} className="text-label-sm text-foreground">
        {formatFechaCorta(dia)} <span className="tabular-nums text-muted-foreground">· {plural(total, "foto", "fotos")}</span>
      </h2>

      {areas.map(({ area, fotos }) => {
        const todasElegidas = fotos.every(foto => seleccion.includes(foto.id))
        const urlsGrupo = fotos.map(foto => foto.url)
        const miniaturasGrupo = fotos.map(foto => foto.miniatura)
        return <div key={`${dia}-${area}`} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h3 className="text-eyebrow uppercase text-muted-foreground">
              {area} <span className="tabular-nums">· {fotos.length}</span>
            </h3>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="xs" className="text-muted-foreground" onClick={() => alternarGrupo(fotos)}>
                {todasElegidas ? "Quitar grupo" : "Elegir grupo"}
              </Button>
              {/* Lo usual es un hallazgo por área: crearlo con el grupo sin elegir foto por foto. */}
              {fotos.length <= MAX_FINDING_IMAGES ? (
                <Button type="button" variant="ghost" size="xs" onClick={() => crear(fotos)}>
                  <Plus aria-hidden="true" />Crear hallazgo
                </Button>
              ) : (
                <span className="px-2 text-body-sm text-muted-foreground">Elige hasta {MAX_FINDING_IMAGES} por hallazgo</span>
              )}
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {fotos.map(captura => {
              const elegida = seleccion.includes(captura.id)
              const hora = HORA.format(new Date(captura.tomadaEn))
              const etiqueta = `Foto de ${nombrePropio(captura.area)}, ${hora}${captura.tomadaPor ? `, de ${captura.tomadaPor}` : ""}`
              return <li key={captura.id} className="group relative min-w-0">
                <Card asChild interactive className={cn("relative block w-full cursor-pointer overflow-hidden text-left",
                  elegida ? "border-primary" : "hover:border-foreground/20")}>
                <button type="button" aria-pressed={elegida} onClick={() => alternar(captura.id)}
                  aria-label={etiqueta}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal de Storage */}
                  <img src={captura.miniatura} alt="" loading="lazy" width={240} height={240} className="aspect-square w-full bg-muted object-cover" />
                  {/* Marca de elegida: cuadro primario de 6px de radio, como los controles; sin fondo blanco detrás. */}
                  {elegida && <span aria-hidden="true" className="absolute right-2 top-2 grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
                    <Check className="size-4" />
                  </span>}
                  {captura.nota && (
                    <span className="line-clamp-2 px-2 pt-1.5 text-body-sm text-foreground">{captura.nota}</span>
                  )}
                  <span className={cn("block truncate px-2 text-body-sm tabular-nums text-muted-foreground", captura.nota ? "pb-1.5 pt-0.5" : "py-1.5")}>
                    {hora}{captura.tomadaPor && ` · ${captura.tomadaPor}`}
                  </span>
                </button>
                </Card>
                <button
                  type="button"
                  aria-label={`Ampliar ${etiqueta}`}
                  title="Ver en grande"
                  onClick={() => setAmpliada({ src: captura.url, alt: etiqueta, evidences: urlsGrupo, thumbs: miniaturasGrupo })}
                  className="touch-target absolute left-1.5 top-1.5 grid size-7 cursor-pointer place-items-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-accent motion-reduce:transition-none"
                >
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            })}
          </ul>
        </div>
      })}
    </section>)}

    {ampliada && (
      <ImageExpansion
        src={ampliada.src}
        alt={ampliada.alt}
        ratio={4 / 3}
        evidences={ampliada.evidences}
        thumbs={ampliada.thumbs}
        label="Fotos del recorrido"
        onClose={() => setAmpliada(null)}
      />
    )}

    {cerrando && <CloseFindingDialog fotos={cerrando.fotos} area={cerrando.area} findings={findings}
      onClose={() => setCerrando(null)}
      onClosed={async () => {
        setSeleccion([])
        await Promise.all([onReload(), onFindingClosed()])
      }} />}

    {creando && <CreateFindingDialog key={creando.photos.map(photo => photo.id).join()} open fromCaptures={creando}
      onOpenChange={open => { if (!open) setCreando(null) }}
      onCreate={async (week, year, findingId) => {
        const usadas = creando.photos.map(photo => photo.id)
        await marcarCapturasUsadas(usadas, findingId)
        // Solo salen las fotos usadas: lo demás que estaba elegido sigue elegido.
        setSeleccion(actual => actual.filter(id => !usadas.includes(id)))
        notify.success("Hallazgo creado")
        await Promise.all([onReload(), onFindingCreated(week, year)])
      }} />}
  </section>
}
