"use client"

import { useState, type FormEvent } from "react"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { addCompletionEvidence } from "./findings-data"
import type { FindingPreview } from "./finding-constraints"
import { FindingFileField } from "./finding-file-field"
import { notify } from "@/lib/notify"
import { Pista } from "@/components/ui/tooltip"

interface CompletionEvidenceDialogProps {
  finding: FindingPreview
  onClose: () => void
  onSaved: () => Promise<void>
}

export function CompletionEvidenceDialog({ finding, onClose, onSaved }: CompletionEvidenceDialogProps) {
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)

  const save = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    if (!files.length || saving) return
    setSaving(true)
    try {
      await addCompletionEvidence(finding, files)
      await onSaved()
      onClose()
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar la evidencia"))
    } finally {
      setSaving(false)
    }
  }

  const close = () => { if (!saving) onClose() }

  return (
    <ResponsiveShell open onClose={close} title="Evidencia de cumplimiento" description={finding.title}>
      <ModalHeader title="Evidencia de cumplimiento" onClose={close} />
      <ModalBody>
        <form id="completion-evidence-form" onSubmit={save} className="space-y-4">
          <Pista texto={finding.title}><p className="truncate text-body-md text-muted-foreground">{finding.title}</p></Pista>
          <FindingFileField label="Archivos" files={files} onChange={setFiles} acceptPdf
            existingCount={finding.completionEvidencePaths.length} disabled={saving} />
        </form>
      </ModalBody>
      <ModalFooter onCancel={close} onConfirm={() => void save()} confirmLabel="Guardar evidencia"
        confirmDisabled={!files.length} saving={saving} />
    </ResponsiveShell>
  )
}
