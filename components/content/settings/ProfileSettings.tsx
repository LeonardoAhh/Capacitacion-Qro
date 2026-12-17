"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { cerrarAjustes } from "@/lib/ajustes"
import { abrirConfiguracionCuenta } from "@/lib/cuenta-setup"
import { useProfile } from "@/lib/hooks/useProfile"
import { useUser } from "@/lib/hooks/useUser"
import { notify } from "@/lib/notify"
import { profileSchema, type ProfileFormData } from "@/lib/validations/profile"
import { AvatarPicker } from "./AvatarPicker"
import { SettingsRow } from "./SettingsPrimitives"

const FIELDS: { name: "firstName" | "lastName" | "displayName"; label: string; hint?: string }[] = [
  { name: "firstName", label: "Nombre" },
  { name: "lastName", label: "Apellidos" },
  { name: "displayName", label: "Nombre visible", hint: "Así te ven los demás en la app." },
]

/** Perfil: foto o avatar de galería y datos personales. El correo solo se muestra. */
export function ProfileSettings() {
  const { user } = useUser()
  const { profile, loading, updateProfile, uploadAvatar } = useProfile(user?.id)
  const [saveError, setSaveError] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { firstName: "", lastName: "", displayName: "", email: "", language: "en", dateFormat: "mm-dd-yyyy" },
  })

  useEffect(() => {
    if (!profile) return
    reset({
      firstName: profile.firstName,
      lastName: profile.lastName,
      displayName: profile.displayName,
      email: profile.email,
      language: profile.language || "en",
      dateFormat: profile.dateFormat || "mm-dd-yyyy",
    })
  }, [profile, reset])

  const onSubmit = async (data: ProfileFormData) => {
    setSaveError(null)
    const result = await updateProfile(data, { silent: true })
    if (result.success) notify.success("Perfil guardado")
    else setSaveError(result.error || "No se pudo guardar. Inténtalo de nuevo.")
  }

  const handleUploadAvatar = async (file: File) => {
    const result = await uploadAvatar(file)
    if (result.success) notify.success("Foto actualizada")
    return result
  }

  const handleSelectAvatar = async (url: string) => {
    const result = await updateProfile({ avatar: url }, { silent: true })
    if (result.success) notify.success(url ? "Avatar actualizado" : "Avatar quitado")
    return result
  }

  const handleOpenGuide = () => {
    cerrarAjustes()
    abrirConfiguracionCuenta()
  }

  if (loading || !profile) {
    return (
      <div className="space-y-3" aria-label="Cargando perfil">
        <Skeleton className="size-14 rounded-full" />
        {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
      </div>
    )
  }

  const initials = `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`.toUpperCase() || "?"

  return (
    <div className="space-y-6">
      <AvatarPicker
        value={profile.avatar}
        initials={initials}
        onUploadFile={handleUploadAvatar}
        onSelectUrl={handleSelectAvatar}
        disabled={isSubmitting}
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 border-t border-border pt-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map(({ name, label, hint }) => {
            const error = errors[name]?.message
            return (
              <Field key={name} label={label} error={error} hint={error ? undefined : hint}>
                <Input id={name} {...register(name)} />
              </Field>
            )
          })}
          <Field label="Correo">
            <Input id="email" type="email" value={user?.email || ""} readOnly className="bg-muted/40 text-muted-foreground" />
          </Field>
        </div>

        <InlineError>{saveError}</InlineError>

        <div className="flex justify-end gap-2">
          {isDirty && <Button type="button" variant="ghost" size="sm" onClick={() => reset()} disabled={isSubmitting}>Descartar</Button>}
          <Button type="submit" size="sm" disabled={isSubmitting || !isDirty}>
            {isSubmitting && <Spinner />}
            Guardar
          </Button>
        </div>
      </form>

      <div className="border-t border-border pt-2">
        <SettingsRow
          label="Guía de configuración"
          description="Recorre paso a paso tu perfil, avatar, contraseña y apariencia."
        >
          <Button type="button" variant="outline" size="sm" onClick={handleOpenGuide}>
            Abrir guía
          </Button>
        </SettingsRow>
      </div>
    </div>
  )
}
