/** La bienvenida de marca se ve una vez por dispositivo: en las PC de planta el navegador se reinicia a diario. */
export const BRAND_SPLASH_KEY = "vp:bienvenida"
export const BRAND_SPLASH_ATTR = "data-brand-splash"
export const BRAND_SPLASH_SEEN = "visto"

// Corre antes de hidratar: si ya se vio en este dispositivo, el CSS la oculta y el login no parpadea.
export const BRAND_SPLASH_BOOTSTRAP_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(BRAND_SPLASH_KEY)})===${JSON.stringify(BRAND_SPLASH_SEEN)})document.documentElement.setAttribute(${JSON.stringify(BRAND_SPLASH_ATTR)},${JSON.stringify(BRAND_SPLASH_SEEN)})}catch(e){}`
