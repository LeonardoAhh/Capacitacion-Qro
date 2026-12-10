"use client"

import { LOGIN, loginStyles } from "@/lib/login/presentation"
import { BrandIntro } from "@/components/brand-intro"
import LoginAccessButton from "@/components/login-access-button"
import { Guirnalda } from "@/components/navidad"

export default function LoginPromoPanel({ onContinue }: { onContinue: () => void }) {
  return (
    <section aria-labelledby="login-intro-title" className={loginStyles.promoRegion}>
      <div className="max-w-2xl">
        <Guirnalda className="mx-auto mb-8 w-full max-w-xs" />
        <BrandIntro titleId="login-intro-title" tagline={LOGIN.tagline} />
        {/* Solo en móvil: desde tablet el formulario ya está a la derecha. */}
        <div className="md:hidden">
          <LoginAccessButton onContinue={onContinue} />
        </div>
      </div>
    </section>
  )
}
