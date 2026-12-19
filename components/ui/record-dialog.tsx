"use client"

import { useEffect, useId, useState, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { ModalSize } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"

const NAV_BUTTON = "w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground focus-inset"

function isInteractiveInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable) return true
  return Boolean(target.closest('[role="combobox"], [role="listbox"], [role="menu"]'))
}

/** Paso entre registros de la lista sin cerrar el modal. */
export interface RecordDialogNavigation {
  /** Posición del registro abierto, desde 1. */
  index: number
  total: number
  onPrevious: () => void
  onNext: () => void
}

type RecordView = "detail" | "delete" | `section:${string}`

/** Profundidad de cada vista: entrar a una más profunda desliza desde la derecha; volver, desde la izquierda. */
const depthOf = (view: RecordView) => view === "detail" ? 0 : 1

export interface RecordDialogRemove {
  /** Pregunta corta de la confirmación, p. ej. "¿Dar de baja al empleado?"; el nombre va en la descripción. */
  title: string
  description: ReactNode
  /** Texto del botón en el pie del detalle (por defecto "Eliminar"). */
  label?: string
  /** Ícono del botón en el pie del detalle (por defecto Trash2). */
  icon?: ReactNode
  /** Texto del botón destructivo en la confirmación (por defecto `label` o "Eliminar"). */
  confirmLabel?: string
  /** Texto que hay que escribir para habilitar el borrado (p. ej. "ELIMINAR" o "BAJA"). */
  confirmText?: string
  /** Borra; devuelve false si falló (quien llama avisa el error) y el modal se queda en la confirmación. */
  onConfirm: () => Promise<boolean>
}

/** Apartado secundario: se abre con un botón en el pie del detalle y entra deslizándose a su propia vista. */
export interface RecordDialogSection {
  id: string
  /** Título de la vista (p. ej. "Seguimiento de ingreso"). */
  title: string
  /** Texto corto del botón en el pie (p. ej. "Seguimiento"); por defecto, el título. */
  label?: string
  icon?: ReactNode
  content: ReactNode
  /** Acción principal opcional en el pie de la subvista junto a "Atrás" (p. ej. Imprimir). */
  action?: {
    label: string
    icon?: ReactNode
    onClick: () => void
    disabled?: boolean
    loading?: boolean
  }
  /** Oculta el estado de autoguardado en el encabezado de esta subvista. */
  hideStatus?: boolean
}

export interface RecordDialogProps {
  open: boolean
  onClose: () => void
  /** Nombre del registro: título del detalle. */
  title: string
  size?: ModalSize
  /** Detalle editable: campos que se guardan solos. Con él, el modal abre directo aquí. */
  detail?: ReactNode
  /** Vista de solo lectura para quien no puede editar (sin `detail`). */
  preview?: ReactNode
  /**
   * Apartados de la vista de solo lectura. Quien edita los ve también, junto a `sections`
   * (si comparten id, gana el de `sections`).
   */
  previewSections?: RecordDialogSection[]
  /** Estado del autoguardado junto al título (p. ej. SaveStatus); también en las secciones. */
  status?: ReactNode
  /** Apartados secundarios: filas bajo el detalle que entran a su propia vista. */
  sections?: RecordDialogSection[]
  /** Navegación ‹ › en el encabezado del detalle para pasar entre registros sin cerrar. */
  navigation?: RecordDialogNavigation
  remove?: RecordDialogRemove
  /** En la ficha junto a la lista (FichaLateral) en lugar del modal. */
  enFicha?: boolean
}

/**
 * Un solo modal para ver, editar y borrar un registro. Quien puede editar entra directo a los campos
 * (sin vista previa ni botón Editar); quien no, ve `preview`. Los apartados secundarios y borrar entran deslizándose a su propia
 * vista dentro del mismo modal; el alto se ajusta solo. Al borrar, el modal se cierra y quien lo usa
 * anima la salida del registro en su lista. Con movimiento reducido, las vistas cambian sin desplazarse.
 */
export function RecordDialog({ open, onClose, title, size = "md", detail, preview, previewSections = [], status, sections = [], navigation, remove, enFicha = false }: RecordDialogProps) {
  const confirmId = useId()
  const [view, setView] = useState<RecordView>("detail")
  const [direction, setDirection] = useState(1)
  const [busy, setBusy] = useState(false)
  const [typed, setTyped] = useState("")

  // Cada apertura empieza en el detalle.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setView("detail")
      setTyped("")
      setBusy(false)
    }
  }

  const go = (next: RecordView) => {
    setDirection(depthOf(next) >= depthOf(view) ? 1 : -1)
    setView(next)
  }

  const canEdit = detail !== undefined && detail !== null
  const previewing = Boolean(preview) && !canEdit
  // Quien edita ve sus apartados y también los de solo lectura que no tienen versión editable.
  const visibleSections = previewing ? previewSections
    : [...sections, ...previewSections.filter(item => !sections.some(propio => propio.id === item.id))]

  const section = view.startsWith("section:") ? visibleSections.find(item => `section:${item.id}` === view) : undefined
  const headerTitle = section ? section.title : view === "delete" && remove ? remove.title : title

  const close = () => { if (!busy) onClose() }

  const confirmRemove = async () => {
    if (!remove || busy) return
    setBusy(true)
    const deleted = await remove.onConfirm().catch(() => false)
    setBusy(false)
    if (deleted) onClose()
  }

  const confirmReady = !remove?.confirmText || typed.trim() === remove.confirmText
  const hasNavigation = Boolean(navigation && navigation.total > 1)

  useEffect(() => {
    if (!open || view !== "detail" || !hasNavigation || !navigation || busy) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isInteractiveInput(event.target)) return
      if (event.key === "ArrowLeft" && navigation.index > 1) {
        event.preventDefault()
        navigation.onPrevious()
      } else if (event.key === "ArrowRight" && navigation.index < navigation.total) {
        event.preventDefault()
        navigation.onNext()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, view, hasNavigation, navigation, busy])

  const headerAside = (
    <>
      {((view === "detail" && !previewing) || (section && !section.hideStatus && !previewing)) && status}
      {view === "detail" && hasNavigation && navigation && (
        <nav aria-label="Cambiar de registro" className="flex shrink-0 items-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={NAV_BUTTON}
            aria-label="Anterior"
            disabled={navigation.index <= 1 || busy}
            onClick={navigation.onPrevious}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={NAV_BUTTON}
            aria-label="Siguiente"
            disabled={navigation.index >= navigation.total || busy}
            onClick={navigation.onNext}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
          <span aria-hidden="true" className="ml-1 h-4 w-px bg-border" />
        </nav>
      )}
    </>
  )

  const contenido = (
    <>
      <ModalViews view={previewing && view === "detail" ? "preview" : view} direction={direction} focusOnEnter={view !== "detail"}>
        {view === "detail" && (previewing ? preview : detail)}
        {section?.content}
        {view === "delete" && remove && (
          <div className="space-y-4">
            <div className="text-body-md text-muted-foreground">{remove.description}</div>
            {remove.confirmText && (
              <Field label={<>Escribe <span className="rounded-md bg-muted px-1 font-medium text-foreground select-all">{remove.confirmText}</span> para confirmar</>}>
                <Input id={confirmId} value={typed} autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={busy}
                  maxLength={remove.confirmText.length}
                  onChange={event => setTyped(event.target.value.toUpperCase())} />
              </Field>
            )}
          </div>
        )}
      </ModalViews>

      {/* Toda la navegación vive en el pie: Eliminar a la izquierda, los apartados a la derecha. */}
      {view === "detail" && (remove || visibleSections.length > 0) && (
        <ModalFooter
          secondaryAction={remove ? { label: remove.label ?? "Eliminar", icon: remove.icon ?? <Trash2 aria-hidden="true" />, onClick: () => go("delete"), variant: "ghost", destructive: true } : undefined}
          actions={visibleSections.map(item => ({ label: item.label ?? item.title, icon: item.icon, onClick: () => go(`section:${item.id}`) }))}
        />
      )}
      {/* Las subvistas regresan igual que la confirmación de borrado: "Atrás" en el pie. */}
      {section && (
        <ModalFooter
          onCancel={() => go("detail")}
          cancelLabel="Atrás"
          cancelDisabled={section.action?.loading}
          onConfirm={section.action?.onClick}
          confirmLabel={section.action?.label}
          confirmIcon={section.action?.icon}
          confirmDisabled={section.action?.disabled}
          saving={section.action?.loading}
        />
      )}
      {view === "delete" && remove && (
        <ModalFooter
          onCancel={() => { setTyped(""); go("detail") }}
          cancelLabel="Atrás"
          onConfirm={() => void confirmRemove()}
          confirmLabel={remove.confirmLabel ?? remove.label ?? "Eliminar"}
          confirmVariant="destructive"
          confirmDisabled={!confirmReady || busy}
          saving={busy}
        />
      )}
    </>
  )

  if (enFicha) {
    return <FichaLateral open={open} titulo={headerTitle} aside={headerAside} onClose={close}>{contenido}</FichaLateral>
  }

  return (
    <ResponsiveShell open={open} onClose={close} size={size} title={title}>
      <ModalHeader title={headerTitle} aside={headerAside} onClose={close} />
      {contenido}
    </ResponsiveShell>
  )
}
