"use client";

import { useState } from "react";
import { ArrowUpRight, BadgeCheck, MessageCircleQuestion, Star, SunMedium } from "lucide-react";
import type { PendienteDia } from "@/app/api/asistente/pulso/route";
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot";
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { SECTION_TITLE } from "@/components/ui/section-title";

const NUMERO = new Intl.NumberFormat("es-MX");
/** Sin saturar: 3 pendientes a la vista (el resto con "Ver más") y 2 preguntas sugeridas. */
const PENDIENTES_VISIBLES = 3;
const SUGERENCIAS_VISIBLES = 2;

/**
 * Chat vacío: saludo y qué es el asistente, los pendientes reales del día como tarjetas (cada una
 * pregunta su detalle) y preguntas sugeridas de la página actual para empezar.
 */
export function AsistenteInicio({
  nombre,
  mascotState,
  saludo,
  pendientes,
  ocultarPendientes = false,
  favoritas = [],
  sugerencias,
  busy,
  onPreguntar,
}: {
  nombre: string;
  mascotState: FrogMascotState;
  saludo: string;
  /** null mientras se consultan; lista vacía = todo al día. */
  pendientes: readonly PendienteDia[] | null;
  /** El pulso no respondió: sin sección de pendientes. */
  ocultarPendientes?: boolean;
  /** Consultas favoritas guardadas por el usuario en Ajustes › Asistente. */
  favoritas?: readonly string[];
  sugerencias: readonly string[];
  busy: boolean;
  onPreguntar: (texto: string) => void;
}) {
  const [todos, setTodos] = useState(false);
  const visibles =
    pendientes && !todos ? pendientes.slice(0, PENDIENTES_VISIBLES) : (pendientes ?? []);
  const ocultos = (pendientes?.length ?? 0) - visibles.length;
  const FILA =
    "flex min-h-(--menu-item-height) w-full items-center gap-3 px-3 py-1.5 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover disabled:opacity-50";

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      {/* my-auto: centrado cuando sobra alto; con poco alto, se desplaza desde arriba. */}
      <div className="my-auto flex flex-col gap-4 py-2">
        <div className="flex flex-col items-center gap-1.5 px-2 text-center">
          <FrogMascotLazy
            state={mascotState}
            tamano="mediana"
            name={nombre}
            showTag={false}
            followPointer
          />
          <h3 className="text-heading-md text-foreground">{saludo}</h3>
          <p className="text-body-sm text-muted-foreground">
            Soy {nombre}. Tu asistente, conozco todo el sistema.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onPreguntar("Dame el resumen de mi día")}
            className="mt-1 inline-flex min-h-(--control-height-sm) items-center gap-1.5 rounded-md border border-border bg-(--card-surface) px-3 text-body-sm font-medium text-primary-text transition-colors duration-(--motion-fast-duration) hover:border-input hover:bg-row-hover disabled:opacity-50"
          >
            <SunMedium className="size-3.5 shrink-0" aria-hidden="true" />
            Resumen de mi día
          </button>
        </div>

        {favoritas.length > 0 && (
          <section aria-labelledby="asistente-favoritas" className="space-y-2">
            <h4 id="asistente-favoritas" className={SECTION_TITLE}>
              Tus favoritas
            </h4>
            <ul className="flex flex-wrap gap-2">
              {favoritas.map((pregunta) => (
                <li key={pregunta}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onPreguntar(pregunta)}
                    className="flex min-h-(--control-height-sm) items-center gap-1.5 rounded-md border border-border bg-(--card-surface) px-2.5 text-left text-body-sm text-foreground transition-colors duration-(--motion-fast-duration) hover:border-input hover:bg-row-hover disabled:opacity-50"
                  >
                    <Star className="size-3.5 shrink-0 text-primary-text" aria-hidden="true" />
                    {pregunta}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!ocultarPendientes && (
          <section aria-labelledby="asistente-pendientes" className="space-y-2">
            <h4 id="asistente-pendientes" className={SECTION_TITLE}>
              Pendientes de hoy
            </h4>
            {pendientes === null ? (
              <div role="status" aria-label="Consultando pendientes" className="space-y-2">
                <Skeleton aria-hidden="true" className="h-(--menu-item-height) w-full rounded-md" />
                <Skeleton aria-hidden="true" className="h-(--menu-item-height) w-full rounded-md" />
              </div>
            ) : pendientes.length === 0 ? (
              <p className="flex min-h-(--menu-item-height) items-center gap-2 rounded-md border px-3 text-body-sm text-foreground">
                <BadgeCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
                Todo al día, sin vencimientos urgentes.
              </p>
            ) : (
              // Un solo bloque con renglones delgados en vez de una tarjeta por pendiente.
              <ul className="divide-y overflow-hidden rounded-md border bg-(--card-surface)">
                {visibles.map((pendiente) => (
                  <li key={pendiente.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onPreguntar(pendiente.consulta)}
                      className={cn("group", FILA)}
                    >
                      <span
                        className={cn(
                          "min-w-8 text-center text-label-sm",
                          pendiente.tono === "alerta" ? "text-destructive" : "text-primary-text",
                        )}
                      >
                        {NUMERO.format(pendiente.cantidad)}
                      </span>
                      <span className="min-w-0 flex-1 text-body-sm text-foreground">
                        {pendiente.texto}
                      </span>
                      <ArrowUpRight
                        className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                        aria-hidden="true"
                      />
                      <span className="sr-only">Ver detalle</span>
                    </button>
                  </li>
                ))}
                {ocultos > 0 && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setTodos(true)}
                      className={cn(
                        FILA,
                        "text-body-sm text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="min-w-8" aria-hidden="true" />
                      Ver {ocultos} más
                    </button>
                  </li>
                )}
              </ul>
            )}
          </section>
        )}

        {sugerencias.length > 0 && (
          <section aria-labelledby="asistente-sugerencias" className="space-y-2">
            <h4 id="asistente-sugerencias" className={SECTION_TITLE}>
              Puedes preguntarme
            </h4>
            <ul className="flex flex-wrap gap-2">
              {sugerencias.slice(0, SUGERENCIAS_VISIBLES).map((pregunta) => (
                <li key={pregunta}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onPreguntar(pregunta)}
                    className="flex min-h-(--control-height-sm) items-center gap-1.5 rounded-md border px-2.5 text-left text-body-sm text-muted-foreground transition-colors duration-(--motion-fast-duration) hover:border-foreground/20 hover:text-foreground disabled:opacity-50"
                  >
                    <MessageCircleQuestion className="size-3.5 shrink-0" aria-hidden="true" />
                    {pregunta}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
