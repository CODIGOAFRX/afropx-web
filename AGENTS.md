# AGENTS.md — AfroPX Web

Este archivo es la guía operativa para cualquier agente de código que trabaje en este repositorio. Léelo completo antes de modificar archivos. Para una descripción funcional más amplia, consulta `docs/CLAUDE-HANDOFF.md` y `README.md`.

## 1. Ubicación y contexto

- Carpeta local principal: `E:\MUSICA\AfroPX Web`
- Repositorio: `https://github.com/CODIGOAFRX/afropx-web.git`
- Rama de producción: `main`
- Web en producción: `https://afropxmusic.com/`
- Plataforma: Cloudflare Pages + Pages Functions + D1
- Idioma de la interfaz y documentación: español
- Zona horaria de las reservas: `Europe/Madrid`
- Runtime local: Node.js 22 o posterior

La web reúne dos identidades relacionadas:

1. **AfroPX**, proyecto artístico urbano/trap.
2. **Pedro / Audio**, servicios de grabación, mezcla y mastering.

## 2. Estado real del producto

En producción están activos:

- web pública y dominio personalizado;
- archivo de lanzamientos y smart links;
- área de Mixing;
- calendario y solicitudes de reserva;
- base de datos Cloudflare D1;
- protección del formulario con Turnstile;
- panel privado con contraseña y cookie de sesión firmada;
- correos transaccionales mediante Resend;
- confirmación de reservas desde administración;
- disponibilidad semanal, bloqueos y excepciones editables;
- agenda diaria de promoción en redes dentro del panel privado;
- analítica agregada sin PII.

No están activos:

- pagos online o Stripe;
- sincronización en directo con Google Calendar: el plan de promoción es un volcado estático en `config/promo-plan.js`, no una consulta a la API de Google;
- integración automática con Spotify o YouTube;
- enlaces todavía no publicados de Apple Music, TikTok o el álbum en YouTube.

No documentes ni presentes una función futura como si ya existiera.

## 3. Reglas no negociables

### Seguridad y datos

- Nunca leas, copies, publiques ni confirmes el contenido de `.dev.vars`, `.env`, claves API o contraseñas.
- Nunca escribas una contraseña administrativa en HTML, JavaScript, documentación, tests, commits o mensajes.
- La contraseña del panel solo puede existir como secreto `ADMIN_PASSWORD` de Cloudflare o como variable local ignorada por Git.
- No confirmes `wrangler.jsonc` si contiene identificadores o configuración local. El archivo versionado de referencia es `wrangler.example.jsonc`.
- No incluyas datos personales de clientes en logs, analítica, fixtures o capturas.
- Mantén la validación de `Origin`, el rate limiting, Turnstile y la validación del servidor en cualquier mutación pública.
- Mantén la cookie administrativa `HttpOnly`, `Secure` y `SameSite=Strict`.
- No expongas `functions/`, `migrations/`, `tests/`, `config/`, secretos o `node_modules` dentro de `dist/`.
- No ejecutes migraciones remotas, despliegues o cambios de DNS sin autorización expresa del propietario.

### Integridad funcional

- La disponibilidad mostrada al usuario no es autoridad suficiente: el servidor debe recalcularla antes de insertar.
- Conserva la protección contra reservas dobles mediante `booking_slots.slot_key` único y escritura atómica con D1.
- Conserva la idempotencia por `client_request_id`.
- Una reserva nueva queda `pending`; no se debe presentar como confirmada hasta que Pedro la confirme.
- Rechazar o cancelar debe liberar los slots ocupados.
- Confirmar debe enviar el correo específico de confirmación al cliente.
- Un fallo de Resend no debe borrar ni revertir una reserva ya guardada.
- No habilites pagos: `integrations.stripe.enabled` debe seguir en `false` hasta que exista un proyecto específico para ello.

### Diseño y contenido

- Conserva la identidad editorial de alto contraste: negro, blanco y rojo, con cian usado de forma puntual en la marca.
- Mantén una estética contundente, tipografía grande y composición asimétrica, pero con lectura y navegación claras.
- La experiencia móvil es prioritaria. Comprueba especialmente iPhone/Safari y anchos de 320–430 px.
- No uses caracteres Unicode que iOS pueda sustituir visualmente por emoji, en especial flechas diagonales como `↗`. Usa CSS, SVG monocromo controlado o texto sin icono.
- No reintroduzcas botones largos que desborden en móvil. El CTA principal de Mixing usa “RESERVA”.
- Mantén foco visible, navegación por teclado, contraste, `aria-*`, textos alternativos y respeto por `prefers-reduced-motion`.
- No inventes biografía, premios, colaboraciones, precios, fechas ni enlaces.
- El correo artístico y de reservas es `contacto@afropxmusic.com`.
- El correo profesional de audio solo se publica dentro del contexto de Mixing: `itsafrxpx@gmail.com`.
- El lanzamiento `IKTDCHM` significa “I Know The Death Can Hear Me”, con Martzz.

## 4. Arquitectura

El proyecto evita frameworks de frontend. Es una web multipágina de HTML, CSS y JavaScript modular, con backend serverless únicamente para las funciones dinámicas.

```text
HTML/CSS/JS del navegador
  ├─ páginas públicas
  ├─ formulario de reserva
  └─ panel de administración
            │
            ▼
Cloudflare Pages Functions
  ├─ API pública de reservas y eventos
  ├─ API privada de administración
  ├─ sesiones y autorización
  ├─ Turnstile y rate limiting
  ├─ cálculo de disponibilidad
  └─ envío con Resend
            │
            ▼
Cloudflare D1
  ├─ reservas y slots
  ├─ reglas, bloqueos y excepciones
  ├─ logs de correo
  ├─ auditoría administrativa
  └─ analítica agregada
```

### Frontend

- `index.html`, `styles.css` y `script.js`: página artística principal y estilos globales.
- `assets/css/advanced.css`: páginas avanzadas, reservas, administración, herramientas y legal.
- `assets/js/core/`: comportamiento común.
- `assets/js/pages/`: módulos de cada experiencia.
- `assets/dist/`: bundles generados por esbuild. No los edites a mano.
- `assets/images/`: imágenes originales y variantes optimizadas.
- `assets/images/estudio/`: una imagen por capítulo del recorrido de `/mixing/` (apaisada y vertical `-m`), sacada del propio modelo 3D. Se ven mientras carga y si el navegador no puede con él. Si cambian la cámara o el modelo, hay que volver a sacarlas.
- `assets/video/estudio-*`: vídeo real del estudio, ya etalonado. `/mixing/` usa `estudio-detalle` en «Trabajos». El grano fuerte no va dentro del archivo (9 s pesarían unos 50 MB): `studio.js` lo suma a cada fotograma en WebGL, con la intensidad medida en el fotograma aprobado (σ 22,6 en luminancia y 9,3 en color). Sin WebGL se muestra el vídeo tal cual.
- `assets/3d/`: modelo del estudio. `estudio-g.bin` (ordenador) y `estudio-m.bin` (móvil, ahorro de datos y equipos justos) llevan dentro la geometría, la luz de Cycles horneada en cada vértice, las texturas y los reflejos, comprimidos con gzip (sin esa extensión a propósito). Se generan en `AFROPX-3D/Web` y se empaquetan con `node scripts/importar-estudio.mjs`; si cambian los reflejos, antes va `scripts/reflejos-estudio.mjs`. No los edites a mano.
- Pantalla de carga de `/mixing/`: el primer `<script>` de la página elige versión y empieza a bajar el modelo; el logo se llena con el progreso real (`initCarga` en `studio.js`) y se abre cuando el 3D está montado y ensayado. A los 6 s ofrece «Entrar ya», a los 12 s entra solo y, si el modelo falla, quedan las imágenes fijas moviéndose con el scroll. Está pensada para el navegador interno de Instagram: pruébala con red lenta antes de tocarla.
- `assets/js/pages/studio.js`: recorrido controlado por el scroll: un único reloj en fotogramas (0-720) mueve la cámara del modelo 3D; también lleva el panel del visor. Sin JavaScript o con `prefers-reduced-motion`, cada capítulo es una sección estática con su póster.
- `assets/js/pages/studio-3d.js`: visor 3D con three.js. Usa un único programa de sombreado propio (three.js queda fijado a la 0.180 por su atlas de reflejos) y solo repinta cuando algo cambia; si el equipo no llega a 30 fps, baja la resolución. La trayectoria sale de Blender (`AFROPX-3D/Web/camara.py`) dentro de `estudio.json`. La vista `sala` de `VISTAS` debe coincidir con su último fotograma.
- `assets/css/studio.css` y `assets/fonts/archivo.woff2`: estilos y tipografía (Archivo, licencia OFL) propios de `/mixing/`.
- `config/site.js`: fuente central de contenido público y valores iniciales.
- `config/promo-plan.js`: volcado del calendario `ALGBLPCM` con el plan diario de promoción del álbum.

### Backend

- `functions/api/booking/`: configuración, disponibilidad y creación de reservas.
- `functions/api/admin-session/`: login y logout del panel.
- `functions/api/admin/`: resumen, reservas, estados, correos, horarios, bloqueos, excepciones, CSV y promoción en redes.
- `functions/lib/promo.ts`: validación del plan de promoción y selección del día.
- `functions/lib/`: lógica compartida de sesión, disponibilidad, correo, D1, tiempo, validación y seguridad.
- `functions/admin/_middleware.ts`: protege las páginas de administración.
- `functions/api/admin/_middleware.ts`: protege toda la API privada y valida el origen en mutaciones.

### Datos

Las migraciones actuales son `migrations/0001_initial.sql` y `migrations/0002_promo_tasks.sql`. Sus tablas principales son:

- `booking_settings`
- `availability_rules`
- `booking_blocks`
- `availability_exceptions`
- `bookings`
- `booking_slots`
- `email_log`
- `rate_limits`
- `analytics_daily`
- `admin_audit`
- `promo_task_state`

No edites una migración que ya se haya aplicado en producción. Crea una migración numerada nueva y añade pruebas para cualquier cambio de esquema.

## 5. Rutas públicas y privadas

| Ruta | Función |
| --- | --- |
| `/` | Web oficial de AfroPX |
| `/lanzamientos/` | Archivo de lanzamientos |
| `/lanzamientos/a-la-gente-buena-le-pasan-cosas-malas/` | Landing del álbum |
| `/escuchar/` | Smart links oficiales |
| `/mixing/` | Servicios de Pedro / Audio |
| `/mixing/reservar/` | Calendario y solicitud de reserva |
| `/admin/` | Panel privado: reservas y promoción en redes |
| `/herramientas/qr/` | Generador de QR |
| `/herramientas/tarjetas/` | Generador de tarjetas sociales |
| `/legal/*` | Privacidad, cookies y aviso legal |

API pública:

- `GET /api/playlist`: canciones de la lista de YouTube con sus visitas, leídas del canal público (Atom) y guardadas una hora; la copia de reserva está en `config/playlist.js`
- `GET /api/playlist/miniatura/:id`: portada servida desde el propio dominio
- `GET /api/booking/config`
- `GET /api/booking/availability?month=YYYY-MM&service=ID`
- `POST /api/booking`
- `POST /api/events`

API privada:

- `/api/admin-session/login`
- `/api/admin-session/logout`
- `/api/admin/summary`
- `/api/admin/bookings`
- `/api/admin/bookings/:id`
- `/api/admin/bookings/:id/email`
- `/api/admin/settings`
- `/api/admin/blocks`
- `/api/admin/exceptions`
- `/api/admin/export`
- `/api/admin/promo`

## 6. Flujo de reservas

La interfaz pública tiene cinco pasos: servicio, fecha, hora, datos y confirmación. La disponibilidad depende de:

- reglas semanales de D1;
- duración del servicio;
- intervalo global y buffer;
- bloqueos completos o parciales;
- excepciones por fecha;
- reservas existentes;
- fecha actual y horizonte máximo;
- conversión explícita con `Europe/Madrid`.

Estados permitidos:

```text
pending -> confirmed -> completed
pending -> rejected
pending/confirmed -> cancelled
```

Los estados terminales no deben reabrirse sin diseñar y probar una transición nueva. La configuración guardada desde `/admin/` vive en D1 y prevalece sobre la semilla de `config/site.js`.

## 7. Correos

Resend envía actualmente:

1. aviso interno de nueva solicitud;
2. acuse de recepción al cliente;
3. correo de reserva confirmada cuando administración cambia el estado a `confirmed`.

Los intentos se guardan en `email_log` con estado `sent`, `failed` o `disabled`. El panel permite reintentar envíos. El dominio remitente de producción está verificado, pero las claves siguen siendo secretos externos al repositorio.

## 8. Fuente de verdad y edición

Usa `config/promo-plan.js` para el plan de promoción en redes. Es una copia del calendario privado `ALGBLPCM` en `Europe/Madrid`; la web no consulta Google Calendar en tiempo real. Si el calendario cambia, hay que volcarlo de nuevo y desplegar. No cambies el `id` de una tarea ya publicada: D1 guarda el estado "hecha" contra ese identificador.

Usa `config/site.js` para contenido público:

- identidad y contacto;
- redes sociales;
- lanzamientos y enlaces;
- servicios, precios, portfolio y FAQ;
- valores iniciales del calendario;
- smart links;
- eventos analíticos permitidos.

Reglas:

- los importes se expresan en céntimos;
- `priceCents: null` significa presupuesto personalizado;
- un enlace vacío y `enabled: false` no debe mostrarse;
- las reglas de agenda guardadas en D1 sustituyen los valores iniciales;
- si añades una ruta, actualiza navegación, canonical, sitemap, metadatos, comprobaciones y documentación;
- si cambias un recurso JS o CSS, deja que `npm run build` actualice el hash de caché;
- no edites `dist/` ni `assets/dist/` manualmente.

## 9. Desarrollo local

Desde PowerShell:

```powershell
Set-Location 'E:\MUSICA\AfroPX Web'
npm ci
Copy-Item wrangler.example.jsonc wrangler.jsonc
Copy-Item .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

La web local queda normalmente en `http://127.0.0.1:8788/`.

Los bypasses solo son válidos si `ENVIRONMENT=development`. No cambies la seguridad de producción para facilitar pruebas locales.

Comandos principales:

```powershell
npm run build
npm run check
npm run typecheck
npm test
npm run verify
npm run db:migrate:local
npm run db:migrate:remote
```

Para aplicar migraciones, usa el binding `DB`; no el nombre visible de la base:

```powershell
npx wrangler d1 migrations apply DB --local --persist-to .wrangler/state
npx wrangler d1 migrations apply DB --remote
```

La segunda orden afecta producción y requiere autorización expresa.

## 10. Build y despliegue

`npm run build` realiza estas tareas:

1. optimiza imágenes;
2. empaqueta los módulos de `assets/js/` con esbuild;
3. calcula hashes de contenido para CSS y JS;
4. actualiza referencias versionadas en HTML;
5. ejecuta la auditoría de rutas y recursos;
6. reconstruye `dist/` con solo los archivos públicos permitidos.

`dist/` es salida generada y está ignorado por Git. La rama `main` está conectada a Cloudflare Pages; un push puede iniciar un despliegue de producción. No hagas commit ni push salvo que el usuario lo pida claramente.

## 11. Proceso obligatorio para cualquier cambio

1. Lee `git status --short` y conserva cambios ajenos.
2. Localiza la fuente real del comportamiento antes de editar.
3. Haz el cambio mínimo coherente; no reescribas toda la web por una corrección aislada.
4. Actualiza pruebas cuando cambie lógica, API, seguridad, calendario o correo.
5. Actualiza documentación si cambia configuración, operación o arquitectura.
6. Ejecuta `npm run verify`.
7. Ejecuta `git diff --check`.
8. Revisa el diff completo y confirma que no contiene secretos ni cambios generados innecesarios.
9. Para cambios visuales, prueba al menos escritorio y móvil; revisa desbordamientos horizontales y Safari/iPhone.
10. Explica qué cambió, qué verificaste y qué queda pendiente.

## 12. Qué no asumir

- No asumas que `config/site.js` refleja la disponibilidad viva; D1 puede contener valores distintos.
- No asumas que una variable existe porque aparece en un ejemplo; comprueba el manejo de ausencia en código.
- No asumas que una URL musical pendiente ya está publicada.
- No asumas que “guardar” en el panel equivale a desplegar código: los ajustes de agenda se guardan directamente en D1.
- No asumas que GitHub y Cloudflare han desplegado hasta comprobar el resultado del pipeline.
- No cambies DNS, secretos, Resend, Turnstile o bindings desde el código.

## 13. Deuda y asuntos pendientes conocidos

- Los datos legales de `config/site.js` siguen marcados como pendientes y deben completarse con datos reales del propietario.
- El enlace del álbum en YouTube todavía puede estar vacío.
- Apple Music y TikTok pueden seguir desactivados hasta tener enlaces oficiales.
- Google Calendar no está integrado en directo: el plan de promoción se vuelca a mano en `config/promo-plan.js` y hay que resincronizarlo cuando cambie el calendario o empiece un mes nuevo.
- Stripe y pagos están desactivados.
- Antes de cambiar horarios, revisa el valor vivo de D1 desde el panel; la semilla del repositorio no es necesariamente la agenda actual.

## 14. Criterio de terminado

Un cambio está terminado únicamente cuando:

- resuelve la petición sin romper flujos existentes;
- no expone secretos ni PII;
- mantiene escritorio y móvil;
- `npm run verify` termina con código 0;
- `git diff --check` no informa errores;
- el diff ha sido revisado;
- la documentación relevante está actualizada;
- cualquier despliegue o migración solicitada se ha comprobado por separado.

