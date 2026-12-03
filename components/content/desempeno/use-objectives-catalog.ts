"use client";

import { useMemo, useState } from "react";
import { DEFAULT_OBJETIVOS_POR_TIPO } from "@/lib/types/desempeno";
import { objetivosDePuesto } from "@/lib/desempeno/objetivos-catalogo";
import { getTipoDesempenoByPuesto } from "@/lib/catalogo";
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional";

/** Estado del catálogo de objetivos: el puesto elegido y sus objetivos SMART. */
export function useObjectivesCatalog() {
  const { catalogo, loading } = useCatalogoOrganizacional();
  const departamentos = useMemo(() => Object.entries(catalogo.jerarquia), [catalogo]);
  const [puesto, setPuesto] = useState("");
  const tipoLabel = puesto ? getTipoDesempenoByPuesto(puesto, catalogo) : null;
  const propios = puesto ? objetivosDePuesto(puesto) : undefined;
  const hasPuestoObjetivos = !!propios;
  // Sin objetivos propios del puesto se usan los generales de su tipo de evaluación.
  const objetivos = !puesto ? [] : propios ?? DEFAULT_OBJETIVOS_POR_TIPO[getTipoDesempenoByPuesto(puesto, catalogo)];
  return { departamentos, loading, puesto, setPuesto, tipoLabel, hasPuestoObjetivos, objetivos };
}

export type ObjectivesCatalogContext = ReturnType<typeof useObjectivesCatalog>;
