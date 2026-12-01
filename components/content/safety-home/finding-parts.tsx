"use client"

import { useState } from "react"
import Image from "next/image"
import {
  CircleAlert, CircleCheck, Clock3, EllipsisVertical, Hourglass, ImageOff, Paperclip, Pencil, RotateCcw, Trash2, type LucideIcon,
} from "lucide-react"
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { isoATexto } from "@/lib/fechas"
import { cn } from "@/lib/utils"
import type { FindingPreview } from "./finding-constraints"
import { findingDueDate, isFindingOverdue, type FindingDeadline, type FindingStatus } from "./finding-constraints"

type BadgeVariant = NonNullable<BadgeProps["variant"]>

const STATUS_META: Record<FindingStatus, { icon: LucideIcon; variant: BadgeVariant }> = {
  Abierto: { icon: CircleAlert, variant: "destructive" },
  "En seguimiento": { icon: Clock3, variant: "warning" },
  Cerrado: { icon: CircleCheck, variant: "success" },
}

/** Plazo holgado (15 días) va neutro: solo lo urgente lleva color. */
const DEADLINE_VARIANT: Record<FindingDeadline, BadgeVariant> = {
  "Corrección Inmediata": "destructive",
  "1 semana": "warning",
  "15 días": "outline",
}

/** Vencido: relleno sólido, el único badge que grita (también legible sobre foto). */
const OVERDUE_CLASS = "border-destructive bg-destructive text-destructive-foreground"

/** Estatus y plazo del hallazgo. */
export function FindingBadges({ finding, className }: {
  finding: FindingPreview
  className?: string
}) {
  const status = STATUS_META[finding.status]
  const overdue = isFindingOverdue(finding)
  const due = findingDueDate(finding)
  const dueText = due ? isoATexto(due) : ""
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <Badge variant={status.variant} size="sm" icon={status.icon} title={finding.status}>
        {finding.status}
      </Badge>
      {/* Vencido reemplaza al plazo: lo que importa es que ya se pasó, no cuánto tenía. */}
      {overdue ? (
        <Badge variant="destructive" size="sm" icon={Hourglass} className={OVERDUE_CLASS} title={`Venció el ${dueText}`}>
          Vencido<span className="sr-only"> el {dueText}</span>
        </Badge>
      ) : finding.deadline && (
        <Badge variant={DEADLINE_VARIANT[finding.deadline]} size="sm" icon={Hourglass}
          title={dueText && finding.status !== "Cerrado" ? `Plazo: ${finding.deadline} · vence el ${dueText}` : `Plazo: ${finding.deadline}`}>
          <span className="sr-only">Plazo: </span>{finding.deadline}
        </Badge>
      )}
    </div>
  )
}

interface FindingImageProps {
  src: string
  alt: string
  sizes: string
}

/**
 * Imagen del hallazgo (llena su contenedor `relative`): skeleton mientras carga
 * y aparición suave; se reinicia si cambia la imagen.
 */
export function FindingImage(props: FindingImageProps) {
  return <FindingImageLoader key={props.src} {...props} />
}

function FindingImageLoader({ src, alt, sizes }: FindingImageProps) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(!src)

  if (failed) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-2 bg-muted p-4 text-center text-muted-foreground">
        <ImageOff className="size-5" aria-hidden="true" />
        <span className="text-body-sm">Imagen no disponible</span>
      </div>
    )
  }

  return (
    <>
      {!loaded && <Skeleton className="absolute inset-0 rounded-none" aria-hidden="true" />}
      <Image src={src} alt={alt} fill unoptimized sizes={sizes}
        onLoad={() => setLoaded(true)} onError={() => { setLoaded(true); setFailed(true) }}
        className={cn(
          "object-cover transition-[opacity,transform] duration-200 ease-out group-hover:scale-[1.02] group-focus-visible:scale-[1.02] motion-reduce:transform-none",
          loaded ? "opacity-100" : "opacity-0",
        )} />
    </>
  )
}

/** Dato con ícono: etiqueta pequeña y valor completo (sin cortar nombres largos). */
export function Dato({ icon: Icon, label, value, className }: { icon: LucideIcon; label: string; value: string; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />{label}
      </dt>
      <dd className="mt-1 break-words text-label-sm text-foreground">{value}</dd>
    </div>
  )
}

/** "Con evidencia" / "Sin evidencia" de cumplimiento (lista y detalle). */
export function CompletionEvidenceBadge({ finding }: { finding: FindingPreview }) {
  const hasEvidence = finding.completionEvidencePaths.length > 0
  return (
    <Badge variant="outline" size="sm" icon={Paperclip} className={cn(!hasEvidence && "border-dashed text-muted-foreground")}>
      {hasEvidence ? "Con evidencia" : "Sin evidencia"}
    </Badge>
  )
}

interface FindingActionsMenuProps {
  finding: FindingPreview
  onEdit: (finding: FindingPreview) => void
  onDelete: (finding: FindingPreview) => void
  /** Adjuntar o cambiar la evidencia de cumplimiento (la lista no tiene la franja de la tarjeta). */
  onManageCompletion?: (finding: FindingPreview) => void
  /** Cerrar (con evidencia de cumplimiento) o reabrir el hallazgo. */
  onToggleClosed?: (finding: FindingPreview) => void
  className?: string
}

/** Menú ⋮ con Editar, evidencia de cumplimiento, Cerrar/Reabrir (opcionales) y Borrar; solo para quien gestiona Seguridad e Higiene. */
export function FindingActionsMenu({ finding, onEdit, onDelete, onManageCompletion, onToggleClosed, className }: FindingActionsMenuProps) {
  const closed = finding.status === "Cerrado"
  const hasCompletion = finding.completionEvidencePaths.length > 0
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className={cn("shrink-0", className)} aria-label={`Acciones para ${finding.title}`}>
          <EllipsisVertical aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onEdit(finding)}>
          <Pencil aria-hidden="true" />Editar
        </DropdownMenuItem>
        {onManageCompletion && (
          <DropdownMenuItem onSelect={() => onManageCompletion(finding)}>
            <Paperclip aria-hidden="true" />
            {hasCompletion ? "Cambiar evidencia" : "Adjuntar evidencia"}
          </DropdownMenuItem>
        )}
        {onToggleClosed && (closed
          ? <DropdownMenuItem onSelect={() => onToggleClosed(finding)}>
              <RotateCcw aria-hidden="true" />Reabrir
            </DropdownMenuItem>
          : <DropdownMenuItem disabled={!hasCompletion} onSelect={() => onToggleClosed(finding)}>
              <CircleCheck aria-hidden="true" />Cerrar hallazgo
              {!hasCompletion && <span className="ml-auto text-body-sm text-muted-foreground">Falta evidencia</span>}
            </DropdownMenuItem>)}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onDelete(finding)} destructive>
          <Trash2 aria-hidden="true" />Borrar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
