"use client"

import { useState } from "react"
import { BadgeCheck, ChevronDown, Clock3, SquarePen } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Field } from "@/components/ui/field"
import { Progress } from "@/components/ui/progress"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SectionTitle } from "@/components/ui/section-title"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { formatFechaTabla, hoyISO } from "@/lib/fechas"
import {
  ETAPAS_CORTE,
  ETIQUETA_BLOQUE,
  ETIQUETA_ETAPA,
  calcularAvanceEtapa,
  cumpleMeta,
  metaParaEtapa,
  permisoDeProceso,
  type EtapaActual,
  type EtapaCorte,
  type IluoCorte,
  type IluoEvaluacion,
  type IluoProceso,
} from "@/lib/reclutamiento/perfil"

export function PlanEtapasVista({
  procesos,
  evaluaciones,
  cortes,
  etapaActual,
  esCoordinador,
  onAbrirProceso,
  onGuardarCorte,
}: {
  procesos: readonly IluoProceso[]
  evaluaciones: ReadonlyMap<string, IluoEvaluacion>
  cortes: ReadonlyMap<EtapaCorte, IluoCorte>
  etapaActual: EtapaActual
  esCoordinador: boolean
  onAbrirProceso: (proceso: IluoProceso) => void
  onGuardarCorte: (datos: {
    etapa: EtapaCorte
    completado: boolean
    fecha_revision: string | null
    porcentaje_avance: number | null
    acuerdos: string | null
  }) => Promise<void>
}) {
  const inicial: EtapaCorte = etapaActual === "consolidado" ? 90 : etapaActual
  const [etapa, setEtapa] = useState<EtapaCorte>(inicial)
  const [editando, setEditando] = useState(false)
  const [completado, setCompletado] = useState(false)
  const [fechaRevision, setFechaRevision] = useState(hoyISO())
  const [acuerdos, setAcuerdos] = useState("")
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verEnMeta, setVerEnMeta] = useState(false)

  const avance = calcularAvanceEtapa(procesos, evaluaciones, etapa)
  const corte = cortes.get(etapa) ?? null

  function abrirEdicionCorte() {
    setCompletado(corte?.completado ?? true)
    setFechaRevision(corte?.fecha_revision ?? hoyISO())
    setAcuerdos(corte?.acuerdos ?? "")
    setError(null)
    setEditando(true)
  }

  async function manejarGuardarCorte() {
    setGuardando(true)
    setError(null)
    try {
      await onGuardarCorte({
        etapa,
        completado,
        fecha_revision: fechaRevision || null,
        porcentaje_avance: avance.porcentaje,
        acuerdos: acuerdos || null,
      })
      setEditando(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el cierre de etapa")
    } finally {
      setGuardando(false)
    }
  }

  // Lo que falta por cerrar (o tiene una revisión pedida) va a la vista; lo que ya está en meta queda junto en una fila que se abre.
  const ordenados = [...procesos].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es"))
  const resuelto = (proceso: IluoProceso) => {
    const ev = evaluaciones.get(proceso.id)
    return !ev?.solicitud_revision && cumpleMeta(ev?.nivel, metaParaEtapa(proceso, etapa))
  }
  const pendientes = ordenados.filter(proceso => !resuelto(proceso))
  const logrados = ordenados.filter(resuelto)

  const fila = (proceso: IluoProceso) => {
    const ev = evaluaciones.get(proceso.id) ?? null
    const nivel = ev?.nivel ?? null
    const meta = metaParaEtapa(proceso, etapa)
    const logrado = cumpleMeta(nivel, meta)
    const permiso = permisoDeProceso(proceso, nivel)
    // El permiso sale del nivel: van juntos en una sola etiqueta.
    const nivelYPermiso = (
      <Badge variant={permiso.variant} size="sm">
        {nivel ? `${nivel} · ${permiso.etiqueta}` : permiso.etiqueta}
      </Badge>
    )
    return (
      <TableRow key={proceso.id} onClick={() => onAbrirProceso(proceso)} className="cursor-pointer">
        <TableCell>
          <span className="block font-medium text-foreground">{proceso.nombre}</span>
          <span className="block text-body-sm text-muted-foreground">
            {ETIQUETA_BLOQUE[proceso.bloque]}
            {ev?.solicitud_revision ? " · Revisión solicitada" : ""}
          </span>
          {/* En celular, meta y nivel bajo el nombre: el nombre conserva todo el ancho. */}
          <span className="mt-1 flex flex-wrap items-center gap-2 text-body-sm text-muted-foreground sm:hidden">
            {`Meta ${meta}`}
            {nivelYPermiso}
          </span>
        </TableCell>
        <TableCell className="hidden whitespace-nowrap font-medium text-foreground sm:table-cell">{meta}</TableCell>
        <TableCell className="hidden whitespace-nowrap sm:table-cell">{nivelYPermiso}</TableCell>
        <TableCell className="whitespace-nowrap">
          {logrado ? (
            <Badge variant="success" size="sm" icon={BadgeCheck}>En meta</Badge>
          ) : (
            <Badge variant="warning" size="sm" icon={Clock3}>Pendiente</Badge>
          )}
        </TableCell>
      </TableRow>
    )
  }

  return (
    <div className="space-y-4">
      <Tabs value={String(etapa)} onValueChange={v => setEtapa(Number(v) as EtapaCorte)}>
        <TabsList className="w-full sm:w-auto">
          {ETAPAS_CORTE.map(item => {
            const c = cortes.get(item)
            return (
              <TabsTrigger key={item} value={String(item)} className="flex-1 sm:flex-none">
                {ETIQUETA_ETAPA[item]}
                {c?.completado ? " · Cerrada" : ""}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>

      <Card className="overflow-hidden">
        <CardHeader divided>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <SectionTitle as="h3">Revisión formal: {ETIQUETA_ETAPA[etapa]}</SectionTitle>
                <Badge variant={corte?.completado ? "success" : "warning"} size="sm">
                  {corte?.completado ? "Evaluación registrada" : "Pendiente de cierre"}
                </Badge>
              </div>
              <p className="text-body-sm text-muted-foreground">
                {`${avance.cumplidos} de ${avance.total} procesos alcanzan la meta de esta etapa (${avance.porcentaje}%).`}
              </p>
            </div>
            {esCoordinador && (
              <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={abrirEdicionCorte}>
                <SquarePen aria-hidden="true" />
                {corte ? "Editar cierre" : "Registrar cierre"}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-(--card-padding)">
          <Progress value={avance.porcentaje} aria-label={`Avance de ${ETIQUETA_ETAPA[etapa]}: ${avance.porcentaje}%`} />
          {corte ? (
            <div className="space-y-1.5 text-body-md">
              {corte.fecha_revision && (
                <p className="text-body-sm text-muted-foreground">
                  Revisión realizada el {formatFechaTabla(corte.fecha_revision)}
                  {corte.porcentaje_avance !== null ? ` · Avance registrado: ${corte.porcentaje_avance}%` : ""}
                </p>
              )}
              {corte.acuerdos ? (
                <p className="whitespace-pre-line text-foreground">{corte.acuerdos}</p>
              ) : (
                <p className="text-body-sm text-muted-foreground">Sin acuerdos escritos en este corte.</p>
              )}
            </div>
          ) : (
            <p className="text-body-sm text-muted-foreground">
              {esCoordinador
                ? "Al cumplir el corte, registra la fecha y acuerdos de desarrollo para dejar constancia del avance."
                : "Cuando concluya esta etapa, el Coordinador registrará aquí el cierre y los acuerdos del siguiente periodo."}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader divided>
          <SectionTitle as="h3" count={pendientes.length}>
            Pendientes en {ETIQUETA_ETAPA[etapa]}
          </SectionTitle>
          <p className="text-body-sm text-muted-foreground">
            {esCoordinador
              ? "Abre un proceso para ver su detalle y calificar su nivel."
              : "Abre un proceso para ver su detalle o solicitar revisión."}
          </p>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Proceso</TableHead>
              <TableHead className="hidden w-20 sm:table-cell">Meta</TableHead>
              <TableHead className="hidden w-52 sm:table-cell">Nivel y permiso</TableHead>
              <TableHead className="w-28 sm:w-36">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ordenados.length === 0 ? (
              <TableEmptyRow colSpan={4}>Sin procesos activos. Agrega procesos desde el apartado Catálogo.</TableEmptyRow>
            ) : (
              <>
                {pendientes.length === 0 && (
                  <TableEmptyRow colSpan={4}>Todos los procesos están en meta en esta etapa.</TableEmptyRow>
                )}
                {pendientes.map(fila)}
                {logrados.length > 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="p-0">
                      <button type="button" aria-expanded={verEnMeta} onClick={() => setVerEnMeta(!verEnMeta)}
                        className="flex min-h-11 w-full items-center gap-2 px-(--card-padding) text-left text-label-sm text-muted-foreground transition-colors duration-(--motion-fast-duration) hover:bg-row-hover hover:text-foreground">
                        <ChevronDown aria-hidden="true" className={verEnMeta ? "size-4 rotate-180 transition-transform" : "size-4 transition-transform"} />
                        {verEnMeta ? "Ocultar" : "Ver"} {logrados.length === 1 ? "1 proceso en meta" : `${logrados.length} procesos en meta`}
                      </button>
                    </TableCell>
                  </TableRow>
                )}
                {verEnMeta && logrados.map(fila)}
              </>
            )}
          </TableBody>
        </Table>
      </Card>

      <ResponsiveShell open={editando} onClose={() => setEditando(false)} size="md" title={`Cierre ${ETIQUETA_ETAPA[etapa]}`}>
        <ModalHeader title={`Cierre: ${ETIQUETA_ETAPA[etapa]}`} kicker={`Avance actual: ${avance.porcentaje}% (${avance.cumplidos}/${avance.total})`} onClose={() => setEditando(false)} />
        <ModalBody className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
            <div>
              <p className="text-label-sm text-foreground">Marcar etapa como revisada</p>
              <p className="text-body-sm text-muted-foreground">Se guarda el porcentaje actual ({avance.porcentaje}%) como foto de este corte.</p>
            </div>
            <Switch checked={completado} onCheckedChange={setCompletado} aria-label="Marcar etapa como revisada" />
          </div>

          <Field label="Fecha de revisión">
            <DateTextInput value={fechaRevision} onValueChange={setFechaRevision} />
          </Field>

          <Field label="Comentarios y acuerdos del coordinador" hint="Fortalezas observadas, puntos por reforzar y enfoque para la siguiente etapa.">
            <Textarea
              rows={4}
              value={acuerdos}
              onChange={e => setAcuerdos(e.target.value)}
              placeholder="Acuerdos revisados con el analista"
            />
          </Field>

          <InlineError>{error}</InlineError>
        </ModalBody>
        <ModalFooter
          onCancel={() => setEditando(false)}
          confirmLabel="Guardar cierre"
          onConfirm={() => void manejarGuardarCorte()}
          saving={guardando}
        />
      </ResponsiveShell>
    </div>
  )
}
