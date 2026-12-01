import Link from "next/link"
import { ArrowRight, Building2, Camera, Check, ImagePlus, Mic, StickyNote } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SAFETY_HOME_PATH, SAFETY_WALK_CAPTURE_PATH } from "@/lib/workspace-paths"

const PASOS = [
  "Elige el área y dispara en ráfaga.",
  "Dicta una nota corta opcional tras la toma.",
  "Arma los hallazgos en un paso al volver a PC.",
] as const

/**
 * Vista de escritorio para /recorrido: explica con una maqueta minimalista del flujo móvil
 * que la captura se usa en teléfono y dirige a Safe Walk para clasificar las fotos en PC.
 */
export function WalkCaptureDesktopNotice() {
  return (
    <section
      aria-labelledby="walk-capture-solo-movil"
      className="mx-auto my-8 hidden max-w-2xl items-center gap-10 md:grid md:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-eyebrow uppercase text-muted-foreground">Walk Capture · Solo móvil</p>
          <h2 id="walk-capture-solo-movil" className="text-heading-lg text-foreground">
            Captura pensada para el recorrido en piso
          </h2>
          <p className="text-body-md text-muted-foreground">
            Abre <code className="text-code text-foreground">{SAFETY_WALK_CAPTURE_PATH}</code> desde tu teléfono para tomar fotos por área. Al subir, aparecen listas en Safe Walk.
          </p>
        </div>

        <ul className="space-y-2 border-t border-border pt-4">
          {PASOS.map(paso => (
            <li key={paso} className="flex items-start gap-2 text-body-sm text-muted-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden="true" />
              <span>{paso}</span>
            </li>
          ))}
        </ul>

        <div>
          <Button asChild size="sm">
            <Link href={SAFETY_HOME_PATH}>
              Ir a Safe Walk
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Maqueta minimalista de la pantalla móvil; puramente ilustrativa, sin elementos interactivos. */}
      <div aria-hidden="true" className="w-60 shrink-0 rounded-2xl border border-border bg-card p-2.5">
        <div className="space-y-3 rounded-xl border border-border bg-background p-3">
          <div className="mx-auto h-1 w-10 rounded-sm bg-border" />

          <div className="flex items-center justify-between">
            <span className="text-label-sm text-foreground">Walk Capture</span>
            <Mic className="size-4 text-muted-foreground" />
          </div>

          <div className="inline-flex items-center overflow-hidden rounded-md border border-border bg-card text-body-sm">
            <span className="inline-flex items-center gap-1 border-r border-border px-2 py-1 text-muted-foreground">
              <Building2 className="size-3.5" />
              Área
            </span>
            <span className="px-2 py-1 font-medium text-foreground">PRODUCCIÓN</span>
          </div>

          <div className="space-y-1.5">
            <p className="text-eyebrow uppercase text-muted-foreground">Producción · 6</p>
            <div className="grid grid-cols-3 gap-1.5">
              {[0, 1, 2, 3, 4, 5].map(indice => (
                <div
                  key={indice}
                  className="relative grid aspect-square place-items-center rounded-md border border-border bg-muted text-muted-foreground/50"
                >
                  <Camera className="size-4" />
                  {indice === 0 && (
                    <span className="absolute bottom-1 left-1 grid size-4 place-items-center rounded-sm border border-border bg-card text-foreground">
                      <StickyNote className="size-2.5" />
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 border-t border-border pt-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground">
              <ImagePlus className="size-4" />
            </span>
            <span className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-primary px-2.5 text-body-sm font-medium text-primary-foreground">
              <Camera className="size-3.5" />
              Tomar foto
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
