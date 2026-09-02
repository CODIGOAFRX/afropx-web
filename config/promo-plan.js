/**
 * Plan de promoción en redes del álbum
 * "A la gente buena le pasan cosas malas".
 *
 * ORIGEN DE LOS DATOS
 * -------------------
 * Copia estática del calendario privado ALGBLPCM de Google Calendar, en zona
 * horaria Europe/Madrid. La web NO consulta Google Calendar en tiempo real:
 * no hay OAuth ni sincronización automática. Cuando el calendario cambie hay
 * que volver a volcar el plan aquí y desplegar.
 *
 * Los textos de `description` son los mismos del calendario. Solo se han
 * retirado marcas de formato (asteriscos, comillas invertidas y ">") para que
 * se lean bien como texto plano en el panel.
 *
 * FORMATO DE CADA TAREA
 * ---------------------
 * id          identificador estable; si lo cambias se pierde el "hecho"
 * date        YYYY-MM-DD en Europe/Madrid
 * time        hora de inicio HH:MM
 * endTime     hora de fin HH:MM
 * type        publicacion | cta | stories | descanso | revision
 * title       título corto, sin el prefijo "AFPX — " del calendario
 * description texto íntegro del evento
 */

export const PROMO_PLAN = {
  id: "algblpcm-2026-09",
  album: "A LA GENTE BUENA LE PASAN COSAS MALAS",
  calendarName: "ALGBLPCM",
  timezone: "Europe/Madrid",
  syncedAt: "2026-09-02",
  rangeStart: "2026-09-01",
  rangeEnd: "2026-09-30",
  tasks: [
    {
      id: "2026-09-02-cta-carrusel-reacciones",
      date: "2026-09-02",
      time: "18:30",
      endTime: "19:00",
      type: "cta",
      title: "CTA antes del carrusel de reacciones",
      description: `Sube un vídeo tuyo hablando de forma natural, sin sobreactuar y sin vender el álbum.

Texto orientativo para decir a cámara:
«He dejado pasar unos días porque quería ver qué os quedabais del disco. Decidme una canción o una frase que se os haya quedado.»

Después añade una CAJA DE PREGUNTAS.

Objetivo:
- Recoger respuestas reales.
- Reactivar la conversación antes de volver a publicar en feed.
- Hacer que el carrusel de esta noche no aparezca de la nada.
- Conseguir material que podamos reutilizar más adelante.

No pongas enlace al álbum aquí. No conviertas esta story en una llamada directa a escuchar. Queremos conversación, no promoción evidente.`
    },
    {
      id: "2026-09-02-publicar-carrusel-reacciones",
      date: "2026-09-02",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR carrusel de reacciones",
      description: `Este me parece importantísimo porque llevas varios días sin publicar sobre el álbum. No volvería diciendo simplemente «escuchad mi disco». Volvería demostrando que hay gente escuchándolo.

Antes, sobre las 18:30–19:00, vídeo tuyo hablando normal:

«He dejado pasar unos días porque quería ver qué os quedabais del disco. Decidme una canción o una frase que se os haya quedado.»

Caja de preguntas.

A las 21:15, carrusel de 6–8 slides:

Portada, comentarios, mensajes, reacciones, frame del videoclip y portada final.

Si utilizas DMs privados, ocultaría nombre/foto salvo que tengas claro que a esa persona le da igual.

No quiero que esto parezca un "gracias por todo". Quiero que parezca prueba de que el disco está teniendo vida fuera de ti.`
    },
    {
      id: "2026-09-03-cta-iceberg-vs-lux",
      date: "2026-09-03",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA Iceberg vs Lux",
      description: `Prepara el terreno para el Reel de mañana.

Story 1:
Usa un frame limpio del videoclip o una captura estética del álbum.

Texto:
«Ahora que ya lo habéis escuchado unos días…»

Story 2:
Encuesta:
ICEBERG / LUX

Story 3 opcional:
«Mañana abro una de las dos.»

No enseñes todavía el mejor fragmento del Reel. La idea es generar expectativa y, además, medir cuál despierta más interés.`
    },
    {
      id: "2026-09-03-stories-apoyo-carrusel",
      date: "2026-09-03",
      time: "21:15",
      endTime: "21:35",
      type: "stories",
      title: "Stories de apoyo al carrusel",
      description: `Revisa respuestas, menciones y comentarios del carrusel del día 2.

Haz solo una o dos stories:
- Repostea una reacción especialmente buena.
- O enseña una captura de comentario.
- Añade una frase breve, tipo: «esto era justo lo que quería que pasara con el disco».

No subas cinco reposts seguidos. El objetivo es mantener vivo el carrusel sin cansar.`
    },
    {
      id: "2026-09-04-publicar-reel-iceberg",
      date: "2026-09-04",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR Reel ICEBERG",
      description: `Primer Reel post-lanzamiento pensado específicamente para descubrimiento.

MATERIAL:
- Usa un fragmento de ICEBERG de 8–13 segundos.
- Debe entrar directamente en una parte fuerte. Nada de introducciones largas.
- Subtítulos grandes y limpios.
- Usa un plano visualmente claro y con buena lectura vertical.
- Si puedes cerrar en loop, mejor.

TEXTO EN PANTALLA:
ICEBERG
la parte que ves nunca es toda la historia

COPY:
Muy corto. No pongas «ya disponible» ni un CTA agresivo.
La publicación tiene que funcionar incluso para alguien que no sabe quién eres.

OBJETIVO:
- Descubrimiento.
- Compartidos por DM.
- Que la canción se pueda entender como pieza independiente.
- Empezar a defender el disco canción por canción.

IMPORTANTE:
No conviertas el Reel en un anuncio del álbum. La canción tiene que ser protagonista.`
    },
    {
      id: "2026-09-05-stories-apoyo-reel-iceberg",
      date: "2026-09-05",
      time: "20:30",
      endTime: "20:50",
      type: "stories",
      title: "Stories apoyo Reel ICEBERG",
      description: `Revisa comentarios y respuestas del Reel de ICEBERG.

Puedes hacer una de estas dos cosas:
1. Repostear una reacción buena.
2. Subir un frame distinto del videoclip y escribir: «Iceberg era de las que sabía que iban a entrar rápido.»

No publiques otro contenido fuerte. Hoy solo apoyamos el Reel.`
    },
    {
      id: "2026-09-06-cta-tema-favorito",
      date: "2026-09-06",
      time: "20:45",
      endTime: "21:05",
      type: "cta",
      title: "CTA tema favorito primera semana",
      description: `Story para detectar qué canciones están conectando tras varios días de escucha.

Texto:
«Vale, ya ha pasado una semana de verdad. ¿Cuál se os está quedando?»

Usa caja de preguntas.

No des opciones cerradas. Queremos respuestas espontáneas.

Guarda mentalmente o en notas:
- Canciones más repetidas.
- Frases que mencione la gente.
- Personas que repiten interacción.

Esto nos ayudará a decidir qué temas seguir empujando.`
    },
    {
      id: "2026-09-07-dia-limpio",
      date: "2026-09-07",
      time: "21:00",
      endTime: "21:15",
      type: "descanso",
      title: "Día limpio",
      description: `No publiques contenido promocional del álbum en feed.

Puedes:
- subir una story personal,
- estudio,
- calle,
- algo cotidiano,
- o no subir nada.

Objetivo: dar aire a la campaña para que el siguiente impacto vuelva a sentirse como contenido, no como insistencia.`
    },
    {
      id: "2026-09-08-cta-invierno",
      date: "2026-09-08",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA antes de INVIERNO",
      description: `Prepara emocionalmente el Reel de mañana.

Story 1:
Frame oscuro o imagen muy limpia.

Texto:
«Hay veces que pasar página también da miedo.»

Story 2:
Encuesta:
«¿Qué duele más?»
- no poder olvidar
- tener miedo de hacerlo

Story 3 opcional:
«Mañana os enseño la canción que mejor explica eso.»

No pongas todavía el título si quieres mantener un poco de misterio.`
    },
    {
      id: "2026-09-09-publicar-reel-invierno",
      date: "2026-09-09",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR Reel INVIERNO",
      description: `Esta publicación debe ser el contrapunto emocional a ICEBERG.

MATERIAL:
- Fragmento de INVIERNO.
- 8–14 segundos.
- Prioriza una frase que funcione por sí sola.
- Subtítulos grandes.
- Plano sobrio, melancólico y limpio.
- No satures de cortes. Deja respirar la frase.

IDEA CENTRAL:
Invierno trata de no querer pasar página porque existe el miedo de que superar el duelo también signifique olvidar.

GANCHO POSIBLE:
«Esta es para quien no quiere olvidar aunque le duela.»

COPY:
Muy corto.
Puedes usar:
«No hay verano. Solo invierno.»

OBJETIVO:
- Identificación emocional.
- Guardados.
- Compartidos.
- Que alguien piense «esto me representa» aunque no conozca el álbum entero.`
    },
    {
      id: "2026-09-10-stories-reacciones-invierno",
      date: "2026-09-10",
      time: "21:00",
      endTime: "21:20",
      type: "stories",
      title: "Stories reacciones INVIERNO",
      description: `Revisa qué ha comentado la gente en el Reel.

Si hay una reacción potente:
- repóstala.
- Añade una frase mínima.

Si no hay nada especialmente bueno:
- usa un frame del vídeo.
- Escribe: «creo que esta era de las que necesitaban salir después del disco, no antes.»

No fuerces interacción.`
    },
    {
      id: "2026-09-11-cta-carrusel-recorrido",
      date: "2026-09-11",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA antes del carrusel recorrido",
      description: `Prepara el carrusel de mañana explicando el recorrido emocional.

Story 1:
«Ahora que ya podéis escucharlo entero, hay algo que se entiende mejor.»

Story 2:
Encuesta:
«¿Qué parte del disco te pega más?»
- cuando se hunde
- cuando vuelve la luz

Story 3:
«Mañana os enseño el recorrido completo.»

No expliques todavía las etapas. El carrusel de mañana debe tener el efecto de ordenar el álbum en la cabeza de la gente.`
    },
    {
      id: "2026-09-12-publicar-carrusel-recorrido",
      date: "2026-09-12",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR carrusel recorrido emocional",
      description: `Carrusel conceptual para explicar cómo se mueve emocionalmente el álbum ahora que ya está publicado.

ESTRUCTURA PROPUESTA:
1. Portada: A LA GENTE BUENA LE PASAN COSAS MALAS
2. Duelo
3. Confusión
4. Rabia
5. Frío
6. Pérdida
7. Luz
8. Recaída
9. Resignación
10. PRESAGIO

VISUAL:
- Frames B/N de alto contraste.
- Diseño limpio.
- Poco texto por slide.
- Mantén coherencia con la estética del álbum.

COPY:
«Empieza en duelo. Termina en presagio. Lo de en medio tampoco sale bien.»

OBJETIVO:
- Dar profundidad al proyecto.
- Conseguir guardados y compartidos.
- Hacer que quien ya lo escuchó quiera volver a hacerlo con otra lectura.
- Reforzar que no son 12 canciones sueltas: existe un recorrido.`
    },
    {
      id: "2026-09-13-dia-limpio",
      date: "2026-09-13",
      time: "21:00",
      endTime: "21:15",
      type: "descanso",
      title: "Día limpio",
      description: `No publiques promoción nueva del álbum.

Puedes hacer story personal o silencio total.

La campaña necesita huecos para que las publicaciones fuertes tengan peso.`
    },
    {
      id: "2026-09-14-cta-trilogia",
      date: "2026-09-14",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA antes de MORIR / TE VEO / VIVIR",
      description: `Prepara la publicación más personal de la campaña post-lanzamiento.

Story 1:
«Hay tres canciones de este disco que en realidad son una sola herida.»

Story 2:
No hace falta encuesta. Puedes usar un frame muy limpio y poner:
«Mañana os cuento por qué.»

No reveles aún toda la historia. Queremos que el Reel del día siguiente tenga contexto y peso.`
    },
    {
      id: "2026-09-15-publicar-reel-trilogia",
      date: "2026-09-15",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR Reel MORIR / TE VEO / VIVIR",
      description: `Este Reel debe conectar MORIR, TE VEO y VIVIR como una sola pieza emocional.

GANCHO EN PANTALLA:
«Hay tres canciones de este disco que en realidad son una sola.»

MONTAJE:
- Orden: MORIR, TE VEO y VIVIR.
- Usa 2–4 segundos de cada una.
- Haz una transición limpia entre temas.
- Puedes incluir los títulos en pantalla.
- No alargues demasiado: intenta quedarte en 12–18 segundos.

MENSAJE:
Estas tres canciones están dedicadas a tu abuela y representan diferentes formas de intentar convivir con esa pérdida.

IMPORTANTE:
No conviertas el copy en un texto lacrimógeno enorme.
Sé directo, personal y real.

COPY POSIBLE:
«Las tres van al mismo sitio.»

OBJETIVO:
- Explicar una de las claves más profundas del álbum.
- Dar contexto nuevo a tres canciones que la gente ya puede escuchar.
- Provocar reescucha del bloque completo.`
    },
    {
      id: "2026-09-16-stories-apoyo-trilogia",
      date: "2026-09-16",
      time: "21:00",
      endTime: "21:20",
      type: "stories",
      title: "Stories apoyo trilogía",
      description: `Repostea una reacción buena si existe.

También puedes poner:
«Si habéis escuchado las tres seguidas ahora se entiende mejor.»

Si alguien te responde contando una pérdida personal, responde con cuidado y de manera humana. No uses esas respuestas como contenido sin permiso.`
    },
    {
      id: "2026-09-17-cta-presagio",
      date: "2026-09-17",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA antes de PRESAGIO",
      description: `Prepara el Reel de PRESAGIO aprovechando que fue precisamente la canción que menos se enseñó antes de la salida.

Story 1:
«Esta fue la canción que menos quise enseñar antes de sacar el disco.»

Story 2:
«Mañana entendéis por qué.»

No pongas encuesta.
No enseñes más de uno o dos segundos.
La rareza y el misterio son parte de la gracia.`
    },
    {
      id: "2026-09-18-publicar-reel-presagio",
      date: "2026-09-18",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR Reel PRESAGIO",
      description: `PRESAGIO debe sentirse diferente al resto.

GANCHO:
«Esta fue la canción que no quise enseñar antes de sacar el disco.»

MONTAJE:
- 7–12 segundos.
- Fragmento raro o característico.
- Menos edición explicativa.
- Deja que el sonido haga el trabajo.
- Puede ser más seco y más de culto.

COPY:
Una línea como máximo.
Ejemplo:
«Tenía que llegar al final.»

OBJETIVO:
- Presentar la canción más inesperada del proyecto.
- Premiar a quien ha seguido el álbum completo.
- Abrir conversación sobre cuál es el tema más raro o distinto.

NO HAGAS:
- Explicación larga.
- "Disponible en Spotify".
- CTA directo.`
    },
    {
      id: "2026-09-19-stories-reacciones-presagio",
      date: "2026-09-19",
      time: "21:00",
      endTime: "21:20",
      type: "stories",
      title: "Stories reacciones PRESAGIO",
      description: `Revisa si la gente confirma que PRESAGIO le parece distinta.

Puedes hacer una encuesta:
«¿Os la esperabais?»
- sí
- ni de coña

Después, si hay respuestas interesantes, guarda las mejores para futuras stories.`
    },
    {
      id: "2026-09-20-dia-limpio",
      date: "2026-09-20",
      time: "21:00",
      endTime: "21:15",
      type: "descanso",
      title: "Día limpio",
      description: `Nada de promoción fuerte.

Story personal opcional o silencio.

Objetivo: separar PRESAGIO del carrusel lírico de la siguiente semana.`
    },
    {
      id: "2026-09-21-cta-frases",
      date: "2026-09-21",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA frases que se han quedado",
      description: `Vamos a construir el carrusel de mañana con respuestas reales.

Story:
«¿Qué frase del disco se te ha quedado dentro?»

Usa CAJA DE PREGUNTAS.

IMPORTANTE:
- No sugieras frases.
- No pongas opciones.
- Queremos que salgan de memoria.
- Guarda capturas de todas las respuestas buenas.

Después selecciona 5–7 frases que se repitan o que tengan especial fuerza.`
    },
    {
      id: "2026-09-22-publicar-carrusel-frases",
      date: "2026-09-22",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR carrusel frases que se han quedado",
      description: `Este carrusel debe estar construido a partir de lo que haya respondido la gente el día anterior.

ESTRUCTURA:
1. Portada: «Las frases que se os han quedado»
2–7. Una frase por slide.
Última slide: título del álbum.

VISUAL:
- Frame relacionado con cada frase.
- Tipografía limpia.
- No metas párrafos largos.
- Usa exactamente las frases que hayan aparecido en respuestas siempre que funcionen visualmente.

COPY:
«Yo las escribí. Vosotros habéis decidido cuáles se quedan.»

OBJETIVO:
- Convertir al público en parte de la narrativa.
- Generar guardados.
- Generar compartidos.
- Mostrar que las letras están conectando de verdad.

Si una respuesta incluye el nombre de una persona o captura privada, no la publiques identificable sin permiso.`
    },
    {
      id: "2026-09-23-stories-apoyo-frases",
      date: "2026-09-23",
      time: "21:00",
      endTime: "21:20",
      type: "stories",
      title: "Stories apoyo carrusel de frases",
      description: `Repostea una o dos respuestas del carrusel.

Puedes poner:
«Hay frases que ni yo esperaba que fueran las que más se quedaran.»

No conviertas el día en una segunda publicación.`
    },
    {
      id: "2026-09-24-cta-lux",
      date: "2026-09-24",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA antes de LUX",
      description: `Después de varias publicaciones oscuras o emocionales, toca preparar un cambio de energía.

Story 1:
«A ver, pregunta seria.»

Story 2:
Encuesta:
«¿Qué AFPX os pega más?»
- oscuro
- con luz

Story 3:
Frame de LUX sin enseñar el mejor momento.
Texto:
«Mañana probamos otra cosa.»

Objetivo:
hacer que el Reel de LUX se sienta como cambio de color dentro de la campaña.`
    },
    {
      id: "2026-09-25-publicar-reel-lux",
      date: "2026-09-25",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR Reel LUX",
      description: `Este Reel tiene que ser el más inmediato y adictivo del mes.

MATERIAL:
- 8–12 segundos.
- Entra en el primer segundo con voz, beat o gesto visual fuerte.
- Elige el fragmento más pegadizo de LUX.
- Cortes algo más rápidos que en INVIERNO.
- Intenta que cierre en loop.

TEXTO:
Puedes limitarte a:
LUX

No hace falta explicar el concepto.

COPY:
Una línea.
Ejemplo:
«En mitad del disco, por fin entra algo de luz.»

OBJETIVO:
- Descubrimiento.
- Compartidos.
- Público nuevo.
- Comparar rendimiento con ICEBERG.

IMPORTANTE:
Este sí puede funcionar como contenido casi independiente del concepto completo del álbum.`
    },
    {
      id: "2026-09-26-cta-post-lux",
      date: "2026-09-26",
      time: "20:45",
      endTime: "21:05",
      type: "cta",
      title: "CTA post LUX: Iceberg vs Lux",
      description: `Ahora que ambas han tenido Reel, hacemos comparación real.

Story:
«Vale, ahora sí.»

Encuesta:
ICEBERG / LUX

No añadas tercera opción.
Queremos una comparación limpia.

Guarda el resultado porque puede servir para decidir qué canción merece una segunda oleada de contenido en octubre.`
    },
    {
      id: "2026-09-27-cta-un-mes",
      date: "2026-09-27",
      time: "18:45",
      endTime: "19:05",
      type: "cta",
      title: "CTA antes de 1 mes del álbum",
      description: `Prepara el Reel del primer mes.

Story 1:
«Mañana hace un mes.»

Story 2:
Puedes enseñar una captura de la portada, videoclip o una reacción antigua.

Story 3:
Pregunta:
«¿Qué tema os lleváis de este primer mes?»
Usa caja de preguntas.

Guarda respuestas para posibles overlays del Reel de mañana.`
    },
    {
      id: "2026-09-28-publicar-reel-un-mes",
      date: "2026-09-28",
      time: "21:15",
      endTime: "21:45",
      type: "publicacion",
      title: "PUBLICAR Reel 1 MES DEL ÁLBUM",
      description: `Reel de cierre de septiembre y resumen del primer mes de vida del disco.

TEXTO INICIAL:
1 MES

MONTAJE:
- Portada.
- Fragmentos del videoclip.
- VHS.
- Capturas de comentarios.
- Reacciones.
- Stories.
- Frames fuertes.
- Letras.
- Algún dato si merece la pena y queda natural.
- Final con portada y título.

TEXTO FINAL:
A LA GENTE BUENA LE PASAN COSAS MALAS

DURACIÓN:
12–20 segundos.

RITMO:
Más cinematográfico que frenético. Debe sentirse como resumen de una etapa.

COPY:
Aquí sí puedes ser un poco más personal, pero sin hacer una despedida definitiva.
La campaña continúa.

OBJETIVO:
- Celebrar el mes sin parecer un post de agradecimiento genérico.
- Reforzar que son 12 canciones, 32 minutos y una pieza visual completa.
- Recordar el universo del disco.
- Mandar de forma sutil al videoclip completo.

NO PONGAS:
«Gracias por todo» como idea central.
Queremos obra y recorrido, no ceremonia de cierre.`
    },
    {
      id: "2026-09-29-stories-agradecimiento",
      date: "2026-09-29",
      time: "20:45",
      endTime: "21:05",
      type: "stories",
      title: "Stories agradecimiento + vídeo completo",
      description: `Haz una o dos stories máximo.

Story 1:
Mensaje breve y personal agradeciendo a quien ha estado escuchando durante este mes.

Story 2:
Frame del vídeo completo.
Añade enlace a YouTube.

Texto posible:
«Si todavía no lo habéis visto entero, está aquí.»

Este es uno de los pocos momentos del mes donde sí podemos usar enlace directo sin que parezca spam.`
    },
    {
      id: "2026-09-30-revision-septiembre",
      date: "2026-09-30",
      time: "18:30",
      endTime: "19:00",
      type: "revision",
      title: "Revisión de septiembre y decisión de octubre",
      description: `No publiques nada por obligación.

Si haces story:
«Septiembre cerrado. Ahora toca ver qué canción sigue.»

TRABAJO INTERNO:
Revisa las publicaciones del mes y apunta:
- Alcance.
- Reproducciones.
- Tiempo de visualización si está disponible.
- Compartidos.
- Guardados.
- Comentarios.
- Seguidores obtenidos.
- Respuestas a stories.
- Qué canción generó más mensajes.
- Qué publicación llegó a más no seguidores.

Decide:
1. Qué tema merece segunda oleada en octubre.
2. Qué Reel repetirías conceptualmente.
3. Qué formato funcionó peor y no merece insistencia.
4. Si ICEBERG o LUX debe funcionar como siguiente punta de lanza.
5. Qué canciones todavía están poco explotadas.

El objetivo de hoy no es publicar por publicar: es usar septiembre para decidir la siguiente fase.`
    }
  ]
};

export default PROMO_PLAN;
