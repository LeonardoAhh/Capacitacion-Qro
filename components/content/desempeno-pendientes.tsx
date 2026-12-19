"use client";

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { EvaluationWorkspace } from "./desempeno/workspace";
import { AvisoCierreRecepcion } from "./desempeno/aviso-cierre-recepcion";
import { MOTION } from "@/lib/motion"
import { useEvaluationReducedMotion } from "./desempeno/use-evaluation-motion";
import { PendingLegend, VistaMensual } from "./desempeno/pending-monthly";
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar";
import { useState } from "react";
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, UserPlus, CalendarRange } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePendingEvals } from "@/lib/hooks/usePendingEvals";
import { useSemestralPendientes } from "@/lib/hooks/useSemestralPendientes";
import { getPeriodosSemestralesRecientes } from "@/lib/catalogo";
import { semestreAEvaluar } from "@/lib/desempeno/ventana-entrega";
import { useRecepcionFisicos } from "@/lib/hooks/useRecepcionFisicos";
import DesempenoSemestralPendientes from "./desempeno-semestral-pendientes";
type Vista = "mensual" | "semestral";

function leerSearchUrl(): string {
  try {
    return window.location.search
  } catch {
    return ""
  }
}

const normalizarDepto = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();

export default function DesempenoPendientes() {
  const {
    loading,
    deptGroups,
    totalEmployees,
    cargar,
  } = usePendingEvals(undefined, true, { conListos: true });
  const urlSearch = useLecturaNavegador(leerSearchUrl, "");
  const urlParams = new URLSearchParams(urlSearch);
  const urlVistaRaw = urlParams.get("vista");
  const urlVista: Vista | null = urlVistaRaw === "semestral" || urlVistaRaw === "mensual" ? urlVistaRaw : null;
  const urlDepartamento = urlParams.get("departamento")?.trim() || null;
  const [vistaElegida, setVista] = useState<Vista | null>(null);
  const vista: Vista = vistaElegida ?? urlVista ?? "mensual";
  const reducedMotion = useEvaluationReducedMotion();
  // RLS limita los departamentos del evaluador.
  // Por defecto, el semestre que corresponde evaluar (en la recepción, el que acaba de cerrar).
  const periodosSemestrales = getPeriodosSemestralesRecientes();
  const recepcion = useRecepcionFisicos();
  const [periodoElegido, setPeriodoSemestral] = useState<string | null>(null);
  const periodoSemestral = periodoElegido ?? (recepcion ? semestreAEvaluar(recepcion) : "");
  const semestrales = useSemestralPendientes(periodoSemestral, null, vista === "semestral" && periodoSemestral !== "");
  // The first available department is the default page for each view.
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const urlMonthlyMatch = urlDepartamento
    ? deptGroups.find(g => normalizarDepto(g.departamento).includes(normalizarDepto(urlDepartamento)))?.departamento ?? null
    : null;
  const currentTab = deptGroups.some(group => group.departamento === activeTab)
    ? activeTab
    : urlMonthlyMatch ?? deptGroups[0]?.departamento ?? null;
  const monthlyIndex = deptGroups.findIndex(group => group.departamento === currentTab);
  const [monthlyDirection, setMonthlyDirection] = useState<-1 | 1>(1);
  const [semestralTab, setSemestralTab] = useState<string | null>(null);
  const urlSemestralMatch = urlDepartamento
    ? semestrales.deptGroups.find(g => normalizarDepto(g.departamento).includes(normalizarDepto(urlDepartamento)))?.departamento ?? null
    : null;
  const currentSemestralTab = semestrales.deptGroups.some(group => group.departamento === semestralTab)
    ? semestralTab
    : urlSemestralMatch ?? semestrales.deptGroups[0]?.departamento ?? null;
  const semestralIndex = semestrales.deptGroups.findIndex(group => group.departamento === currentSemestralTab);
  const [semestralDirection, setSemestralDirection] = useState<-1 | 1>(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const currentSelectedId = deptGroups.find(group => group.departamento === currentTab)?.items.some(item => item.dbId === selectedId)
    ? selectedId
    : null;
  // El contenido entra desde el lado del departamento elegido, como antes con las flechas.
  const elegirMensual = (departamento: string) => {
    const index = deptGroups.findIndex(group => group.departamento === departamento);
    if (index < 0 || index === monthlyIndex) return;
    setMonthlyDirection(index > monthlyIndex ? 1 : -1);
    setActiveTab(departamento);
    setSelectedId(null);
  };
  const elegirSemestral = (departamento: string) => {
    const index = semestrales.deptGroups.findIndex(group => group.departamento === departamento);
    if (index < 0 || index === semestralIndex) return;
    setSemestralDirection(index > semestralIndex ? 1 : -1);
    setSemestralTab(departamento);
  };
  // Periodo (solo Semestrales) y departamento como filtros fijos: siempre hay uno elegido, igual que en Inicio.
  // El departamento aparece con más de uno.
  const barraFiltros = ({ grupos, actual, onElegir, periodo }: {
    grupos: { departamento: string }[];
    actual: string | null;
    onElegir: (departamento: string) => void;
    periodo?: boolean;
  }) => {
    const conDepartamento = grupos.length > 1 && actual !== null;
    const campos: FilterFieldDef[] = [
      ...(periodo ? [{
        id: "periodo", label: "Periodo", icon: <CalendarRange aria-hidden="true" />, operators: [],
        options: periodosSemestrales.map((valor, index) => ({ value: valor, label: index === 0 ? `${valor} · Actual` : valor })),
      }] : []),
      ...(conDepartamento ? [{
        id: "departamento", label: "Departamento", icon: <Building2 aria-hidden="true" />, operators: [],
        options: grupos.map(group => ({ value: group.departamento, label: nombrePropio(group.departamento) })),
      }] : []),
    ];
    if (campos.length === 0) return null;
    const valor: Filter[] = [
      ...(periodo ? [{ id: "periodo", field: "periodo", operator: "is", values: [periodoSemestral], locked: true } satisfies Filter] : []),
      ...(conDepartamento ? [{ id: "departamento", field: "departamento", operator: "is", values: [actual], locked: true } satisfies Filter] : []),
    ];
    return <FilterBar hideAdd aria-label="Filtros" fields={campos} value={valor} onChange={next => {
      const siguientePeriodo = next.find(filter => filter.field === "periodo")?.values[0];
      if (siguientePeriodo && siguientePeriodo !== periodoSemestral) { setPeriodoSemestral(siguientePeriodo); return; }
      const elegido = next.find(filter => filter.field === "departamento")?.values[0];
      if (elegido) onElegir(elegido);
    }} />;
  };
  // Sin contenedor envolvente: a la izquierda el tipo de evaluación y sus filtros; a la derecha, la leyenda.
  return <EvaluationWorkspace>
      {vista === "semestral" && <AvisoCierreRecepcion />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Tabs value={vista} onValueChange={(value) => setVista(value as Vista)} className="w-full sm:w-auto">
          <TabsList aria-label="Tipo de evaluación" className="max-sm:grid max-sm:w-full max-sm:grid-cols-2">
            <TabsTrigger value="mensual">
              <UserPlus aria-hidden="true" />
              Nuevo ingreso
            </TabsTrigger>
            <TabsTrigger value="semestral">
              <CalendarRange aria-hidden="true" />
              Semestrales
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {vista === "mensual" && !loading && monthlyIndex >= 0 && barraFiltros({ grupos: deptGroups, actual: currentTab, onElegir: elegirMensual })}
        {/* El periodo sigue a la vista mientras carga, para poder cambiarlo sin esperar. */}
        {vista === "semestral" && barraFiltros({
          grupos: semestrales.loading || semestralIndex < 0 ? [] : semestrales.deptGroups,
          actual: currentSemestralTab, onElegir: elegirSemestral, periodo: true,
        })}
        {vista === "mensual" && !loading && totalEmployees > 0 && <div className="ml-auto"><PendingLegend /></div>}
      </div>

      {/* Contenido por vista: misma entrada y salida para las dos. */}
      <AnimatePresence mode="wait">
        <motion.div key={vista} initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }} transition={{ duration: MOTION.base, ease: MOTION.easeOut }}>
          {vista === "semestral"
            ? <DesempenoSemestralPendientes periodo={periodoSemestral} loading={semestrales.loading} deptGroups={semestrales.deptGroups} activeTab={currentSemestralTab} direction={semestralDirection} />
            : <VistaMensual loading={loading} deptGroups={deptGroups} totalEmployees={totalEmployees} activeTab={currentTab} direction={monthlyDirection} selectedId={currentSelectedId} onSelectId={setSelectedId} onRecargar={() => void cargar()} />}
        </motion.div>
      </AnimatePresence>
  </EvaluationWorkspace>;
}
