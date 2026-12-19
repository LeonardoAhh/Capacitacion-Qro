"use client";

import {
  ArrowUpRight,
  CalendarOff,
  ClipboardCheck,
  ClipboardPen,
  GraduationCap,
  HardHat,
  Megaphone,
  Shirt,
  SquareKanban,
  Star,
  SunMedium,
  UserSearch,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot";
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy";
import { SECTION_TITLE } from "@/components/ui/section-title";
import { CHANGELOG } from "@/lib/changelog";
import { DESEMPENO } from "@/lib/desempeno/presentation";
import { formatFechaCorta } from "@/lib/fechas";
import { useRole, type RoleContextType } from "@/lib/hooks/useRole";
import {
  HR_EMPLOYEES_PATH,
  HR_LEAVE_PATH,
  HR_LOCKERS_PATH,
  PLANTILLA_PATH,
  RECRUITMENT_ACTIVITIES_PATH,
  RECRUITMENT_CANDIDATES_PATH,
  SAFETY_HOME_PATH,
  TRAINING_WORKSPACE_PATH,
} from "@/lib/workspace-paths";

interface Area {
  titulo: string;
  icono: LucideIcon;
  /** Lo que consulta o cambia, en una línea; puede depender del rol. */
  texto: (rol: RoleContextType) => string;
  /** El rol tiene las herramientas de esta área (mismas rutas y permisos que lib/asistente/herramientas). */
  aplica: (rol: RoleContextType) => boolean;
}

const AREAS: readonly Area[] = [
  {
    titulo: "Empleados",
    icono: UsersRound,
    texto: (rol) => rol.canEdit
      ? "Busca personas y contratos; cambia su RG-REC-048 e imprime su formato"
      : "Busca personas, su historial y contratos a prueba",
    aplica: (rol) => rol.canAccess(HR_EMPLOYEES_PATH) || rol.canAccess(PLANTILLA_PATH),
  },
  {
    titulo: "Incidencias",
    icono: ClipboardPen,
    texto: () => "Registra retardos, omisiones e incumplimientos",
    aplica: (rol) => rol.canCapturePlantilla && rol.canAccess(HR_EMPLOYEES_PATH),
  },
  {
    titulo: "Capacitación",
    icono: GraduationCap,
    texto: () => "Cursos, horas, cumplimiento, Plan anual y DNC",
    aplica: (rol) => rol.canAccess(PLANTILLA_PATH),
  },
  {
    titulo: "Evaluaciones",
    icono: ClipboardCheck,
    texto: () => "Pendientes, objetivos y cumplimiento por departamento",
    aplica: (rol) => rol.canAccess(DESEMPENO.routes.home),
  },
  {
    titulo: "Seguridad e Higiene",
    icono: HardHat,
    texto: () => "Hallazgos de Safe Walk, accidentes y reportes",
    aplica: (rol) => rol.canAccess(SAFETY_HOME_PATH),
  },
  {
    titulo: "Lockers y uniformes",
    icono: Shirt,
    texto: () => "Asigna lockers y revisa tallas y stock",
    aplica: (rol) => rol.canManageLockers && rol.canAccess(HR_LOCKERS_PATH),
  },
  {
    titulo: "Reclutamiento",
    icono: UserSearch,
    texto: () => "Candidatos, etapas, vacantes y rutas",
    aplica: (rol) => rol.canAccess(RECRUITMENT_CANDIDATES_PATH),
  },
  {
    titulo: "Recursos Humanos",
    icono: CalendarOff,
    texto: () => "Vacaciones, reporte diario, tabulador y motivos de baja",
    aplica: (rol) => rol.canAccess(HR_LEAVE_PATH),
  },
  {
    titulo: "Kanban",
    icono: SquareKanban,
    texto: () => "Recordatorios y tareas del tablero",
    aplica: (rol) => rol.canAccess(TRAINING_WORKSPACE_PATH) || rol.canAccess(RECRUITMENT_ACTIVITIES_PATH),
  },
];

const FILA =
  "group flex min-h-(--menu-item-height) w-full items-center gap-3 px-3 py-1.5 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover disabled:opacity-50";
const BLOQUE = "divide-y overflow-hidden rounded-md border bg-(--card-surface)";

function Flecha() {
  return (
    <ArrowUpRight
      className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
      aria-hidden="true"
    />
  );
}

/**
 * Chat vacío: saludo con "Resumen de mi día" (ahí salen los pendientes), la novedad más reciente del
 * sistema y lo que el asistente puede hacer con el rol de quien lo abre; cada renglón pregunta por ello.
 */
export function AsistenteInicio({
  nombre,
  mascotState,
  saludo,
  favoritas = [],
  busy,
  onPreguntar,
}: {
  nombre: string;
  mascotState: FrogMascotState;
  saludo: string;
  /** Consultas favoritas guardadas por el usuario en Ajustes › Asistente. */
  favoritas?: readonly string[];
  busy: boolean;
  onPreguntar: (texto: string) => void;
}) {
  const rol = useRole();
  const areas = rol.loading ? [] : AREAS.filter((area) => area.aplica(rol));
  const novedad = CHANGELOG[0];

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

        {novedad && (
          <section aria-labelledby="asistente-novedades" className="space-y-2">
            <h4 id="asistente-novedades" className={SECTION_TITLE}>
              Novedades
            </h4>
            <div className={BLOQUE}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPreguntar(`¿Qué hay de nuevo en «${novedad.titulo}»?`)}
                className={FILA}
              >
                <Megaphone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-body-sm font-medium text-foreground">{novedad.titulo}</span>
                <span className="shrink-0 text-body-sm text-muted-foreground">{formatFechaCorta(novedad.fecha)}</span>
                <Flecha />
              </button>
            </div>
          </section>
        )}

        {areas.length > 0 && (
          <section aria-labelledby="asistente-capacidades" className="space-y-2">
            <h4 id="asistente-capacidades" className={SECTION_TITLE}>
              Lo que puedo hacer
            </h4>
            <ul className={BLOQUE}>
              {areas.map(({ titulo, icono: Icono, texto }) => (
                <li key={titulo}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onPreguntar(`¿Qué puedes hacer en ${titulo}? Dame ejemplos.`)}
                    className={FILA}
                  >
                    <Icono className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body-sm font-medium text-foreground">{titulo}</span>
                      <span className="block text-body-sm text-muted-foreground">{texto(rol)}</span>
                    </span>
                    <Flecha />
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
