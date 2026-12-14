# Closet Familiar Inteligente

App de closet virtual familiar que funciona en **iPhone, Samsung/Android, MacBook y cualquier navegador**. Es una app web instalable (PWA): se instala desde el navegador y queda con su ícono, como una app más. No depende de Claude ni de ningún servicio pago.

| Parte | Servicio | Costo |
|---|---|---|
| Cuentas, base de datos, fotos y sincronización | [Supabase](https://supabase.com), plan Free | $0 |
| Página de la app | Netlify o GitHub Pages | $0 |
| IA (estilista, asesor, tickets, autocompletar) | Google Gemini, plan gratuito (o cualquier proveedor compatible con OpenAI) | $0 |
| Quitar el fondo de las fotos | Se procesa en el propio dispositivo | $0 |

Tiempo estimado de puesta en marcha: 30 a 45 minutos, una sola vez.

---

## Paso 1 · Crear el proyecto en Supabase

1. Creá una cuenta en [supabase.com](https://supabase.com) y tocá **New project**.
2. Nombre: `closet-familiar`. Región: **South America (São Paulo)**, la más cercana a Argentina. Guardá la contraseña de la base de datos en un lugar seguro.
3. Cuando termine de crearse, entrá a **SQL Editor → New query**.
4. Pegá todo el contenido de `supabase/migrations/20261214000000_closet.sql` y tocá **Run**. Tiene que decir *Success*.

Ese archivo crea las tablas, las reglas de privacidad y la carpeta de fotos. Estas reglas las aplica la base de datos, no la app:
- nadie puede leer los datos privados de otra persona, ni siquiera quien creó la familia;
- la familia solo ve lo que cada uno comparte;
- quien recibe un regalo no puede ver quién lo reservó.

## Paso 2 · Conectar la app con Supabase

1. En Supabase andá a **Project Settings → API**. Hay dos datos:
   - **Project URL**, por ejemplo `https://abcdefgh.supabase.co`;
   - la clave **anon public** (o **publishable**).
2. Abrí `web/config.js` y completalos:

```js
SUPABASE_URL: 'https://abcdefgh.supabase.co',
SUPABASE_ANON_KEY: 'eyJhbGciOi...',
```

Esa clave es pública por diseño. La seguridad la dan las reglas del paso 1. **Nunca** pongas en la app la clave `service_role` / `secret`.

## Paso 3 · Publicar la app

Elegí una de las tres opciones.

**Opción A — Netlify Drop (la más fácil, sin cuenta de GitHub)**
1. Entrá a [app.netlify.com/drop](https://app.netlify.com/drop) y creá una cuenta gratuita.
2. Arrastrá la carpeta `web` entera a la página.
3. Te da una dirección tipo `https://closet-xxxx.netlify.app`. En *Site settings* le podés cambiar el nombre.
4. Para actualizar la app, arrastrá de nuevo la carpeta `web` en *Deploys*.

**Opción B — GitHub Pages (se actualiza sola)**
1. Subí esta carpeta a un repositorio de GitHub. En la cuenta gratuita, el repositorio tiene que ser público. El código queda visible, pero **los datos no**: viven en Supabase.
2. En el repositorio: **Settings → Pages → Source: GitHub Actions**.
3. Cada vez que subas cambios a `main`, el archivo `.github/workflows/pages.yml` publica la carpeta `web`. La dirección es `https://<usuario>.github.io/<repositorio>/`.

**Opción C — GitHub + Vercel**
1. El repositorio tiene que tener **en su raíz** `vercel.json`, `LEEME.md` y las carpetas `web` y `supabase`.
   - Si al abrir el repositorio en GitHub ves una sola carpeta `closet-app`, tus archivos quedaron un nivel más adentro.
   - En ese caso, en Vercel poné **Root Directory: `closet-app`** (o volvé a subir los archivos sin esa carpeta).
2. En [vercel.com](https://vercel.com): **Add New → Project** → importá el repositorio.
   - **Framework Preset:** *Other*.
   - No cambies Build ni Output: los define `vercel.json`, que publica la carpeta `web`.
3. Tocá **Deploy**. La dirección queda tipo `https://closet-familiar.vercel.app`.
4. Cada vez que cambies algo en GitHub (por ejemplo `web/config.js`), Vercel publica solo.
5. Si en vez de la app ves **"Modo de prueba: la app todavía no está conectada a un servidor"**, falta completar `web/config.js` (paso 2).

## Paso 4 · Configurar el inicio de sesión

En Supabase, **Authentication**:

1. **URL Configuration**
   - *Site URL*: la dirección de tu app (la del paso 3).
   - *Redirect URLs*: la misma dirección terminada en `/**`, por ejemplo `https://closet-xxxx.netlify.app/**`.
2. **Email** (Sign In / Providers): viene activado. Dejá activada la confirmación de email.
   - El correo gratuito de Supabase manda pocos mails por hora. Alcanza para una familia.
   - Si querés más, en *Emails → SMTP Settings* podés conectar un servicio gratuito como Resend o Brevo.
3. **Google** (opcional, recomendado):
   1. En [Google Cloud Console](https://console.cloud.google.com/apis/credentials) creá un proyecto y entrá a **Credentials → Create credentials → OAuth client ID → Web application**.
   2. En *Authorized redirect URIs* poné `https://<tu-proyecto>.supabase.co/auth/v1/callback`.
   3. Copiá el *Client ID* y el *Client secret* en Supabase → Providers → Google, y activalo.
   4. Si no lo vas a configurar, poné `GOOGLE_LOGIN: false` en `web/config.js`.
4. **Vincular la cuenta de Google** (botón en Perfil): en *Sign In / Providers*, activá **Allow manual linking**.
   - Si una persona entra con email y después con Google usando el mismo correo, Supabase une las dos automáticamente: queda una sola identidad.
5. **Verificación en dos pasos**: en *Multi-Factor*, verificá que **TOTP (App Authenticator)** esté habilitado. Es gratis.
6. **Apple**: requiere una cuenta de Apple Developer, que cuesta USD 99 por año. Por eso está apagado (`APPLE_LOGIN: false`). En iPhone se entra con email o Google.

## Paso 5 · Activar la IA (opcional)

La app funciona sin IA. El estilista y el asesor usan reglas simples, y el quitado de fondo no necesita IA. Para activarla:

1. Pedí una clave gratuita de Gemini en [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
   - **Importante:** en el plan gratuito, Google puede usar lo que se envía (texto y fotos de prendas) para mejorar sus productos. La app lo avisa y pide autorización antes del primer uso.
   - Si no querés eso, usá un plan pago o un proveedor que no entrene con tus datos (ver más abajo).
2. Subí la función `ai` a Supabase:
   - **Desde el panel:** *Edge Functions → Deploy a new function → Via Editor*.
     1. Nombre: `ai`.
     2. Pegá el contenido de `supabase/functions/ai/index.ts` y desplegala.
     3. En la configuración de la función, **desactivá "Verify JWT"**: la función ya verifica la sesión por su cuenta.
   - **O desde la terminal**, en esta carpeta:

```bash
npx supabase@latest login
```

```bash
npx supabase@latest link --project-ref <id-de-tu-proyecto>
```

```bash
npx supabase@latest functions deploy ai --no-verify-jwt
```

3. En *Edge Functions → Secrets* agregá `AI_API_KEY` con la clave de Gemini.
4. Opcional: `AI_DAILY_LIMIT`, consultas por persona por día. Por defecto son 60.
5. Si la función todavía no está, poné `AI_ENABLED: false` en `web/config.js`.

**Usar otro proveedor de IA.** Sirve cualquiera compatible con OpenAI: Groq, OpenRouter, OpenAI o un Ollama propio. Agregá estos secretos:

| Secreto | Ejemplo |
|---|---|
| `AI_PROVIDER` | `openai` |
| `AI_BASE_URL` | `https://api.groq.com/openai/v1` |
| `AI_MODEL` | el modelo que elijas (para fotos, tiene que aceptar imágenes) |
| `AI_API_KEY` | la clave de ese proveedor |

Cambiá también `AI_LABEL` y `AI_NOTICE` en `web/config.js` para que el aviso de privacidad nombre al proveedor correcto.

## Paso 6 · Instalarla en cada dispositivo

- **iPhone:** abrí la dirección en **Safari** → botón Compartir → **Agregar a inicio**.
- **Samsung / Android:** abrila en Chrome o Samsung Internet → menú → **Instalar app** (o *Agregar a pantalla de inicio*).
- **MacBook:**
  - Safari → menú Archivo → **Agregar al Dock**;
  - o en Chrome, el ícono de instalar en la barra de direcciones.

Una vez instalada, abre sin conexión con la última copia guardada. Los cambios hechos sin conexión se suben solos al volver.

## Paso 7 · Sumar a la familia

1. Cada integrante crea **su propia cuenta**.
2. Una persona va a **Familia → Crear una familia** y toca **Invitar**. Se comparte un mensaje con el enlace y el código.
3. Las demás personas van a **Familia → Unirme con un código**.
4. El código se puede renovar en cualquier momento.

---

## Traer los datos de la versión anterior (la de Claude)

1. En la versión anterior: **Perfil → Exportar copia**.
2. En esta app, con tu sesión iniciada: **Perfil → Importar copia**.

Se pasan prendas, looks, compras, viajes, memoria del estilista y preferencias. Las **fotos** de la versión anterior quedaron guardadas en Claude y no se pueden traer: hay que volver a cargarlas en cada prenda.

## Límites del plan gratuito, para tener en cuenta

- **Fotos: 1 GB.** Cada prenda ocupa unos 0,5–0,8 MB (original reducido a 2000 px, miniatura y versión sin fondo). Alcanza para unas 1.200–2.000 prendas entre toda la familia. El consumo se ve en Supabase → *Storage*.
- **Pausa por inactividad:** Supabase pausa los proyectos gratuitos que no se usan durante 7 días. Se reactivan desde el panel con un clic y no se pierde nada.
- **Gemini gratuito:** tiene límites por minuto y por día. Si se alcanzan, la app avisa y se puede volver a intentar más tarde.
- Estos límites los fija cada proveedor y pueden cambiar. Revisalos de vez en cuando.

## Lo que todavía no incluye

- **Notificaciones push** con la app cerrada. Los avisos se ven en *Inicio* al abrirla. Agregarlas requiere un servidor de envío; se puede sumar más adelante.
- **Publicación en App Store y Google Play.** Cuesta USD 99 por año en Apple y USD 25 una vez en Google. La versión instalable desde el navegador cubre los mismos dispositivos sin ese costo.
- **Lista de dispositivos conectados.** Supabase no la ofrece. Sí está *Cerrar sesión en todos los dispositivos*.
- Avatar y probador virtual.

## Estructura

```
web/                      la app (esto es lo que se publica)
  index.html, app.js      interfaz y lógica
  config.js               tus datos de Supabase y de la IA
  sw.js, manifest…        instalación y uso sin conexión
  ort/                    motor y modelo para quitar fondos en el dispositivo
  vendor/supabase.js      cliente oficial de Supabase
supabase/
  migrations/…sql         base de datos y reglas de privacidad
  functions/ai/index.ts   función de IA (la clave queda en el servidor)
.github/workflows/        publicación automática en GitHub Pages
```

Para probarla en tu computadora:

```bash
npx serve web
```

Después abrí la dirección que muestra.

## Si no se cargan las fotos
1. En la app: **Perfil → Diagnóstico → Probar conexión**. Te dice qué paso falla.
2. Si dice *Bucket not found* o *row-level security*: en Supabase → **SQL Editor** → New query → pegá todo el archivo `supabase/arreglo-fotos.sql` → **Run**. Se puede ejecutar varias veces sin problema.
3. Fotos del iPhone en formato HEIC: abrí la app en Safari, o en el iPhone andá a Ajustes → Cámara → Formatos → “Más compatible”.
Mientras tanto la app guarda la foto en versión reducida, así no perdés la prenda.
