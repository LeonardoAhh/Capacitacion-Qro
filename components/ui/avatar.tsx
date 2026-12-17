"use client"

import * as React from "react"
import * as AvatarPrimitive from "@radix-ui/react-avatar"
import Avvvatars from "avvvatars-react"

import { parsearAvvvatar } from "@/lib/avatars"
import { cn } from "@/lib/utils"

const Avatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full",
      className
    )}
    {...props}
  />
))
Avatar.displayName = AvatarPrimitive.Root.displayName

const AvatarImage = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    className={cn("aspect-square h-full w-full", className)}
    {...props}
  />
))
AvatarImage.displayName = AvatarPrimitive.Image.displayName

const AvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-full bg-muted",
      className
    )}
    {...props}
  />
))
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName

interface UserAvatarProps {
  /** Foto subida (URL) o avatar de Avvvatars (`avvvatar:shape:...` / `avvvatar:character:...`). */
  src?: string | null
  /** Iniciales de respaldo (también usadas cuando el estilo es `character`). */
  initials?: string
  /** Tamaño en píxeles (coincide con el contenedor Avatar). */
  size?: number
  /** Contenido de respaldo personalizado cuando no hay imagen ni Avvvatar. */
  fallback?: React.ReactNode
  className?: string
  fallbackClassName?: string
}

/**
 * Avatar de usuario unificado: soporta fotos reales y avatares generados con `avvvatars-react`
 * desde una sola primitiva para barra superior, Kanban, Ajustes y guía de cuenta.
 */
function UserAvatar({
  src,
  initials = "?",
  size = 40,
  fallback,
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const avvvatar = parsearAvvvatar(src)

  if (avvvatar) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <Avvvatars
          value={avvvatar.seed}
          style={avvvatar.style}
          displayValue={avvvatar.style === "character" ? initials : undefined}
          size={size}
        />
      </span>
    )
  }

  return (
    <Avatar aria-hidden="true" className={className} style={{ width: size, height: size }}>
      {src && <AvatarImage src={src} alt="" className="object-cover" />}
      <AvatarFallback className={fallbackClassName}>{fallback ?? initials}</AvatarFallback>
    </Avatar>
  )
}

export { Avatar, AvatarImage, AvatarFallback, UserAvatar }
