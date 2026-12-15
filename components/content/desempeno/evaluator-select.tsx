"use client";

import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DESEMPENO } from "@/lib/desempeno/presentation";
import { getGruposEvaluadores } from "@/lib/desempeno/evaluadores";
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional";
import { Pista } from "@/components/ui/tooltip"

/** Radix Select supplies keyboard navigation, focus restoration and option semantics. */
export function ComboboxEvaluador({
  value,
  onChange,
  puestoEvaluado,
  nombreEvaluado,
  numeroEvaluado,
  invalid
}: {
  value: string;
  onChange: (value: string) => void;
  puestoEvaluado?: string;
  nombreEvaluado?: string;
  numeroEvaluado?: string;
  invalid?: boolean;
}) {
  const { catalogo, loading } = useCatalogoOrganizacional();
  const grupos = getGruposEvaluadores({ catalogo, puesto: puestoEvaluado, evaluado: nombreEvaluado, numeroEvaluado, actual: value });
  return <Select value={value} onValueChange={onChange}>
    <Pista texto={value || undefined}><SelectTrigger loading={loading} aria-label={DESEMPENO.fields.evaluator} aria-invalid={invalid || undefined} className="w-full min-w-0 sm:max-w-sm"><SelectValue placeholder="Selecciona evaluador…" /></SelectTrigger></Pista>
    <SelectContent>
      {grupos.map(({ grupo, evaluadores }) => <SelectGroup key={grupo}>
          <SelectLabel>{grupo}</SelectLabel>
          {evaluadores.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
      </SelectGroup>)}
  </SelectContent>
</Select>;
}
