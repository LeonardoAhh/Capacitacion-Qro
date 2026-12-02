"use client"

import { useId, useState, type ReactNode } from "react"
import { Trash2 } from "lucide-react"

import type { ModalSize } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"

type RecordView = "detail" | "delete" | `section:${string}`

/** Profundidad de cada vista: entrar a una más profunda desliza desde la derecha; volver, desde la izquierda. */
const depthOf = (view: RecordView) => view === "detail" ? 0 : 1

export interface RecordDialogRemove {
  /** Pregunta corta de la confirmación, p. ej. "¿Eliminar empleado?"; el nombre va en la descripción. */
  title: string
  description: ReactNode
  /** Texto que hay que escribir para habilitar el borrado (p. ej. "ELIMINAR"). */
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
}

export interface RecordDialogProps {
  open: boolean
  onClose: () => void
  /** Nombre del registro: título del detalle. */
  title: string
  size?: ModalSize
  /** Detalle del registro: campos editables que se guardan solos o datos de solo lectura. */
  detail: ReactNode
  /** Estado del autoguardado junto al título (p. ej. SaveStatus); también en las secciones. */
  status?: ReactNode
  /** Apartados secundarios: filas bajo el detalle que entran a su propia vista. */
  sections?: RecordDialogSection[]
  remove?: RecordDialogRemove
}

/**
 * Un solo modal para ver, editar y borrar un registro. El detalle se edita en sus propios campos
 * (sin vista de edición aparte). Los apartados secundarios y borrar entran deslizándose a su propia
 * vista dentro del mismo modal; el alto se ajusta solo. Al borrar, el modal se cierra y quien lo usa
 * anima la salida del registro en su lista. Con movimiento reducido, las vistas cambian sin desplazarse.
 */
export function RecordDialog({ open, onClose, title, size = "md", detail, status, sections = [], remove }: RecordDialogProps) {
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

  const section = view.startsWith("section:") ? sections.find(item => `section:${item.id}` === view) : undefined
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

  return (
    <ResponsiveShell open={open} onClose={close} size={size} title={title}>
      <ModalHeader
        title={headerTitle}
        aside={view === "detail" || section ? status : undefined}
        onClose={close}
      />

      <ModalViews view={view} direction={direction} focusOnEnter={view !== "detail"}>
        {view === "detail" && detail}
        {section?.content}
        {view === "delete" && remove && (
          <div className="space-y-4">
            <div className="text-body-md text-muted-foreground">{remove.description}</div>
            {remove.confirmText && (
              <div className="space-y-2">
                <Label htmlFor={confirmId}>Escribe {remove.confirmText}</Label>
                {/* Solo cabe la palabra pedida: no se puede escribir de más. */}
                <Input id={confirmId} value={typed} autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={busy}
                  maxLength={remove.confirmText.length}
                  onChange={event => setTyped(event.target.value.toUpperCase())} />
              </div>
            )}
          </div>
        )}
      </ModalViews>

      {/* Toda la navegación vive en el pie: Eliminar a la izquierda, los apartados a la derecha. */}
      {view === "detail" && (remove || sections.length > 0) && (
        <ModalFooter
          secondaryAction={remove ? { label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => go("delete"), variant: "ghost", destructive: true } : undefined}
          actions={sections.map(item => ({ label: item.label ?? item.title, icon: item.icon, onClick: () => go(`section:${item.id}`) }))}
        />
      )}
      {/* Las subvistas regresan igual que la confirmación de borrado: "Atrás" en el pie. */}
      {section && <ModalFooter onCancel={() => go("detail")} cancelLabel="Atrás" />}
      {view === "delete" && remove && (
        <ModalFooter
          onCancel={() => { setTyped(""); go("detail") }}
          cancelLabel="Atrás"
          onConfirm={() => void confirmRemove()}
          confirmLabel="Eliminar"
          confirmVariant="destructive"
          confirmDisabled={!confirmReady || busy}
          saving={busy}
        />
      )}
    </ResponsiveShell>
  )
}
