"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>
>(({ className, value, ...props }, ref) => (
  <ProgressPrimitive.Root
    ref={ref}
    className={cn(
      "relative h-2 w-full overflow-hidden rounded-sm bg-muted",
      className
    )}
    {...props}
  >
    <ProgressPrimitive.Indicator
      // Se llena como material entrando al molde: navy con el frente cian (.frente-material) que frena suave.
      className="frente-material h-full w-full flex-1 bg-primary transition-transform duration-(--motion-layout-duration) ease-(--motion-ease-out)"
      style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
    />
  </ProgressPrimitive.Root>
))
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
