"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Cierre de cada paso, al final del contenido: Atrás a la izquierda y Siguiente / Guardar a la
 * derecha; junto a este, el avance del paso o lo que falta si se intentó avanzar.
 */
export function EvaluationNavBar({ back, next, done, total, error }: {
  back: ReactNode;
  next: ReactNode;
  done: number;
  total: number;
  error: string;
}) {
  const message = error || (total > 1 ? `${done}/${total} respondidos` : "");
  return <div role="group" aria-label="Navegación de la evaluación" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
    {back}
    <p role={error ? "alert" : "status"}
      className={cn("order-first w-full text-body-sm tabular-nums sm:order-none sm:w-auto sm:flex-1 sm:text-right", error ? "text-destructive" : "text-muted-foreground", !message && "max-sm:hidden")}>
      {message}
    </p>
    <div className="ml-auto sm:ml-0">{next}</div>
  </div>;
}
