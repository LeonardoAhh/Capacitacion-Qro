"use client";

import type { Competencia } from "@/lib/types/desempeno";
import { ESCALA_COMPETENCIAS } from "@/lib/types/desempeno";
import { Card } from "@/components/ui/card";
import { ChoiceToggle } from "@/components/ui/choice-toggle";
import { cn } from "@/lib/utils";

interface CompetencyRatingCardProps {
  item: Competencia;
  name: string;
  showError: boolean;
  onChange: (value: number) => void;
}

const OPCIONES = ESCALA_COMPETENCIAS.map(({ valor, etiqueta }) => ({
  value: String(valor),
  label: String(valor),
  ariaLabel: `${valor}: ${etiqueta}`,
}));

export function CompetencyRatingCard({ item, name, showError, onChange }: CompetencyRatingCardProps) {
  const pending = item.evaluada !== true;
  const selected = pending ? undefined : ESCALA_COMPETENCIAS.find(({ valor }) => valor === item.calificacion);

  return <Card className={cn("@container", showError && pending && "border-destructive/50")}>
    <div
      data-competency-pending={pending ? "true" : undefined}
      className="grid min-w-0 gap-3 p-(--card-padding) @md:grid-cols-[minmax(0,1fr)_auto] @md:items-center @md:gap-4"
    >
      <div className="min-w-0 space-y-1">
        <h3 className="text-label-sm text-foreground">{item.nombre}</h3>
        <p className="text-body-md text-foreground">{item.descripcion}</p>
      </div>
      {/* Debajo de los números, el significado de la respuesta elegida: no hay que memorizar la escala. */}
      <div className="space-y-1">
        <ChoiceToggle id={name} label={item.nombre} hideLabel className="grid-cols-5"
          value={selected ? String(selected.valor) : null} options={OPCIONES}
          onChange={value => onChange(Number(value))} />
        <p aria-hidden="true" className={cn("text-center text-body-sm", selected ? "font-medium text-foreground" : "text-muted-foreground")}>
          {selected ? `${selected.valor} · ${selected.etiqueta}` : "Sin calificar"}
        </p>
      </div>
    </div>
  </Card>;
}
