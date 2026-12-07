"use client"

import { useState } from "react"
import {
  ArrowUpRight, BadgeCheck, CalendarClock, ClipboardPen, Download, FileText, ListChecks, MessagesSquare, SquarePen,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { NovedadConversada } from "./novedad-conversada"

type Muestra = "descarga" | "incidencia" | "recordatorio" | "conversaciones" | "pendientes"

/**
 * Lo nuevo que ya hace el asistente. Cada función se ve como una conversación de muestra (datos de
 * ejemplo, nada se guarda): la pregunta, la respuesta y lo que entrega.
 */
const FUNCIONES: readonly {
  id: Muestra
  icon: LucideIcon
  titulo: string
  pregunta: string | null
  respuesta: string
  consulta: string
}[] = [
  {
    id: "descarga",
    icon: FileText,
    titulo: "Reportes oficiales",
    pregunta: "Dame el reporte de Safe Walk de esta semana",
    respuesta: "Listo: es el mismo PDF de Reports, con fotos. También Accidentes, Auditoría, Formato IT, Reporte general y Categorías.",
    consulta: "Dame el reporte de Safe Walk de esta semana",
  },
  {
    id: "incidencia",
    icon: ClipboardPen,
    titulo: "Registrar incidencias",
    pregunta: "Registra un retardo de 15 min al empleado 1234",
    respuesta: "Revisa la tarjeta y confirma. También omisiones e incumplimientos.",
    consulta: "¿Cómo registro un retardo contigo?",
  },
  {
    id: "recordatorio",
    icon: CalendarClock,
    titulo: "Recordatorios",
    pregunta: "Recuérdame el viernes revisar las evaluaciones",
    respuesta: "Revisa la tarjeta y confirma: queda en tu Kanban. También para otra persona del equipo.",
    consulta: "¿Cómo creo un recordatorio contigo?",
  },
  {
    id: "pendientes",
    icon: ListChecks,
    titulo: "Pendientes de hoy",
    pregunta: null,
    respuesta: "Al abrirme ves lo que vence hoy; toca uno y te doy el detalle.",
    consulta: "¿Qué tengo pendiente hoy?",
  },
  {
    id: "conversaciones",
    icon: MessagesSquare,
    titulo: "Varias conversaciones",
    pregunta: null,
    respuesta: "\"Nueva consulta\" ya no borra la anterior: vuelve a cualquiera desde Conversaciones.",
    consulta: "¿Cómo veo mis conversaciones anteriores?",
  },
]

function Entrega({ tipo }: { tipo: Muestra }) {
  const [confirmado, setConfirmado] = useState(false)

  if (tipo === "descarga") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-body-sm font-medium text-foreground">
        <Download className="size-3.5 text-primary-text" aria-hidden="true" />Descargar PDF · Safe Walk · Semana 49
      </span>
    )
  }
  if (tipo === "incidencia" || tipo === "recordatorio") {
    const Icono = tipo === "incidencia" ? ClipboardPen : CalendarClock
    return (
      <div className="rounded-md border bg-card p-2.5">
        <div className="flex items-start gap-2">
          <Icono className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-label-sm text-foreground">{tipo === "incidencia" ? "Registrar retardo" : "Crear recordatorio"}</p>
            <p className="text-body-sm text-muted-foreground">
              {tipo === "incidencia" ? "Empleado 1234 · hoy · 1 retardo (15 min)" : "Revisar las evaluaciones · vence el viernes"}
            </p>
          </div>
        </div>
        <div className="mt-2 flex justify-end">
          {confirmado ? (
            <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
              <BadgeCheck className="size-4 text-success" aria-hidden="true" />Guardado
            </span>
          ) : (
            <Button type="button" size="sm" onClick={() => setConfirmado(true)}>Confirmar</Button>
          )}
        </div>
      </div>
    )
  }
  if (tipo === "pendientes") {
    return (
      <ul className="divide-y overflow-hidden rounded-md border bg-card text-body-sm">
        {[["2", "contratos a prueba por vencer"], ["3", "evaluaciones de nuevo ingreso vencidas"]].map(([n, texto]) => (
          <li key={texto} className="flex items-center gap-3 px-3 py-1.5">
            <span className="min-w-6 text-center text-label-sm tabular-nums text-destructive">{n}</span>
            <span className="min-w-0 flex-1 text-foreground">{texto}</span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="divide-y overflow-hidden rounded-md border bg-card text-body-sm">
      {["¿Qué departamento tiene más pendientes?", "Contratos por vencer en Producción"].map((titulo, i) => (
        <li key={titulo} className={cn("flex items-center gap-2 px-3 py-1.5", i === 0 && "bg-muted/60")}>
          <MessagesSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-foreground">{titulo}</span>
        </li>
      ))}
      <li className="flex items-center gap-2 px-3 py-1.5 text-muted-foreground">
        <SquarePen className="size-3.5 shrink-0" aria-hidden="true" />Nueva consulta
      </li>
    </ul>
  )
}

/**
 * Segunda novedad del asistente: a la izquierda las funciones nuevas; a la derecha, la elegida se
 * reproduce como una conversación corta. "Probar ahora" abre el asistente real con una pregunta.
 */
export function NovedadAsistenteFunciones({ onProbar }: { onProbar: (consulta?: string) => void }) {
  return (
    <NovedadConversada etiqueta="Funciones nuevas" onProbar={onProbar}
      temas={FUNCIONES.map(funcion => ({ ...funcion, entrega: <Entrega tipo={funcion.id} /> }))} />
  )
}
