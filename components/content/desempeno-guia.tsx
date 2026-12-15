"use client";

import { useState } from "react";
import { ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell";
import { EvaluationTutorial, TUTORIAL_STEPS_COUNT } from "./desempeno/evaluation-tutorial";

interface DesempenoGuiaProps {
  open: boolean;
  onClose: () => void;
}

/** Práctica de evaluación con datos ficticios. Se abre a petición (Guía o aviso de práctica) y se cierra con Escape o ✕. */
export function DesempenoGuia({ open, onClose }: DesempenoGuiaProps) {
  const [step, setStep] = useState(1);

  const handleClose = () => {
    setStep(1);
    onClose();
  };

  return (
    // Un clic fuera no descarta el avance de la práctica; Escape y ✕ sí cierran.
    <ResponsiveShell open={open} onClose={handleClose} size="lg" contentClassName="overflow-hidden sm:max-h-[90dvh]" cerrarAlTocarFuera={false}
      title="Práctica de evaluación" description="Practica cada sección de una evaluación con datos ficticios. Ningún dato se guarda.">
      <ModalHeader title="Práctica de evaluación" step={{ current: step, total: TUTORIAL_STEPS_COUNT }} onClose={handleClose} />
      <EvaluationTutorial onFinish={handleClose} onStepChange={setStep} />
    </ResponsiveShell>
  );
}
