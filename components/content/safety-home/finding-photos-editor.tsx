"use client"

import { useId, useRef, useState, type ChangeEvent } from "react"
import { ImageOff, ImagePlus, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { MAX_FINDING_IMAGES, type FindingPreview } from "./finding-constraints"
import { isFindingImageFile } from "./finding-file-types"
import { FindingImage } from "./finding-parts"
import { addFindingEvidences, removeFindingEvidence, replaceFindingEvidence } from "./findings-data"
import { Pista } from "@/components/ui/tooltip"

const ACCEPT_IMAGES = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"

/**
 * Editor de fotografías dentro de la ficha del hallazgo: permite agregar, reemplazar
 * en su lugar o borrar fotos existentes (con compresión y limpieza de almacenamiento).
 */
export function FindingPhotosEditor({
  finding,
  onChanged,
}: {
  finding: FindingPreview
  onChanged: () => Promise<void>
}) {
  const addInputId = useId()
  const addInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const replaceTargetRef = useRef<string | null>(null)

  const [busyPath, setBusyPath] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState("")

  const paths = finding.evidencePaths
  const thumbs = finding.evidenceThumbs ?? finding.evidences ?? []
  const urls = finding.evidences ?? []
  const busy = adding || busyPath !== null
  const remaining = Math.max(0, MAX_FINDING_IMAGES - paths.length)

  const handleAdd = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (!selected.length) return

    const valid = selected.filter(isFindingImageFile)
    if (valid.length !== selected.length) {
      setError("Solo se permiten imágenes JPG, PNG o WebP.")
      return
    }
    const accepted = valid.slice(0, remaining)
    if (accepted.length !== valid.length) {
      setError(`Puedes tener máximo ${MAX_FINDING_IMAGES} fotografías por hallazgo.`)
      return
    }

    setError("")
    setAdding(true)
    try {
      await addFindingEvidences(finding, accepted)
      await onChanged()
      notify.success(accepted.length === 1 ? "Fotografía agregada" : "Fotografías agregadas")
    } catch (caught) {
      notify.error(describeSupabaseError(caught, "No se pudieron agregar las fotografías"))
    } finally {
      setAdding(false)
    }
  }

  const handleReplace = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    const targetPath = replaceTargetRef.current
    event.target.value = ""
    replaceTargetRef.current = null
    if (!file || !targetPath) return

    if (!isFindingImageFile(file)) {
      setError("Solo se permiten imágenes JPG, PNG o WebP.")
      return
    }

    setError("")
    setBusyPath(targetPath)
    try {
      await replaceFindingEvidence(finding, targetPath, file)
      await onChanged()
      notify.success("Fotografía actualizada")
    } catch (caught) {
      notify.error(describeSupabaseError(caught, "No se pudo cambiar la fotografía"))
    } finally {
      setBusyPath(null)
    }
  }

  const handleRemove = async (targetPath: string) => {
    setError("")
    setBusyPath(targetPath)
    try {
      await removeFindingEvidence(finding, targetPath)
      await onChanged()
      notify.success("Fotografía borrada")
    } catch (caught) {
      notify.error(describeSupabaseError(caught, "No se pudo borrar la fotografía"))
    } finally {
      setBusyPath(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Label htmlFor={addInputId}>Fotografías</Label>
        <span className="text-body-sm tabular-nums text-muted-foreground">
          {paths.length}/{MAX_FINDING_IMAGES}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto"
          disabled={busy || remaining === 0}
          loading={adding}
          onClick={() => addInputRef.current?.click()}
        >
          <ImagePlus aria-hidden="true" />
          Agregar
        </Button>
      </div>

      <input
        id={addInputId}
        ref={addInputRef}
        type="file"
        accept={ACCEPT_IMAGES}
        multiple
        className="sr-only"
        onChange={(event) => void handleAdd(event)}
        disabled={busy}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept={ACCEPT_IMAGES}
        className="sr-only"
        onChange={(event) => void handleReplace(event)}
        disabled={busy}
      />

      {paths.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Fotografías del hallazgo">
          {paths.map((path, index) => {
            const src = thumbs[index] ?? urls[index] ?? ""
            const isBusy = busyPath === path
            return (
              <li
                key={path}
                className="relative aspect-[4/3] overflow-hidden rounded-md border border-border bg-muted"
              >
                {src ? (
                  <FindingImage
                    src={src}
                    alt={`Fotografía ${index + 1} de ${finding.title}`}
                    sizes="(min-width: 640px) 10rem, 45vw"
                  />
                ) : (
                  <div className="grid size-full place-items-center text-muted-foreground">
                    <ImageOff className="size-4" aria-hidden="true" />
                  </div>
                )}

                {isBusy ? (
                  <div className="absolute inset-0 grid place-items-center bg-card/75">
                    <Spinner className="size-4 text-foreground" label="Actualizando fotografía" />
                  </div>
                ) : (
                  <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                    <Pista texto={"Cambiar foto"}><button
                      type="button"
                      disabled={busy}
                      aria-label={`Cambiar fotografía ${index + 1}`}
                      onClick={() => {
                        replaceTargetRef.current = path
                        replaceInputRef.current?.click()
                      }}
                      className="grid size-7 place-items-center rounded-md border border-border bg-card/95 text-foreground transition-colors duration-(--motion-fast-duration) hover:bg-accent disabled:opacity-50"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                    </button></Pista>
                    <Pista texto={"Borrar foto"}><button
                      type="button"
                      disabled={busy}
                      aria-label={`Borrar fotografía ${index + 1}`}
                      onClick={() => void handleRemove(path)}
                      className="grid size-7 place-items-center rounded-md border border-border bg-card/95 text-destructive transition-colors duration-(--motion-fast-duration) hover:bg-accent disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button></Pista>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-body-sm text-muted-foreground">
          Sin fotografías. Usa Agregar para subir imágenes del hallazgo.
        </p>
      )}

      {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
    </div>
  )
}
