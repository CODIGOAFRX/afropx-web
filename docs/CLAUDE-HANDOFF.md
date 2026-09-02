# Traspaso completo del proyecto a Claude

## Resumen ejecutivo

AfroPX Web es la web oficial del artista urbano **AfroPX** y, dentro del mismo dominio, la plataforma profesional de **Pedro / Audio** para ofrecer servicios de grabación, mezcla y mastering. No es una maqueta: está en producción en `https://afropxmusic.com/` y contiene un sistema real de reservas conectado a Cloudflare D1, un panel privado y correos transaccionales mediante Resend.

La carpeta local del proyecto es:

```text
E:\MUSICA\AfroPX Web
```

El repositorio remoto es:

```text
https://github.com/CODIGOAFRX/afropx-web.git
```

La rama conectada a producción es `main`.

## Objetivo del producto

La web sustituye varias herramientas externas y reúne en un único dominio:

- identidad y presentación artística de AfroPX;
- música, lanzamientos y campañas;
- smart links para Spotify, YouTube, Instagram y preguardado;
- portfolio visual;
- presentación de los servicios de Pedro como ingeniero de audio;
- precios y portfolio de Mixing;
- calendario para solicitar sesiones;
- panel privado para gestionar reservas y disponibilidad;
- agenda diaria de promoción en redes del álbum;
- correos automáticos al cliente y al administrador;
- herramientas para generar QR y tarjetas promocionales.

El enfoque visual está basado en el álbum *A la gente buena le pasan cosas malas*: alto contraste, blanco y negro, rojo intenso, tipografía de gran formato, composición editorial y detalles gráficos deliberadamente crudos. La estética es importante, pero no debe comprometer la legibilidad, la accesibilidad ni la experiencia móvil.

## Identidad y datos públicos

- Nombre artístico: **AfroPX**.
- Instagram del artista: `@afrxpx`.
- Correo artístico y de reservas: `contacto@afropxmusic.com`.
- Área profesional: **Pedro / Audio**.
- Pedro trabaja en mezcla y mastering desde 2018 y es ingeniero de audio titulado.
- Correo profesional de Mixing: `itsafrxpx@gmail.com`.
- Instagram del estudio: `@afrxstudios`.
- Teléfono publicado: `685 585 342`.

El correo de Mixing no debe sustituir al correo artístico en toda la web: tiene un contexto profesional específico.

## Páginas principales

### Inicio `/`

Presentación artística de AfroPX, navegación global, música, relato visual, enlaces sociales y acceso a Mixing. Debe seguir siendo la entrada más visual del proyecto.

### Lanzamientos `/lanzamientos/`

Archivo de lanzamientos. Incluye una campaña destacada para *A la gente buena le pasan cosas malas* y referencias a trabajos anteriores.

### Landing del álbum

`/lanzamientos/a-la-gente-buena-le-pasan-cosas-malas/`

Landing promocional con portada, descripción y enlaces oficiales. El preguardado actual está configurado; el enlace del álbum en YouTube puede seguir pendiente y en ese caso debe mostrarse como no disponible, no inventarse.

### Smart links `/escuchar/`

Página propia equivalente a un Linktree musical. Centraliza plataformas y añade UTMs. Los proveedores están en modo manual: cambiar un enlace se hace en `config/site.js`.

### Mixing `/mixing/`

Página profesional de servicios, tarifas, trabajos, proceso, FAQ, contacto y acceso a reserva. En móvil, el CTA se simplificó a “RESERVA” para evitar desbordamiento.

### Reservas `/mixing/reservar/`

Flujo público de cinco pasos. La solicitud queda pendiente. El usuario selecciona servicio, fecha y hora, añade sus datos y describe el proyecto. Turnstile protege el envío.

### Administración `/admin/`

Panel privado protegido con contraseña de servidor y sesión firmada. Permite revisar solicitudes, cambiar estados, guardar notas, reenviar correos, exportar CSV, editar horario, bloquear franjas y crear excepciones.

El apartado *Promoción en redes* muestra qué toca publicar hoy, con la descripción completa de cada tarea, permite navegar a otros días, deja marcar cada tarea como hecha y lista los próximos días con contenido. Está pensado para consultarlo desde el móvil cada día.

## Cómo funciona la promoción en redes

El plan vive en `config/promo-plan.js`: un volcado del calendario privado `ALGBLPCM` de Google Calendar, en `Europe/Madrid`, con una entrada por evento (fecha, hora, tipo, título y la descripción íntegra).

No hay integración en directo con Google Calendar. Si el calendario cambia o empieza un mes nuevo, hay que volver a volcar el plan en ese archivo y desplegar. El `id` de cada tarea es estable: D1 guarda contra él si la tarea está hecha, en la tabla `promo_task_state`, de modo que el estado se comparte entre el móvil y el ordenador.

`GET /api/admin/promo` resuelve el día actual en `Europe/Madrid` en el servidor y acepta `?date=YYYY-MM-DD`. `PATCH /api/admin/promo` marca o desmarca una tarea y solo acepta identificadores que existan en el plan. Si la migración `0002` no está aplicada, el apartado se muestra en modo solo lectura en lugar de romper el panel.

### Herramientas

- `/herramientas/qr/`: QR descargables.
- `/herramientas/tarjetas/`: tarjetas promocionales para redes.

## Cómo funciona el calendario

La agenda se calcula en servidor. El navegador solicita la configuración y después un mes concreto para un servicio. El servidor combina:

1. zona horaria `Europe/Madrid`;
2. reglas semanales guardadas en D1;
3. duración del servicio;
4. intervalo de slots;
5. buffer entre sesiones;
6. bloqueos de día completo o por horas;
7. excepciones de apertura o cierre por fecha;
8. slots ya ocupados;
9. fecha actual;
10. horizonte máximo de meses.

Cuando el cliente envía la solicitud, el servidor vuelve a comprobar la hora. Cada porción de agenda genera una `slot_key` en UTC. Esa clave es única en D1, así que dos solicitudes simultáneas no pueden apropiarse de la misma franja. `client_request_id` evita duplicados por reintentos del navegador.

Los ajustes modificados desde el panel se guardan directamente en D1. Esto significa que los horarios visibles en `config/site.js` son únicamente una semilla o fallback y pueden no coincidir con la agenda viva.

## Ciclo de una reserva

```text
pending -> confirmed -> completed
pending -> rejected
pending/confirmed -> cancelled
```

- `pending`: recibida, todavía no confirmada.
- `confirmed`: Pedro ha aceptado la sesión; se envía un correo de confirmación.
- `completed`: trabajo/sesión terminado.
- `rejected`: solicitud no aceptada; libera los slots.
- `cancelled`: reserva cancelada; libera los slots.

El sistema evita reabrir estados terminales para no dejar la agenda en un estado incoherente.

## Panel privado y autenticación

La autenticación no está hardcodeada. La contraseña vive en el secreto `ADMIN_PASSWORD` y el material de firma en `ADMIN_SESSION_SECRET`. El login valida en servidor y emite una cookie con restricciones de seguridad. La API privada vuelve a comprobar esa sesión. Las mutaciones también validan el origen y generan entradas de auditoría.

Aunque exista una contraseña conocida por el propietario, nunca debe escribirse en el repositorio ni repetirse en documentación, commits, respuestas o capturas.

## Correos de reserva

Resend está configurado en producción con el dominio de AfroPX verificado. El flujo normal es:

1. se persiste la reserva;
2. se envía un aviso interno;
3. se envía un acuse al cliente;
4. ambos intentos se registran;
5. cuando el panel confirma la reserva, se envía el correo de confirmación;
6. si un correo falla, la reserva permanece guardada y puede reenviarse.

No sustituyas esta lógica por un envío desde el navegador. Las claves y la llamada a Resend deben permanecer en Pages Functions.

## Tecnología

- HTML multipágina, sin framework SPA.
- CSS propio: `styles.css` y `assets/css/advanced.css`.
- JavaScript ESM modular.
- esbuild para bundles cliente.
- TypeScript estricto en Cloudflare Pages Functions.
- Cloudflare Pages para hosting.
- Cloudflare Pages Functions para backend.
- Cloudflare D1 como base SQLite serverless.
- Cloudflare Turnstile contra bots.
- Resend para correo.
- Vitest para pruebas.
- Sharp para optimización de imágenes.
- `qrcode` y `jsqr` para herramientas QR.

## Estructura útil

```text
E:\MUSICA\AfroPX Web\
├─ AGENTS.md                 reglas para agentes
├─ CLAUDE.md                 entrada automática para Claude Code
├─ README.md                 descripción general y operación rápida
├─ config\site.js            contenido público y configuración inicial
├─ config\promo-plan.js      plan de promoción volcado del calendario
├─ functions\                backend de Cloudflare
│  ├─ api\booking\          API pública de reservas
│  ├─ api\admin\            API privada
│  ├─ api\admin-session\    login y logout
│  └─ lib\                  dominio y seguridad compartidos
├─ migrations\              migraciones D1
├─ assets\js\               JavaScript fuente
├─ assets\dist\             bundles generados
├─ assets\images\           imágenes y variantes
├─ mixing\reservar\         interfaz pública de reserva
├─ admin\                    interfaz privada
├─ lanzamientos\            archivo y campañas
├─ escuchar\                smart links
├─ herramientas\            QR y tarjetas
├─ legal\                   páginas legales
├─ scripts\                 build y auditorías
├─ tests\                   pruebas
├─ docs\                    documentación técnica
└─ dist\                    salida pública generada; no editar
```

## Variables y bindings

El código reconoce estas variables o secretos:

- `DB`
- `ENVIRONMENT`
- `ALLOWED_ORIGINS`
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `TURNSTILE_BYPASS`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `BOOKING_NOTIFICATION_EMAIL`
- `RATE_LIMIT_SALT`
- `ADMIN_EMAILS`
- `ADMIN_PASSWORD`
- `ADMIN_SESSION_SECRET`
- `ADMIN_BYPASS`
- `ADMIN_URL`
- variables opcionales de Cloudflare Access.

Los nombres pueden documentarse; sus valores secretos no. Consulta `wrangler.example.jsonc` y `.dev.vars.example`, nunca publiques los archivos locales reales.

## Cómo trabajar localmente

```powershell
Set-Location 'E:\MUSICA\AfroPX Web'
npm ci
npm run db:migrate:local
npm run dev
```

Si faltan los archivos locales, créalos desde sus ejemplos. No sustituyas los secretos de producción por valores hardcodeados.

La comprobación final obligatoria es:

```powershell
npm run verify
git diff --check
```

En el estado documentado más reciente, la suite tenía siete archivos y 25 pruebas. Si la cifra cambia, lo importante es que todas pasen.

## Build y producción

El build regenera `dist/`, versiona CSS y JS por hash y comprueba enlaces internos, canonicales, recursos y seguridad básica de enlaces. `dist/` no se confirma en Git.

Un push a `main` puede activar el despliegue automático de Cloudflare Pages. Antes de hacer push:

- revisar el diff;
- verificar que solo hay archivos intencionados;
- buscar secretos o PII;
- ejecutar `npm run verify`;
- comprobar si hay migraciones nuevas;
- obtener autorización del usuario.

Las migraciones remotas se aplican usando el binding `DB`, no escribiendo el nombre visible de la base en el comando:

```powershell
npm run db:migrate:remote
```

No ejecutes ese comando por iniciativa propia.

## Problemas históricos que no deben reaparecer

- Assets rotos en producción aunque funcionaban en local: respetar rutas absolutas, el build y la salida `dist/`.
- Imágenes antiguas o equivocadas en la landing del álbum: usar la portada final configurada.
- Flechas diagonales representadas como emoji en iPhone: no usar esos caracteres Unicode.
- CTA “RESERVA TU SESIÓN” desbordado en móvil: mantener un CTA corto y centrado.
- Formulario desactivado por D1 o Turnstile sin vincular: no retirar los chequeos; corregir bindings o secretos.
- Panel desactivado por secretos ausentes: mantener el fallo seguro.
- Horarios que parecían no guardarse: distinguir claramente entre configuración viva de D1 y semilla del repositorio.
- Correos marcados como `disabled`: mantener diagnóstico y logs; no fingir un envío correcto.
- Error de Wrangler al usar el nombre de la base: las migraciones se ejecutan contra el binding `DB`.

## Pendientes reales

- Completar nombre legal, NIF/CIF, domicilio, retención y jurisdicción.
- Añadir enlaces musicales que todavía no se hayan publicado.
- Resincronizar `config/promo-plan.js` cuando cambie el calendario `ALGBLPCM` o empiece un mes nuevo.
- Integrar Google Calendar en directo solo si se diseña explícitamente la sincronización, autenticación y resolución de conflictos.
- Diseñar pagos únicamente en un proyecto separado con condiciones comerciales, devoluciones, seguridad y pruebas.

## Prompt recomendado para iniciar una tarea con Claude

Copia este texto y añade al final los cambios concretos que quieras realizar:

```text
Vas a trabajar en el proyecto AfroPX Web, ubicado en E:\MUSICA\AfroPX Web.

Antes de tocar archivos, lee completos AGENTS.md, CLAUDE.md, README.md y docs/CLAUDE-HANDOFF.md. Después ejecuta git status --short y revisa la implementación relacionada con mi petición. El sitio está en producción sobre Cloudflare Pages, Pages Functions y D1; conserva Turnstile, Resend, la autenticación del panel, la prevención de reservas dobles y la estética responsive.

No leas ni muestres valores de .dev.vars, .env, contraseñas o claves. No hardcodees secretos. No edites dist/ ni assets/dist/ a mano. No ejecutes migraciones remotas, no hagas commit, push ni despliegue hasta que yo lo autorice explícitamente.

Implementa el cambio mínimo y coherente, actualiza pruebas y documentación cuando corresponda, ejecuta npm run verify y git diff --check, y al terminar explícame qué cambiaste, qué verificaste y cualquier riesgo o paso manual pendiente.

Mi cambio solicitado es:
[ESCRIBE AQUÍ LOS CAMBIOS]
```

