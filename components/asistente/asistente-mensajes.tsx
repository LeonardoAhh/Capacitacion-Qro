"use client"

import { AnimatePresence, motion } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import type { MensajeAsistente } from "@/lib/asistente/conocimiento"
import { cn } from "@/lib/utils"
import { AccionesRespuesta } from "./asistente-acciones"
import { AsistenteActividad } from "./asistente-actividad"
import { AsistentePregunta } from "./asistente-pregunta"
import { AsistenteTexto } from "./asistente-texto"
import { AsistenteWidgets } from "./asistente-widgets"

/**
 * Hilo de la conversación: preguntas en burbuja suave y respuestas directas sobre la superficie.
 * La última pregunta se puede editar y la última respuesta, regenerar.
 */
export function AsistenteMensajes({
  messages,
  streaming,
  onNavigate,
  onRegenerar,
  onEditar,
}: {
  messages: readonly MensajeAsistente[]
  streaming: boolean
  onNavigate: (href: string) => void
  onRegenerar: () => void
  onEditar: (id: string, texto: string) => void
}) {
  const reduced = useAppReducedMotion()
  const ultimaPregunta = [...messages].reverse().find(m => m.role === "user")?.id

  return (
    <ol aria-label="Conversación con 라흐" className="flex flex-col gap-4 px-1 py-2">
      <AnimatePresence initial={false}>
        {messages.map((msg, index) => {
          const isUser = msg.role === "user"
          const isLast = index === messages.length - 1
          const trabajando = !isUser && isLast && streaming && !msg.content
          const terminada = !isUser && Boolean(msg.content) && !msg.stopped && !(streaming && isLast)

          return (
            <motion.li
              key={msg.id}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className={cn("flex flex-col", isUser ? "items-end" : "items-start")}
            >
              {isUser ? (
                <AsistentePregunta
                  texto={msg.content}
                  onEditar={!streaming && msg.id === ultimaPregunta ? texto => onEditar(msg.id, texto) : undefined}
                />
              ) : (
                <div className="w-full px-1">
                  {!msg.stopped && <AsistenteActividad steps={msg.steps ?? []} active={trabajando} elapsedSec={msg.elapsedSec} />}
                  {msg.stopped ? (
                    <p className="text-body-sm text-muted-foreground">{msg.content}</p>
                  ) : msg.content ? (
                    <AsistenteTexto texto={msg.content} />
                  ) : null}
                  {!msg.stopped && <AsistenteWidgets widgets={msg.widgets} onNavigate={onNavigate} />}
                  {(terminada || (msg.stopped && isLast && !streaming)) && (
                    <AccionesRespuesta
                      texto={msg.stopped ? undefined : msg.content}
                      onRegenerar={isLast && !streaming ? onRegenerar : undefined}
                    />
                  )}
                </div>
              )}
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ol>
  )
}
