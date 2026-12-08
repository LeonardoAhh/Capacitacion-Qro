import * as React from "react"

import { cn } from "@/lib/utils"

// text-body-lg en móvil evita el zoom automático de iOS; body-md desde md.
const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "ui-field flex h-(--control-height) w-full min-w-0 rounded-md border border-input bg-card px-3 py-1 text-body-lg text-foreground transition-colors hover:border-muted-foreground file:cursor-pointer file:border-0 file:bg-transparent file:text-body-md file:font-medium file:text-foreground placeholder:text-muted-foreground read-only:bg-muted read-only:text-muted-foreground read-only:hover:border-input aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:opacity-50 md:text-body-md",
          (type === "number" || type === "date") && "tabular-nums",
          type === "date" && "appearance-none leading-tight py-0",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
