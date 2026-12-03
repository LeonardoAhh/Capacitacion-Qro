"use client"

import type { ButtonHTMLAttributes, ReactNode } from "react"
import { BadgeCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { LOGIN, loginStyles } from "@/lib/login/presentation"
import { cn } from "@/lib/utils"

export type LoginSubmitStatus = "idle" | "loading" | "success" | "error"

interface LoginSubmitButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  status: LoginSubmitStatus
  children: ReactNode
}

export function LoginSubmitButton({ status, children, className, ...props }: LoginSubmitButtonProps) {
  const isLoading = status === "loading"
  const isSuccess = status === "success"

  return (
    <Button
      type="submit"
      className={cn(loginStyles.submit, className)}
      disabled={isLoading || isSuccess}
      aria-busy={isLoading}
      {...props}
    >
      {isLoading && <Spinner />}
      {isSuccess && <BadgeCheck className="size-4" aria-hidden="true" />}
      <span>{isLoading ? LOGIN.submitting : isSuccess ? LOGIN.success : status === "error" ? LOGIN.retry : children}</span>
    </Button>
  )
}
