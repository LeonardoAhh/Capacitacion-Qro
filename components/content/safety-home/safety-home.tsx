"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { BadgeAlert, CalendarDays, Camera, ClipboardCheck, Hourglass, Plus, RotateCw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FilterBar, SINGLE_FILTER_OPERATORS, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { SectionNavLayout } from "@/components/ui/section-nav-layout"
import { useRole } from "@/lib/hooks/useRole"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { CompletionEvidenceDialog } from "./completion-evidence-dialog"
import { CompletionEvidenceViewer } from "./completion-evidence-viewer"
import { CreateFindingDialog } from "./create-finding-dialog"
import type { FindingPreview } from "./finding-constraints"
import { findingDueDate, isFindingOverdue, sortWeekKeysDesc } from "./finding-constraints"
import { FindingFloatingPanel } from "./finding-detail"
import { FindingList, FindingListSkeleton } from "./finding-list"
import { FindingRecord } from "./finding-record"
import { deleteFinding, loadFindings, setFindingStatus, updateFinding } from "./findings-data"
import { notify } from "@/lib/notify"
import { ImageExpansion } from "./image-expansion"
import { useWalkInbox } from "./use-walk-inbox"
import { WalkInbox } from "./walk-inbox"

function weekKeyOf(finding: Pick<FindingPreview, "year" | "week">): string {
  return `${finding.year}-${finding.week}`
}

/** Sin hallazgos: el botón Crear de la barra ya es la acción, aquí no se repite. */
function FindingEmptyState({ canEdit }: { canEdit: boolean }) {
  return (
    <EmptyState
      icon={<ClipboardCheck className="size-6 text-muted-foreground" aria-hidden="true" />}
      title="Sin hallazgos registrados."
      description={canEdit ? "Registra el primero con Crear." : "Aún no hay hallazgos publicados para esta semana."}
    />
  )
}

function leerSeccionPedida(): "fotos" | null {
  return new URLSearchParams(window.location.search).get("seccion") === "fotos" ? "fotos" : null
}

export function SafetyHome() {
  const { canManageSafety: canEdit } = useRole()
  const inbox = useWalkInbox(canEdit)
  // ?seccion=fotos (enlace desde Walk Capture en la PC) abre la bandeja; lo que se elija después manda.
  const pedida = useLecturaNavegador(leerSeccionPedida, null)
  const [elegida, setActiveTab] = useState<"hallazgos" | "fotos" | null>(null)
  const activeTab = elegida ?? pedida ?? "hallazgos"
  const [findingPreviews, setFindingPreviews] = useState<FindingPreview[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [expandedImage, setExpandedImage] = useState<FindingPreview | null>(null)
  const [expandedCompletion, setExpandedCompletion] = useState<FindingPreview | null>(null)
  const [expandedCompletionImage, setExpandedCompletionImage] = useState<{ src: string; evidences: string[]; alt: string } | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  // Ficha del hallazgo: toma el hallazgo de la lista para mostrar lo recién guardado.
  const [fichaId, setFichaId] = useState<string | null>(null)
  const [fichaOpen, setFichaOpen] = useState(false)
  // Hallazgo recién borrado: su fila muestra el aviso y cae (RemovedTableRow).
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [managingCompletion, setManagingCompletion] = useState<FindingPreview | null>(null)
  const populatedWeeks = useMemo(
    () => sortWeekKeysDesc([...new Set(findingPreviews.map(weekKeyOf))]),
    [findingPreviews],
  )
  const [selectedWeek, setSelectedWeek] = useState("")
  /** Solo vencidos, de todas las semanas: los atrasados casi nunca son de la semana actual. */
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const refreshFindings = useCallback(async (preferredWeek?: string, fallbackError = "No se pudieron cargar los hallazgos") => {
    try {
      const findings = await loadFindings()
      const weeks = sortWeekKeysDesc([...new Set(findings.map(weekKeyOf))])
      setFindingPreviews(findings)
      setSelectedWeek((current) => {
        if (preferredWeek && weeks.includes(preferredWeek)) return preferredWeek
        if (current && weeks.includes(current)) return current
        return weeks[0] ?? ""
      })
      setError("")
    } catch (err) {
      setError(describeSupabaseError(err, fallbackError))
    }
  }, [])

  useEffect(() => {
    let active = true
    loadFindings().then((findings) => {
      if (!active) return
      const weeks = sortWeekKeysDesc([...new Set(findings.map(weekKeyOf))])
      setFindingPreviews(findings)
      setSelectedWeek((current) => (current && weeks.includes(current) ? current : weeks[0] ?? ""))
      setError("")
    }).catch((err) => {
      if (active) setError(describeSupabaseError(err, "No se pudieron cargar los hallazgos"))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const overdueFindings = useMemo(
    () => findingPreviews
      .filter((finding) => isFindingOverdue(finding))
      .sort((a, b) => (findingDueDate(a) ?? "").localeCompare(findingDueDate(b) ?? "")),
    [findingPreviews],
  )
  const showingOverdue = onlyOverdue && overdueFindings.length > 0
  const filteredFindings = useMemo(
    () => showingOverdue ? overdueFindings : findingPreviews.filter((finding) => weekKeyOf(finding) === selectedWeek),
    [showingOverdue, overdueFindings, findingPreviews, selectedWeek],
  )
  const selectedIndex = filteredFindings.findIndex((finding) => finding.id === selectedId)
  const selectedFinding = selectedIndex >= 0 ? filteredFindings[selectedIndex] : null

  // Ficha del hallazgo (editar y borrar). El autoguardado actualiza la fila en su lugar.
  const saveFromFicha = async (updated: FindingPreview) => {
    try {
      await updateFinding(updated)
      setFindingPreviews((current) => current.map((item) => item.id === updated.id ? updated : item))
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar el hallazgo"))
      return false
    }
  }

  // Borrado desde la ficha: la ficha se cierra y la fila muestra "Hallazgo eliminado" y cae.
  const deleteFromFicha = async (finding: FindingPreview) => {
    try {
      await deleteFinding(finding)
      // Se marca aquí y no al cerrar: la ficha se cierra en el mismo instante con su onClose anterior.
      setRemovingId(finding.id)
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo borrar el hallazgo"))
      return false
    }
  }

  // Al terminar la animación, el hallazgo sale de la lista; si era el último de su semana, se pasa a la más reciente.
  const quitarHallazgo = (id: string) => {
    const remaining = findingPreviews.filter((item) => item.id !== id)
    const remainingWeeks = sortWeekKeysDesc([...new Set(remaining.map(weekKeyOf))])
    setFindingPreviews(remaining)
    setSelectedWeek(remainingWeeks.includes(selectedWeek) ? selectedWeek : remainingWeeks[0] ?? "")
    setRemovingId((current) => current === id ? null : current)
  }

  // Cerrar exige evidencia de cumplimiento (la acción solo se habilita con ella); reabrir vuelve a En seguimiento.
  const toggleClosed = async (finding: FindingPreview) => {
    const cerrar = finding.status !== "Cerrado"
    const confirmed = await notify.confirm({
      title: cerrar ? "Cerrar hallazgo" : "Reabrir hallazgo",
      description: cerrar
        ? `«${finding.title}» quedará cerrado con su evidencia de cumplimiento.`
        : `«${finding.title}» volverá a En seguimiento.`,
      confirmLabel: cerrar ? "Cerrar hallazgo" : "Reabrir",
      appearance: "minimal",
    })
    if (!confirmed) return
    try {
      await setFindingStatus(finding, cerrar ? "Cerrado" : "En seguimiento")
      notify.success(cerrar ? "Hallazgo cerrado" : "Hallazgo reabierto")
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo cambiar el estado del hallazgo"))
      return
    }
    await refreshFindings(undefined, "El estado se guardó, pero no se pudo actualizar la lista. Recarga la página.")
  }

  // El detalle es un modal: se cierra antes de abrir la imagen o la evidencia encima.
  const fromDetail = (action: (finding: FindingPreview) => void) => (finding: FindingPreview) => {
    setSelectedId(null)
    action(finding)
  }

  // Semana: filtro obligatorio (token fijo, solo cambia su valor), como Año y Mes en DNC y Plan Anual.
  const weekField: FilterFieldDef = {
    id: "semana",
    label: "Semana",
    icon: <CalendarDays aria-hidden="true" />,
    operators: [],
    options: populatedWeeks.map((key) => {
      const [year, week] = key.split("-")
      return { value: key, label: `${week} · ${year}` }
    }),
  }

  // Plazo: filtro opcional (+ Filtrar) con los vencidos de todas las semanas; mientras está activo, la semana no aplica.
  const plazoField: FilterFieldDef = {
    id: "plazo",
    label: "Plazo",
    icon: <Hourglass aria-hidden="true" />,
    operators: SINGLE_FILTER_OPERATORS,
    options: [{ value: "vencidos", label: `Vencidos (${overdueFindings.length})` }],
  }
  const findingFilters: Filter[] = [
    { id: "semana", field: "semana", operator: "is", values: [selectedWeek], locked: true, readOnly: showingOverdue },
    ...(showingOverdue ? [{ id: "plazo", field: "plazo", operator: "is", values: ["vencidos"] }] : []),
  ]

  const hallazgosToolbar = (
    /* Filtros a la izquierda (se acomodan en varias líneas) y Crear fijo arriba a la derecha. */
    <div className="flex items-start gap-2">
      {selectedWeek && (
        <FilterBar
          hideAdd={overdueFindings.length === 0 || showingOverdue}
          aria-label="Filtros de hallazgos"
          className="min-w-0 flex-1"
          fields={overdueFindings.length > 0 ? [weekField, plazoField] : [weekField]}
          value={findingFilters}
          onChange={(next) => {
            const week = next.find((filter) => filter.field === "semana")?.values[0]
            const overdue = next.some((filter) => filter.field === "plazo" && filter.values.includes("vencidos"))
            if (week && week !== selectedWeek) setSelectedWeek(week)
            if (overdue !== showingOverdue) setOnlyOverdue(overdue)
            setSelectedId(null)
          }}
        />
      )}
      {canEdit && (
        <Button type="button" size="sm" className="ml-auto shrink-0" onClick={() => setIsCreateOpen(true)}>
          <Plus aria-hidden="true" />Crear
        </Button>
      )}
    </div>
  )

  const hallazgosBody = (
      <>

        {error && (
          <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 [&>svg]:top-1/2 [&>svg]:-translate-y-1/2">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="min-w-0 flex-1">{error}</AlertDescription>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => {
                setLoading(true)
                void refreshFindings().finally(() => setLoading(false))
              }}
            >
              <RotateCw aria-hidden="true" />Reintentar
            </Button>
          </Alert>
        )}


        <div>
          {loading ? (
            <FindingListSkeleton />
          ) : filteredFindings.length > 0 ? (
            <>
              <FindingList
                findings={filteredFindings}
                selectedId={selectedFinding?.id ?? null}
                narrow={false}
                onSelect={(finding) => setSelectedId(finding.id)}
                canEdit={canEdit}
                onView={(finding) => { setFichaId(finding.id); setFichaOpen(true) }}
                removingId={removingId}
                onRemoved={quitarHallazgo}
                onManageCompletion={setManagingCompletion}
                onToggleClosed={toggleClosed}
              />
              {selectedFinding && (
                <FindingFloatingPanel
                  finding={selectedFinding}
                  navigation={{
                    index: selectedIndex + 1,
                    total: filteredFindings.length,
                    onPrevious: () => setSelectedId(filteredFindings[selectedIndex - 1]?.id ?? selectedId),
                    onNext: () => setSelectedId(filteredFindings[selectedIndex + 1]?.id ?? selectedId),
                  }}
                  onClose={() => setSelectedId(null)}
                  onExpand={fromDetail(setExpandedImage)}
                  onViewCompletion={fromDetail(setExpandedCompletion)}
                  onToggleClosed={canEdit ? toggleClosed : undefined}
                />
              )}
            </>
          ) : !error ? (
            <FindingEmptyState canEdit={canEdit} />
          ) : null}
        </div>

        {expandedImage && (
          <ImageExpansion
            src={expandedImage.src}
            alt={expandedImage.alt}
            ratio={16 / 9}
            evidences={expandedImage.evidences}
            thumbs={expandedImage.evidenceThumbs}
            onClose={() => setExpandedImage(null)}
          />
        )}
        {expandedCompletion && (
          <CompletionEvidenceViewer
            finding={expandedCompletion}
            onClose={() => setExpandedCompletion(null)}
            onOpenImage={(src, evidences) => {
              setExpandedCompletionImage({ src, evidences, alt: expandedCompletion.title })
              setExpandedCompletion(null)
            }}
          />
        )}
        {expandedCompletionImage && (
          <ImageExpansion
            src={expandedCompletionImage.src}
            alt={expandedCompletionImage.alt}
            ratio={16 / 9}
            evidences={expandedCompletionImage.evidences}
            label="Evidencias de cumplimiento"
            onClose={() => setExpandedCompletionImage(null)}
          />
        )}

        <FindingRecord
          finding={findingPreviews.find((item) => item.id === fichaId) ?? null}
          open={fichaOpen}
          onClose={() => setFichaOpen(false)}
          onSave={saveFromFicha}
          onDelete={deleteFromFicha}
          onPhotosChanged={() => refreshFindings(undefined, "Las fotografías se actualizaron, pero no se pudo recargar la lista.")}
        />

        {managingCompletion && (
          <CompletionEvidenceDialog
            key={managingCompletion.id}
            finding={managingCompletion}
            onClose={() => setManagingCompletion(null)}
            onSaved={() => refreshFindings(undefined, "La evidencia se guardó, pero no se pudo actualizar la lista. Recarga la página.")}
          />
        )}


        <CreateFindingDialog
          open={isCreateOpen}
          onOpenChange={setIsCreateOpen}
          onCreate={(week, year) =>
            refreshFindings(
              `${year}-${week}`,
              "El hallazgo se guardó, pero no se pudo actualizar la lista. Recarga la página.",
            )
          }
        />
      </>
  )

  // Quien gestiona Seguridad e Higiene también clasifica las fotos de Walk Capture.
  if (!canEdit) {
    return (
      <section className="flex flex-col gap-6">
        {hallazgosToolbar}
        {hallazgosBody}
      </section>
    )
  }
  return (
    <SectionNavLayout label="Apartados de Safe Walk" items={[
      { id: "hallazgos", label: "Hallazgos", icon: ClipboardCheck },
      { id: "fotos", label: "Fotos del recorrido", icon: Camera, count: inbox.capturas.length },
    ]} value={activeTab} onValueChange={setActiveTab}>
      {activeTab === "hallazgos" ? (
        <section className="flex flex-col gap-6">
          {hallazgosToolbar}
          {hallazgosBody}
        </section>
      ) : (
        <WalkInbox capturas={inbox.capturas} cargando={inbox.cargando} error={inbox.error} findings={findingPreviews} onReload={inbox.recargar}
          onFindingCreated={(week, year) => refreshFindings(`${year}-${week}`, "El hallazgo se guardó, pero no se pudo actualizar la lista. Recarga la página.")}
          onFindingClosed={() => refreshFindings(undefined, "El hallazgo se cerró, pero no se pudo actualizar la lista. Recarga la página.")} />
      )}
    </SectionNavLayout>
  )
}
