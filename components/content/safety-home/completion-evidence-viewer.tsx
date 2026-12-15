"use client"

import { useState } from "react"
import { ExternalLink, FileText, Image as ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { cn } from "@/lib/utils"
import type { FindingPreview } from "./finding-constraints"
import { isPdfPath } from "./finding-file-types"

interface CompletionEvidenceViewerProps {
  finding: FindingPreview
  onClose: () => void
  onOpenImage: (src: string, evidences: string[]) => void
}

export function CompletionEvidenceViewer({ finding, onClose, onOpenImage }: CompletionEvidenceViewerProps) {
  const [activePdfIndex, setActivePdfIndex] = useState<number | null>(null)
  const activePdfUrl = activePdfIndex === null ? null : finding.completionEvidences?.[activePdfIndex]
  const imageUrls = finding.completionEvidencePaths.flatMap((path, index) => {
    const url = finding.completionEvidences?.[index]
    return url && !isPdfPath(path) ? [url] : []
  })
  const availableItems = finding.completionEvidencePaths
    .map((path, index) => ({ path, index, url: finding.completionEvidences?.[index] ?? "" }))
    .filter((item) => Boolean(item.url))

  return (
    <ResponsiveShell open onClose={onClose} size={activePdfUrl ? "xl" : "sm"} contentClassName={cn(activePdfUrl && "h-[85dvh] sm:h-[80dvh]")}
      title="Evidencia de cumplimiento" description={finding.title}>
      <ModalHeader
        title="Evidencia de cumplimiento"
        aside={activePdfUrl && (
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <a href={activePdfUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" />Abrir PDF
            </a>
          </Button>
        )}
        onClose={onClose}
      />
      {activePdfUrl ? (
        <ModalBody flush className="h-full">
          <iframe
            src={activePdfUrl}
            title={`PDF ${(activePdfIndex ?? 0) + 1} de ${finding.title}`}
            className="size-full min-h-[60dvh] bg-card"
            referrerPolicy="no-referrer"
          />
        </ModalBody>
      ) : (
        <ModalBody>
          {availableItems.length > 0 ? (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {availableItems.map(({ path, index, url }) => {
                const isPdf = isPdfPath(path)
                return (
                  <li key={path}>
                    <Button type="button" variant="outline" className="w-full justify-start gap-3 px-3 font-normal"
                      aria-label={`Ver ${isPdf ? "PDF" : "imagen"} ${index + 1} de ${finding.title}`}
                      onClick={() => isPdf ? setActivePdfIndex(index) : onOpenImage(url, imageUrls)}>
                      {isPdf ? <FileText aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
                      <span className="min-w-0 flex-1 text-left">{isPdf ? "PDF" : "Imagen"} {index + 1}</span>
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState size="sm">No hay evidencias disponibles para mostrar.</EmptyState>
          )}
        </ModalBody>
      )}
      {/* Volver a la lista va al pie como "Atrás" (design.md), nunca una flecha en el encabezado. */}
      {activePdfUrl && <ModalFooter onCancel={() => setActivePdfIndex(null)} cancelLabel="Atrás" />}
    </ResponsiveShell>
  )
}
