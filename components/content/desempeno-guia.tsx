"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EvaluationTutorial, TUTORIAL_STEPS_COUNT } from "./desempeno/evaluation-tutorial";
import { useEvaluationReducedMotion } from "./desempeno/use-evaluation-motion";
import { cn } from "@/lib/utils";

interface DesempenoGuiaProps {
  open: boolean;
  onClose: () => void;
}

/** Práctica de evaluación con datos ficticios. Se abre a petición (Guía o aviso de práctica) y se cierra con Escape o ✕. */
export function DesempenoGuia({ open, onClose }: DesempenoGuiaProps) {
  const [step, setStep] = useState(1);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useEvaluationReducedMotion();

  const handleClose = () => {
    setStep(1);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen) handleClose(); }}>
      <DialogContent
        raw
        size="lg"
        className={cn("overflow-hidden sm:max-h-[90dvh]", reducedMotion && "!animate-none")}
        // Un clic fuera no descarta el avance de la práctica; Escape y ✕ sí cierran.
        onPointerDownOutside={event => event.preventDefault()}
        onOpenAutoFocus={event => {
          event.preventDefault();
          previousFocusRef.current = document.activeElement as HTMLElement | null;
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          previousFocusRef.current?.focus();
        }}
      >
        <header className="flex shrink-0 items-center gap-4 border-b bg-card px-4 py-1 sm:px-6">
          <DialogTitle ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 text-heading-md text-foreground">
            Práctica de evaluación
          </DialogTitle>
          <DialogDescription className="sr-only">
            Practica cada sección de una evaluación con datos ficticios. Ningún dato se guarda.
          </DialogDescription>
          <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground" aria-live="polite">
            Paso {step} de {TUTORIAL_STEPS_COUNT}
          </span>
          <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={handleClose} aria-label="Salir de la práctica">
            <X aria-hidden="true" />
          </Button>
        </header>
        <EvaluationTutorial onFinish={handleClose} onStepChange={setStep} />
      </DialogContent>
    </Dialog>
  );
}
