"use client"

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { BadgeCheck, ChevronRight, Copy } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { Spinner } from "@/components/ui/spinner"
import type { MensajeAsistente } from "@/lib/asistente/conocimiento"
import { cn } from "@/lib/utils"
import { AsistenteWidgets } from "./asistente-widgets"

/** Formatea **negritas** y `código` en línea sin HTML crudo. */
function renderInline(line: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={index} className="rounded-sm bg-muted px-1 py-0.5 text-body-sm text-foreground">{part.slice(1, -1)}</code>
    }
    return <Fragment key={index}>{part}</Fragment>
  })
}

function TextoRespuesta({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/)
  return (
    <div className="space-y-2 text-body-sm leading-relaxed text-foreground">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").map(line => line.trimEnd()).filter(Boolean)
        const isBullets = lines.length > 0 && lines.every(line => /^[-*•]\s+/.test(line.trim()))
        const isNumbered = lines.length > 0 && lines.every(line => /^\d+[.)]\s+/.test(line.trim()))

        if (isBullets) {
          return (
            <ul key={blockIndex} className="list-disc space-y-1 pl-4">
              {lines.map((line, i) => (
                <li key={i}>{renderInline(line.trim().replace(/^[-*•]\s+/, ""))}</li>
              ))}
            </ul>
          )
        }
        if (isNumbered) {
          return (
            <ol key={blockIndex} className="list-decimal space-y-1 pl-4">
              {lines.map((line, i) => (
                <li key={i}>{renderInline(line.trim().replace(/^\d+[.)]\s+/, ""))}</li>
              ))}
            </ol>
          )
        }
        return (
          <p key={blockIndex} className="whitespace-pre-line break-words leading-relaxed">
            {lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {renderInline(line)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}

/** Fila de estado en vivo con paso actual, segundos transcurridos y detalle colapsable. */
function ActividadAsistente({
  steps,
  active,
  elapsedSec,
}: {
  steps: readonly string[]
  active: boolean
  elapsedSec?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const [liveSec, setLiveSec] = useState(0)

  useEffect(() => {
    if (!active) return
    const started = Date.now()
    const id = window.setInterval(() => {
      setLiveSec(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    return () => window.clearInterval(id)
  }, [active])

  const pasosConsulta = steps.filter(s => s !== "Preparando respuesta")
  if (!active && pasosConsulta.length === 0) return null

  const etiquetaActual = active
    ? steps[steps.length - 1] ?? "Analizando tu consulta"
    : pasosConsulta.length === 1
      ? pasosConsulta[0]
      : `Consultó ${pasosConsulta.length} fuentes`

  const segundos = active ? liveSec : (elapsedSec ?? 0)
  const puedeExpandir = pasosConsulta.length > 0

  return (
    <div className={cn("w-full", active ? "py-1" : "mb-1.5")}>
      <button
        type="button"
        onClick={() => puedeExpandir && setExpanded(prev => !prev)}
        disabled={!puedeExpandir}
        aria-expanded={puedeExpandir ? expanded : undefined}
        className={cn(
          "flex w-full items-center gap-2 rounded-md py-1 text-left transition-colors duration-(--motion-fast-duration)",
          puedeExpandir ? "hover:text-foreground" : "cursor-default",
        )}
      >
        {active ? (
          <Spinner className="size-4 shrink-0 text-primary-text" />
        ) : (
          <BadgeCheck className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-body-sm",
            active ? "font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          {etiquetaActual}
        </span>
        {segundos > 0 && (
          <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
            {segundos}s
          </span>
        )}
        {puedeExpandir && (
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration)",
              expanded && "rotate-90",
            )}
            aria-hidden="true"
          />
        )}
      </button>

      {expanded && pasosConsulta.length > 0 && (
        <ul className="mt-1 space-y-1 border-l border-border pl-3 text-body-sm text-muted-foreground">
          {pasosConsulta.map((paso, idx) => {
            const esUltimoActivo = active && idx === pasosConsulta.length - 1 && steps[steps.length - 1] === paso
            return (
              <li key={`${paso}-${idx}`} className="flex items-center gap-2">
                {esUltimoActivo ? (
                  <Spinner className="size-3 shrink-0 text-primary-text" />
                ) : (
                  <BadgeCheck className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                )}
                <span className="truncate">{paso}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function CopyReplyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
  }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Portapapeles no disponible.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? "Respuesta copiada" : "Copiar respuesta"}
      title={copied ? "Copiado" : "Copiar"}
      className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-body-sm text-muted-foreground opacity-60 transition-opacity duration-(--motion-fast-duration) hover:bg-muted hover:text-foreground focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
    >
      {copied ? (
        <>
          <BadgeCheck className="size-3.5 text-success" aria-hidden="true" />
          <span className="text-success">Copiado</span>
        </>
      ) : (
        <>
          <Copy className="size-3.5" aria-hidden="true" />
          <span>Copiar</span>
        </>
      )}
    </button>
  )
}

/** Hilo limpio y sin ruido: preguntas en burbuja suave, respuestas directas sobre la superficie. */
export function AsistenteMensajes({
  messages,
  thinking,
  streaming,
  onNavigate,
}: {
  messages: readonly MensajeAsistente[]
  thinking: boolean
  streaming: boolean
  onNavigate: (href: string) => void
}) {
  const reduced = useAppReducedMotion()
  const endRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: reduced ? "auto" : "smooth" })
  }, [messages, thinking, reduced])

  return (
    <ol aria-label="Conversación con 라흐" className="flex flex-col gap-4 px-1 py-2">
      <AnimatePresence initial={false}>
        {messages.map((msg, index) => {
          const isUser = msg.role === "user"
          const isLast = index === messages.length - 1
          const isWorkingOnThis = !isUser && isLast && streaming && !msg.content
          const showCopy = !isUser && Boolean(msg.content) && !msg.stopped && !(streaming && isLast)

          return (
            <motion.li
              key={msg.id}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className={cn("group flex flex-col", isUser ? "items-end" : "items-start")}
            >
              {isUser ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-muted px-3.5 py-2 text-body-sm leading-relaxed text-foreground">
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                </div>
              ) : (
                <div className="w-full px-1">
                  {!msg.stopped && (
                    <ActividadAsistente
                      steps={msg.steps ?? []}
                      active={isWorkingOnThis}
                      elapsedSec={msg.elapsedSec}
                    />
                  )}
                  {msg.stopped ? (
                    <p className="text-body-sm text-muted-foreground">{msg.content}</p>
                  ) : msg.content ? (
                    <TextoRespuesta text={msg.content} />
                  ) : null}
                  {!msg.stopped && <AsistenteWidgets widgets={msg.widgets} onNavigate={onNavigate} />}
                  {showCopy && <CopyReplyButton text={msg.content} />}
                </div>
              )}
            </motion.li>
          )
        })}
      </AnimatePresence>
      <li ref={endRef} aria-hidden="true" className="h-px" />
    </ol>
  )
}
