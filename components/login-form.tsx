"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { BadgeAlert, Eye, EyeOff } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { supabase } from "@/lib/supabase/client"
import { LoginSubmitButton, type LoginSubmitStatus } from "@/components/login-submit-button"
import LoginWelcome from "@/components/login-welcome"
import { LOGIN, loginStyles } from "@/lib/login/presentation"
import { APP_TRANSITION_EXIT_MS, useAppReducedMotion } from "@/components/app-transition"

type LoginErrorField = "email" | "password" | "credentials" | null

/** Dominios internos aceptados cuando se inicia sesión solo con usuario (sin @). */
const DEFAULT_LOGIN_DOMAINS = ["vinoplastic.com", "adm.com"] as const
const LAST_DOMAIN_KEY = "login-last-domain"

function isNetworkFailure(err: unknown): boolean {
  const message = ((err as { message?: string } | null)?.message ?? "").toLowerCase()
  return (
    (typeof navigator !== "undefined" && !navigator.onLine) ||
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed")
  )
}

function isRateLimitFailure(err: unknown): boolean {
  const e = err as { code?: string; message?: string; status?: number } | null
  const message = (e?.message ?? "").toLowerCase()
  return e?.status === 429 || e?.code === "over_request_rate_limit" || message.includes("rate limit")
}

function isInvalidCredentialsError(err: unknown): boolean {
  if (isNetworkFailure(err) || isRateLimitFailure(err)) return false
  const e = err as { code?: string; message?: string; status?: number } | null
  const message = (e?.message ?? "").toLowerCase()
  return e?.code === "invalid_credentials" || e?.status === 400 || message.includes("invalid login credentials")
}

function resolveLoginError(err: unknown): string {
  if (isNetworkFailure(err)) return LOGIN.networkError
  if (isRateLimitFailure(err)) return LOGIN.rateLimitError
  return LOGIN.error
}

/**
 * Resuelve los correos a intentar: si incluye `@` valida correo completo; si es solo usuario
 * prueba los dominios internos priorizando el último dominio usado en este dispositivo.
 */
function resolveCandidateEmails(raw: string): string[] | null {
  const normalized = raw.trim().toLowerCase()
  if (!normalized) return null
  if (normalized.includes("@")) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? [normalized] : null
  }
  if (!/^[^\s@]+$/.test(normalized)) return null

  let lastDomain = ""
  try {
    lastDomain = window.localStorage.getItem(LAST_DOMAIN_KEY) ?? ""
  } catch {
    lastDomain = ""
  }
  const domains = [...DEFAULT_LOGIN_DOMAINS].sort((a, b) => (a === lastDomain ? -1 : b === lastDomain ? 1 : 0))
  return domains.map(domain => `${normalized}@${domain}`)
}

export default function LoginForm({ titleAs = "h1" }: { titleAs?: "h1" | "h2" }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<LoginSubmitStatus>("idle")
  const [errorMessage, setErrorMessage] = useState("")
  const [errorField, setErrorField] = useState<LoginErrorField>(null)

  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const redirectTimerRef = useRef<number | null>(null)

  const router = useRouter()
  const reducedMotion = useAppReducedMotion()
  const isBusy = submitStatus === "loading" || submitStatus === "success"

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current)
      }
    }
  }, [])

  const clearError = () => {
    if (submitStatus === "error") {
      setSubmitStatus("idle")
      setErrorMessage("")
      setErrorField(null)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isBusy) return

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setErrorMessage(LOGIN.requiredFields)
      setErrorField("email")
      setSubmitStatus("error")
      emailRef.current?.focus()
      return
    }

    const candidates = resolveCandidateEmails(trimmedEmail)
    if (!candidates) {
      setErrorMessage(LOGIN.invalidEmail)
      setErrorField("email")
      setSubmitStatus("error")
      emailRef.current?.focus()
      return
    }

    if (!password) {
      setErrorMessage(LOGIN.requiredFields)
      setErrorField("password")
      setSubmitStatus("error")
      passwordRef.current?.focus()
      return
    }

    try {
      setErrorMessage("")
      setErrorField(null)
      setSubmitStatus("loading")

      let lastError: unknown = null
      let matchedDomain: string | null = null
      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i]
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: candidate,
          password,
        })
        if (!authError) {
          matchedDomain = candidate.split("@")[1] ?? null
          lastError = null
          break
        }
        lastError = authError
        if (i < candidates.length - 1 && isInvalidCredentialsError(authError)) continue
        break
      }
      if (lastError) throw lastError

      if (matchedDomain && (DEFAULT_LOGIN_DOMAINS as readonly string[]).includes(matchedDomain)) {
        try { window.localStorage.setItem(LAST_DOMAIN_KEY, matchedDomain) } catch { /* sin almacenamiento */ }
      }

      setSubmitStatus("success")

      // Wait for card exit transition before routing to role destination.
      redirectTimerRef.current = window.setTimeout(
        // ?acceso: es un inicio de sesión real y se registra (post-login-loading.tsx).
        () => router.push("/auth/redirect?acceso=1"),
        reducedMotion ? 0 : APP_TRANSITION_EXIT_MS
      )
    } catch (err) {
      setErrorMessage(resolveLoginError(err))
      setErrorField("credentials")
      setSubmitStatus("error")
      passwordRef.current?.focus()
    }
  }

  const isEmailInvalid = submitStatus === "error" && (errorField === "email" || errorField === "credentials")
  const isPasswordInvalid = submitStatus === "error" && (errorField === "password" || errorField === "credentials")

  return (
    <div className={loginStyles.form}>
      <LoginWelcome as={titleAs} />
      <form
        onSubmit={handleLogin}
        data-status={submitStatus}
        className={`${loginStyles.fields} login-autofill`}
        noValidate
        aria-labelledby="login-title"
        aria-describedby="login-description"
      >
        <div className={loginStyles.field}>
          <Label htmlFor="email">{LOGIN.email}</Label>
          <Input
            ref={emailRef}
            id="email"
            autoFocus
            name="email"
            type="text"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={isBusy}
            aria-required="true"
            aria-invalid={isEmailInvalid}
            aria-describedby={submitStatus === "error" ? "login-error" : undefined}
            placeholder={LOGIN.emailPlaceholder}
            enterKeyHint="next"
            className={loginStyles.input}
            value={email}
            onChange={event => {
              setEmail(event.target.value)
              clearError()
            }}
            data-testid="login-email-input"
          />
        </div>

        <div className={loginStyles.field}>
          <Label htmlFor="password">{LOGIN.password}</Label>
          <div className="relative">
            <Input
              ref={passwordRef}
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={isPasswordInvalid}
              aria-describedby={submitStatus === "error" ? "login-error" : undefined}
              placeholder={LOGIN.passwordPlaceholder}
              enterKeyHint="go"
              value={password}
              onChange={event => {
                setPassword(event.target.value)
                clearError()
              }}
              className={loginStyles.passwordInput}
              data-testid="login-password-input"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isBusy}
              className={loginStyles.passwordToggle}
              onClick={() => setShowPassword(value => !value)}
              aria-label={showPassword ? LOGIN.hidePassword : LOGIN.showPassword}
              aria-controls="password"
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
        </div>

        {submitStatus === "error" && (
          <Alert variant="destructive" id="login-error">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <LoginSubmitButton status={submitStatus} data-testid="login-submit">
          {LOGIN.submit}
        </LoginSubmitButton>
        <p role="status" className="sr-only">
          {submitStatus === "loading" ? LOGIN.submitting : submitStatus === "success" ? LOGIN.success : ""}
        </p>
      </form>
    </div>
  )
}
