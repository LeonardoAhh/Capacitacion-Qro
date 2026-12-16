"use client"

import { BadgeCheck, Copy, Download, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"
import { SECTION_TITLE } from "@/components/ui/section-title"

// El HTML del correo no trae estilos: aquí se le da la jerarquía del sistema.
const EMAIL_PREVIEW = cn(
  "grid gap-3 text-body-md text-foreground",
  "[&_h3]:mt-2 [&_h3]:text-eyebrow [&_h3]:uppercase [&_h3]:text-muted-foreground",
  "[&_ul_ul]:mt-0.5 [&_ul_ul]:text-body-sm [&_ul_ul]:text-muted-foreground [&>ul>li]:py-1.5",
  "[&_strong]:font-medium [&_em]:not-italic [&_em]:text-muted-foreground",
)

interface IngresosSharePreviewProps {
  loading: boolean
  html: string
  employeeCount: number
  vencidasCount: number
  copied: boolean
  onCopy: () => void
  onDownload: () => void
}

/** Resultado: el mensaje tal como se enviará, con sus datos clave y las acciones. */
export function IngresosSharePreview({
  loading, html, employeeCount, vencidasCount, copied, onCopy, onDownload,
}: IngresosSharePreviewProps) {
  const disabled = loading || employeeCount === 0
  const CopyIcon = copied ? BadgeCheck : Copy

  return (
    <Card asChild className="flex min-w-0 flex-col overflow-hidden @4xl:absolute @4xl:inset-0"><section aria-labelledby="share-preview-title">
      <header className="flex min-h-(--control-height) flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-1 pl-4 pr-1">
        <h2 id="share-preview-title" className={SECTION_TITLE}>Vista previa</h2>
        <div className="flex items-center gap-1.5">
          <Badge variant="secondary" size="sm" icon={Users} aria-label={`${employeeCount} empleados`}>
            {employeeCount}
          </Badge>
          {vencidasCount > 0 && (
            <Badge variant="destructive" size="sm">{vencidasCount} {vencidasCount === 1 ? "vencida" : "vencidas"}</Badge>
          )}
        </div>
        <Pista texto={"Descargar como .txt"}><Button type="button" variant="ghost" size="xs" className="ml-auto px-1 text-muted-foreground"
          onClick={onDownload} disabled={disabled} aria-label="Descargar como .txt">
          <Download aria-hidden="true" />
        </Button></Pista>
      </header>

      {/* El mensaje se desplaza aquí y las acciones quedan a la vista; en escritorio toma el alto del formulario. */}
      <div role="region" aria-label="Mensaje generado" tabIndex={0}
        className="max-h-[70dvh] min-h-64 flex-1 overflow-y-auto p-4 @4xl:max-h-none @4xl:min-h-0 focus-inset">
        {loading ? (
          <div role="status" aria-label="Cargando pendientes" className="grid gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : (
          // HTML generado con todos los textos escapados (share-messages).
          <div className={EMAIL_PREVIEW} dangerouslySetInnerHTML={{ __html: html }} />
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" size="sm" onClick={onCopy} disabled={disabled}>
            <CopyIcon aria-hidden="true" />
            {copied ? "Copiado" : "Copiar para correo"}
          </Button>
        </div>
      </footer>
    </section></Card>
  )
}
