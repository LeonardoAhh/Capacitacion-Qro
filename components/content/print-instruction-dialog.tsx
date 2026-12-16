"use client"

const PRINT_GUIDE = {
  title: "Preparar impresión",
  description: "Al continuar se abrirá la ventana de impresión. Antes de imprimir, revisa estos ajustes para conservar el formato del documento.",
  steps: [
    {
      title: "Abre las opciones de impresión",
      description: "En Chrome o Edge, despliega Más opciones de configuración y busca Opciones.",
    },
    {
      title: "Desmarca Encabezados y pies de página",
      description: "Así evitas que el navegador añada la dirección del sitio y la fecha al documento. El código y la revisión del formato se conservan.",
    },
  ],
  note: "La ubicación y el nombre de estas opciones pueden variar según el navegador o el dispositivo.",
} as const

/** Título de la vista de impresión. */
export const PRINT_GUIDE_TITLE = PRINT_GUIDE.title

/** Ajustes a revisar antes de imprimir; se muestra como vista dentro de la ficha que imprime. */
export function PrintInstructions() {
  return (
    <div>
      <p className="text-body-md text-muted-foreground">{PRINT_GUIDE.description}</p>
      <ol className="mt-4 space-y-3" aria-label="Ajustes antes de imprimir">
        {PRINT_GUIDE.steps.map((step, index) => (
          <li key={step.title} className="flex items-start gap-3">
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-eyebrow text-muted-foreground">
              {index + 1}
            </span>
            <div className="min-w-0 space-y-1">
              <h3 className="text-label-sm text-foreground">{step.title}</h3>
              <p className="text-body-md text-muted-foreground">{step.description}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-md bg-muted p-3 text-body-sm text-muted-foreground">{PRINT_GUIDE.note}</p>
    </div>
  )
}
