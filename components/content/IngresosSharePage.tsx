"use client"

import { useEffect, useId, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SegmentControl, ShareFilters } from "@/components/content/IngresosShareControls"
import { IngresosSharePreview } from "@/components/content/IngresosSharePreview"
import { IngresosEmployeeSelectionDialog } from "@/components/content/IngresosEmployeeSelectionDialog"
import { usePendingEvals, type EmployeePending } from "@/lib/hooks/usePendingEvals"
import {
  aplicaAlTema, buildEmailMessage, COPY_RESET_DELAY_MS, countVencidas, downloadAsTxt,
  htmlATexto, nombreArchivo, TEMPLATE_OPTIONS, TODOS, TOPIC_OPTIONS,
  type ShareTopic, type TemplateType,
} from "@/lib/ingresos/share-messages"
import { notify } from "@/lib/notify"
import { SECTION_TITLE } from "@/components/ui/section-title"


/**
 * Compartir pendientes de nuevo ingreso: a la izquierda se arma el mensaje
 * (qué y para quién); a la derecha se revisa y se copia para enviarlo por correo.
 */
export function IngresosSharePage() {
  const { loading, deptGroups } = usePendingEvals()
  const [topic, setTopic] = useState<ShareTopic>("evals")
  const [template, setTemplate] = useState<TemplateType>("formal")
  const [filterDept, setFilterDept] = useState(TODOS)
  const [filterTurno, setFilterTurno] = useState(TODOS)
  const [urgencySort, setUrgencySort] = useState(false)
  // Por defecto solo lo que pide acción (vencidas y próximas); el resto, a pedido.
  const [incluirTodas, setIncluirTodas] = useState(false)
  // null: todos los que cumplen los filtros; Set: solo los elegidos a mano.
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [copied, setCopied] = useState(false)
  const templateId = useId()

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), COPY_RESET_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [copied])

  const departments = useMemo(() => deptGroups.map(group => group.departamento).sort((a, b) => a.localeCompare(b, "es")), [deptGroups])
  const turnos = useMemo(() => [...new Set(deptGroups.flatMap(group => group.items.flatMap(employee => employee.turno ? [employee.turno] : [])))]
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true })), [deptGroups])

  const filtered = useMemo<EmployeePending[]>(() => deptGroups
    .filter(group => filterDept === TODOS || group.departamento === filterDept)
    .flatMap(group => group.items)
    .filter(employee => (filterTurno === TODOS || employee.turno === filterTurno) && aplicaAlTema(employee, topic, incluirTodas)),
  [deptGroups, filterDept, filterTurno, topic, incluirTodas])

  const employees = useMemo(
    () => selectedIds ? filtered.filter(employee => selectedIds.has(employee.dbId)) : filtered,
    [filtered, selectedIds],
  )

  const messageOptions = useMemo(
    () => ({ employees, filterDept, filterTurno, template, topic, priorizar: urgencySort, incluirTodas }),
    [employees, filterDept, filterTurno, template, topic, urgencySort, incluirTodas],
  )
  const html = useMemo(() => buildEmailMessage(messageOptions), [messageOptions])
  const vencidas = useMemo(() => countVencidas(employees, topic), [employees, topic])

  function changeTopic(value: ShareTopic) {
    setTopic(value)
    setSelectedIds(null)
  }

  async function copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([htmlATexto(html)], { type: "text/plain" }),
      })])
      setCopied(true)
      notify.success("Mensaje copiado")
    } catch {
      notify.error("No se pudo copiar el mensaje")
    }
  }

  function download() {
    downloadAsTxt(htmlATexto(html), nombreArchivo(topic))
    notify.success("Archivo descargado")
  }

  return (
    <div className="flex min-w-0 items-start">
    {/* Columnas según el espacio que deja la ficha, no según la pantalla. */}
    <div className="@container min-w-0 flex-1">
    <div className="grid min-w-0 gap-6 dense:gap-4 @4xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <Card className="grid min-w-0 content-start gap-6 p-(--card-padding) dense:gap-4">
        <section aria-labelledby="share-mensaje" className="grid gap-4">
          <h2 id="share-mensaje" className={SECTION_TITLE}>Mensaje</h2>
          <SegmentControl label="Documento" value={topic} onValueChange={changeTopic} options={TOPIC_OPTIONS} />
          <Field label="Plantilla" id={templateId}>
            <Select value={template} onValueChange={value => setTemplate(value as TemplateType)}>
              <SelectTrigger id={templateId}><SelectValue /></SelectTrigger>
              <SelectContent>
                {TEMPLATE_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </section>

        <section aria-labelledby="share-destinatarios" className="grid gap-4 border-t border-border pt-6">
          <h2 id="share-destinatarios" className={SECTION_TITLE}>Destinatarios</h2>
          <ShareFilters
            departments={departments} turnos={turnos}
            filterDept={filterDept} onDeptChange={setFilterDept}
            filterTurno={filterTurno} onTurnoChange={setFilterTurno}
            urgencySort={urgencySort} onUrgencySortChange={setUrgencySort}
            incluirTodas={topic === "evals" ? incluirTodas : undefined} onIncluirTodasChange={setIncluirTodas} />
          <div className="flex min-h-(--control-height) flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-body-md text-foreground">
              {employees.length} de {filtered.length} empleados
            </p>
            <div className="ml-auto flex items-center gap-1">
              {selectedIds && (
                <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setSelectedIds(null)}>
                  Incluir a todos
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" disabled={loading || !filtered.length}
                onClick={() => setSelecting(true)}>
                Elegir empleados
              </Button>
            </div>
          </div>
        </section>
      </Card>

      {/* En escritorio la vista previa mide lo mismo que el formulario: el mensaje se desplaza dentro. */}
      <div className="relative min-w-0">
        <IngresosSharePreview
          loading={loading} html={html}
          employeeCount={employees.length} vencidasCount={vencidas}
          copied={copied} onCopy={() => void copy()} onDownload={download} />
      </div>

    </div>
    </div>
        <IngresosEmployeeSelectionDialog
          open={selecting}
          employees={filtered}
          selectedIds={selectedIds ?? new Set(filtered.map(employee => employee.dbId))}
          topic={topic}
          onClose={() => setSelecting(false)}
          onApply={ids => {
            // Elegir a todos equivale a no tener selección manual.
            setSelectedIds(ids.size === filtered.length ? null : ids)
            setSelecting(false)
          }} />
    </div>
  )
}
