/* Configuración de Closet Familiar.
   Completá estos datos con los de tu proyecto de Supabase (ver LEEME.md, paso 2).
   La "anon key" / "publishable key" es pública por diseño: la seguridad la dan las reglas de la base de datos. */
window.CLOSET_CONFIG = {
  SUPABASE_URL: '',          // ej: 'https://abcdefgh.supabase.co'
  SUPABASE_ANON_KEY: '',     // la clave "anon public" o "publishable"

  GOOGLE_LOGIN: true,        // botón "Continuar con Google" (requiere configurarlo en Supabase)
  APPLE_LOGIN: false,        // requiere cuenta de Apple Developer (paga): dejalo en false si no la tenés

  AI_ENABLED: true,          // false si todavía no desplegaste la función de IA
  AI_LABEL: 'Google Gemini', // nombre del servicio de IA que se muestra al pedir autorización
  AI_NOTICE: 'En el plan gratuito, Google puede usar lo enviado para mejorar sus productos.'
};
