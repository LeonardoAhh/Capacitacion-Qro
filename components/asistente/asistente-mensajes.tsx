"use client"

import { AnimatePresence, motion } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { MOTION } from "@/lib/motion"
import type { MensajeAsistente } from "@/lib/asistente/conocimiento"
import { cn } from "@/lib/utils"
import { AsistenteActividad, pasosConsultados } from "./asistente-actividad"
import { PieRespuesta } from "./asistente-pie"
import { AsistentePregunta } from "./asistente-pregunta"
import { AsistenteTexto } from "./asistente-texto"
import { GraficaRespuesta } from "./asistente-widgets"
import { ConfirmacionAusencia, ConfirmacionCandidato, ConfirmacionEtapa, ConfirmacionLocker, ConfirmacionRecordatorio, ConfirmacionRegistro } from "./asistente-confirmacion"

/**
 * Hilo de la conversación: preguntas en burbuja suave y respuestas directas sobre la superficie.
 * Cada pregunta queda pegada a su respuesta y separada del intercambio anterior, para leerlo por
 * pares. La última pregunta se puede editar y la última respuesta, regenerar.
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
    <ol aria-label="Conversación con Darío" className="flex flex-col px-1 py-2">
      <AnimatePresence initial={false}>
        {messages.map((msg, index) => {
          const isUser = msg.role === "user"
          const isLast = index === messages.length - 1
          const enCurso = !isUser && isLast && streaming
          const regenerar = isLast && !streaming ? onRegenerar : undefined

          return (
            <motion.li
              key={msg.id}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { duration: MOTION.fast, ease: MOTION.easeOut }}
              className={cn(
                "group flex flex-col",
                isUser ? "items-end" : "items-start",
                // Más aire antes de cada pregunta nueva que entre la pregunta y su respuesta.
                index > 0 && (isUser ? "mt-6 dense:mt-5" : "mt-3"),
              )}
            >
              {isUser ? (
                <AsistentePregunta
                  texto={msg.content}
                  onEditar={!streaming && msg.id === ultimaPregunta ? texto => onEditar(msg.id, texto) : undefined}
                />
              ) : (
                <div className="w-full px-1">
                  {enCurso && !msg.content && <AsistenteActividad steps={msg.steps ?? []} />}
                  {msg.stopped ? (
                    <p className="text-body-sm text-muted-foreground">{msg.content}</p>
                  ) : msg.content ? (
                    <AsistenteTexto texto={msg.content} enCurso={enCurso} />
                  ) : null}
                  {!msg.stopped && msg.widgets?.chart && <GraficaRespuesta chart={msg.widgets.chart} />}
                  {!msg.stopped && !enCurso && msg.widgets?.confirmaciones?.map(propuesta => (
                    <ConfirmacionRegistro key={propuesta.id} propuesta={propuesta} />
                  ))}
                  {!msg.stopped && !enCurso && msg.widgets?.recordatorios?.map(propuesta => (
                    <ConfirmacionRecordatorio key={propuesta.id} propuesta={propuesta} />
                  ))}
                  {!msg.stopped && !enCurso && msg.widgets?.lockers?.map(propuesta => (
                    <ConfirmacionLocker key={propuesta.id} propuesta={propuesta} />
                  ))}
                  {!msg.stopped && !enCurso && msg.widgets?.candidatos?.map(propuesta => (
                    <ConfirmacionCandidato key={propuesta.id} propuesta={propuesta} />
                  ))}
                  {!msg.stopped && !enCurso && msg.widgets?.etapas?.map(propuesta => (
                    <ConfirmacionEtapa key={propuesta.id} propuesta={propuesta} />
                  ))}
                  {!msg.stopped && !enCurso && msg.widgets?.ausencias?.map(propuesta => (
                    <ConfirmacionAusencia key={`${propuesta.accion}-${propuesta.id}`} propuesta={propuesta} />
                  ))}
                  {!enCurso && msg.content && (!msg.stopped || regenerar) && (
                    <PieRespuesta
                      texto={msg.stopped ? undefined : msg.content}
                      pasos={msg.stopped ? [] : pasosConsultados(msg.steps ?? [])}
                      segundos={msg.elapsedSec}
                      widgets={msg.stopped ? undefined : msg.widgets}
                      onNavigate={onNavigate}
                      onRegenerar={regenerar}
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
