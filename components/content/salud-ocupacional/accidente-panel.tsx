import { ChevronRight, BadgeCheck, CircleDashed } from "lucide-react"
import { FloatingDetailPanel, type FloatingDetailNavigation } from "@/components/ui/floating-detail-panel"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { ATENCIONES, SEGUIMIENTO, SEVERIDADES, type Accidente, type Severidad } from "@/lib/salud-ocupacional"
import { cn } from "@/lib/utils"
import { Cajetin } from "@/components/ui/cajetin"
import { RecordField } from "@/components/ui/record-field"
import { SECTION_TITLE } from "@/components/ui/section-title"

const dias = (count: number) => `${count} ${count === 1 ? "día" : "días"}`

const SEVERIDAD_TEXTO: Record<Severidad, string> = {
  alta: "text-destructive",
  media: "text-warning-deep",
  baja: "text-success",
}


function incapacidadTexto(accidente: Accidente) {
  if (!accidente.riesgoTrabajo) return "No aplica"
  if (accidente.incapacidad && accidente.diasIncapacidad) return dias(accidente.diasIncapacidad)
  return accidente.incapacidad === false ? "Sin incapacidad" : <span className="font-normal text-muted-foreground">Sin registrar</span>
}

/** Atención plana sin tarjeta anidada: ícono tintado a la izquierda y seguimiento o reposo a la derecha. */
function AtencionItem({ atencion, accidente }: { atencion: (typeof ATENCIONES)[number]; accidente: Accidente }) {
  const pasos = SEGUIMIENTO[atencion.value] ?? []
  const hechos = pasos.filter(paso => accidente[paso.key]).length
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={cn("grid size-9 shrink-0 place-items-center rounded-md border border-border bg-card", atencion.text)}
      >
        <atencion.icon className="size-4" />
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-label-sm text-foreground">{atencion.label}</p>
          {pasos.length > 0 && (
            <span className={cn("shrink-0 text-body-sm", hechos === pasos.length ? "text-success" : "text-muted-foreground")}>
              {hechos === pasos.length ? "Completo" : `${hechos} de ${pasos.length}`}
            </span>
          )}
        </div>
        {atencion.value === "servicio_medico" ? (
          <p className="text-body-sm text-muted-foreground">
            {accidente.diasReposo ? `${dias(accidente.diasReposo)} de reposo · ${accidente.reposoConGoce ? "con" : "sin"} goce de sueldo` : "Sin días de reposo"}
          </p>
        ) : (
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {pasos.map((paso, index) => {
              const hecho = accidente[paso.key]
              const Icono = hecho ? BadgeCheck : CircleDashed
              return (
                <li key={paso.key} className={cn("flex items-center gap-1.5 text-body-sm", hecho ? "text-foreground" : "text-muted-foreground")}>
                  {index > 0 && <ChevronRight aria-hidden="true" className="mr-0.5 size-3.5 shrink-0 text-muted-foreground" />}
                  <Icono aria-hidden="true" className={cn("size-4 shrink-0", hecho && "text-success")} />
                  {paso.label}
                  <span className="sr-only">{hecho ? ", cumplido" : ", pendiente"}</span>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </li>
  )
}

/**
 * Detalle de solo lectura en el panel flotante centrado sobre la tabla del día (hoja inferior en
 * celular), como en Safe Walk; ‹ › recorre los accidentes del día. Editar va en el menú de la fila.
 */
export function AccidentePanel({ accidente, navigation, onClose }: {
  accidente: Accidente
  navigation: FloatingDetailNavigation
  onClose: () => void
}) {
  const atenciones = ATENCIONES.filter(atencion => accidente.atenciones.includes(atencion.value))
  const severidad = SEVERIDADES.find(item => item.value === accidente.severidad)

  return (
    <FloatingDetailPanel
      title={`Accidente de ${accidente.colaborador}`}
      description="Detalle del accidente"
      onClose={onClose}
      navigation={navigation}
      header={
        <div className="grid gap-1">
          <p className="text-body-sm text-muted-foreground">
            #{accidente.numeroEmpleado} · {formatDiaCompleto(accidente.fecha)}
          </p>
          <h2 className="break-words text-heading-md text-foreground sm:text-heading-lg">{accidente.colaborador}</h2>
        </div>
      }
    >
      <div className="space-y-6 px-(--card-padding) pb-(--card-padding)">
        <Cajetin>
          <RecordField label="Severidad">
            <span className={cn("inline-flex items-center gap-2", severidad ? SEVERIDAD_TEXTO[severidad.value] : "text-muted-foreground")}>
              {severidad && <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-sm", severidad.dot)} />}
              {severidad ? severidad.label : "Sin registrar"}
            </span>
          </RecordField>
          <RecordField label="Riesgo de trabajo">{accidente.riesgoTrabajo ? "Sí" : "No"}</RecordField>
          <RecordField label="Reporte">
            {accidente.reporteGenerado ? "Generado" : <span className="text-warning-deep">Pendiente</span>}
          </RecordField>
          <RecordField label="Incapacidad">{incapacidadTexto(accidente)}</RecordField>
        </Cajetin>

        <section aria-labelledby="accidente-relato-title" className="space-y-2">
          <h3 id="accidente-relato-title" className={SECTION_TITLE}>¿Qué ocurrió?</h3>
          <p className="whitespace-pre-wrap break-words text-body-md text-foreground">{accidente.descripcion}</p>
        </section>

        <section aria-labelledby="accidente-atencion-title" className="space-y-3">
          <h3 id="accidente-atencion-title" className={SECTION_TITLE}>Atención recibida</h3>
          {atenciones.length ? (
            <ul className="grid gap-3">
              {atenciones.map(atencion => <AtencionItem key={atencion.value} atencion={atencion} accidente={accidente} />)}
            </ul>
          ) : (
            <p className="text-body-md text-muted-foreground">Sin atención</p>
          )}
        </section>
      </div>
    </FloatingDetailPanel>
  )
}
