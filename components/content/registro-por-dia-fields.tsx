"use client"

import { Info } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatCount, formatMinutes, MAX_CANTIDAD, tipoLabels } from "@/lib/plantilla/registros-por-dia"
import type { CapturaPorDia } from "@/components/content/registro-por-dia-captura"

/**
 * Campos de la captura de un día en el asistente de Incidencias; el estado y el guardado
 * viven en useCapturaPorDia. Enter en un campo guarda.
 */
export function RegistroPorDiaFields({ captura, formId }: { captura: CapturaPorDia; formId: string }) {
  const { config, saving, date, count, minutes, tipos, existing, error, selectDate, setCount, setMinutes, setTipos, save } = captura
  const existingId = `${formId}-existente`
  const errorId = `${formId}-error`
  const describedBy = [existing && existingId, error && errorId].filter(Boolean).join(" ") || undefined
  const existingDetail = existing
    ? config.conMinutos ? formatMinutes(existing.minutos) : tipoLabels(config, existing.tipos).join(", ")
    : ""
  const existingLabel = existing
    ? existingDetail ? `${formatCount(existing.cantidad, config)} (${existingDetail})` : formatCount(existing.cantidad, config)
    : null

  return (
    <form
      id={formId}
      onSubmit={event => {
        event.preventDefault()
        void save()
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={config.conMinutos || config.tipos ? "min-w-0 space-y-2 sm:col-span-2" : "min-w-0 space-y-2"}>
          <Label htmlFor={`${formId}-fecha`}>Fecha</Label>
          <DateTextInput
            id={`${formId}-fecha`}
            required
            value={date}
            onValueChange={selectDate}
            disabled={saving}
          />
        </div>
        {config.tipos ? (
          // Un tipo por omisión: la cantidad del día es cuántos se marcan.
          <fieldset className="min-w-0 space-y-2 sm:col-span-2" aria-describedby={describedBy}>
            <legend className="text-label-sm text-foreground">Tipos del día</legend>
            <div className="grid gap-x-4 sm:grid-cols-2">
              {config.tipos.map(tipo => {
                const checkboxId = `${formId}-tipo-${tipo.value}`
                return (
                  <label key={tipo.value} htmlFor={checkboxId} className="flex min-h-(--control-height) cursor-pointer items-center gap-2 text-body-md text-foreground">
                    <Checkbox
                      id={checkboxId}
                      checked={tipos.includes(tipo.value)}
                      disabled={saving}
                      onCheckedChange={value => setTipos(value === true
                        ? [...tipos, tipo.value]
                        : tipos.filter(item => item !== tipo.value))}
                    />
                    {tipo.label}
                  </label>
                )
              })}
            </div>
          </fieldset>
        ) : (
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${formId}-cantidad`}>Cantidad total del día</Label>
            <Input
              id={`${formId}-cantidad`}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_CANTIDAD}
              step={1}
              required
              value={count}
              onChange={event => setCount(event.target.value)}
              disabled={saving}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={describedBy}
              className="tabular-nums"
            />
          </div>
        )}
        {config.conMinutos && <div className="min-w-0 space-y-2">
          <Label htmlFor={`${formId}-minutos`}>Minutos totales del día</Label>
          <Input
            id={`${formId}-minutos`}
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_CANTIDAD}
            step={1}
            required
            value={minutes}
            onChange={event => setMinutes(event.target.value)}
            disabled={saving}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className="tabular-nums"
          />
        </div>}
      </div>

      {existingLabel && (
        <p id={existingId} role="status" className="flex items-start gap-2 rounded-md bg-muted p-3 text-body-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Ya hay {existingLabel} este día. {config.tipos ? "Marca todos los tipos del día." : "Si hubo reincidencia, captura el nuevo total."}
        </p>
      )}
      {error && <p id={errorId} role="alert" className="text-body-sm text-destructive">{error}</p>}
      {/* Enter en un campo envía el formulario. */}
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form>
  )
}
