import { APP_INSTANCE_NAME } from '../config/github.ts';
import type { Messages } from './types';

const es: Messages = {
  meta: {
    homeTitle: `${APP_INSTANCE_NAME} – Moderación en directo con IA`,
    homeDescription:
      'Cuestionarios, Q&A y sondeos rápidos con IA transparente. Descubre los temas comunes y dirige en directo. Gratis, código abierto, sin cuenta.',
    siteNameInfo: `${APP_INSTANCE_NAME} – Información`,
    ogLocale: 'es_ES',
  },
  nav: {
    ariaLabel: 'Navegación principal',
    workflow: 'Cómo funciona',
    features: 'Funciones',
    accessibility: 'Accesibilidad',
    trust: 'Confianza',
    comparison: 'Comparativa',
    faq: 'FAQ',
    tryNow: 'Probar ahora',
    menuOpen: 'Abrir menú',
    menuClose: 'Cerrar menú',
    menu: 'Menú',
    skipToContent: 'Ir al contenido',
  },
  languageSwitcher: {
    label: 'Idioma',
    currentLanguage: 'Español',
    chooseLanguage: 'ES – Español – Elegir idioma',
  },
  themeSwitcher: {
    label: 'Apariencia',
    system: 'Configuración del sistema',
    light: 'Claro',
    dark: 'Oscuro',
    chooseAppearance: 'Elegir la apariencia',
  },
  footer: {
    impressum: 'Aviso legal',
    privacy: 'Privacidad',
    accessibility: 'Accesibilidad',
  },
  cta: {
    appOpen: 'Abrir la aplicación',
    quizCreate: 'Crear un cuestionario',
    backToApp: `Volver a ${APP_INSTANCE_NAME}`,
    tryLive: 'Probarlo en directo ahora',
    howItWorks: 'Cómo funciona',
    viewOpenSource: 'Ver el código fuente',
  },
  hero: {
    eyebrow: 'Moderación en directo para educación y organizaciones',
    title: 'Entiende lo que le importa a tu grupo.',
    trustLine: 'Gratis · Código abierto · Sin cuenta',
    euHosting: 'Alojamiento en la UE',
    lead: 'Cuestionarios, Q&A y sondeos rápidos para la enseñanza y la moderación, con análisis transparente de textos mediante IA. Descubre temas comunes, distintos puntos de vista y qué merece atención. Crea preguntas de todos los tipos y dirige la sesión desde el móvil.',
    a11yLink: 'Cumple las WCAG 2.2, nivel AA',
    a11ySuffix: ': teclado, lectores de pantalla y tiempo de respuesta ajustable.',
    cards: [
      {
        title: 'Crea y dirige desde el móvil',
        text: 'Prepara cualquier tipo de pregunta y dirige la sesión en directo desde el móvil',
      },
      {
        title: 'Lenguaje y significado',
        text: 'Palabras, expresiones y temas comunes en preguntas y respuestas libres',
      },
      {
        title: 'Brújula de moderación',
        text: 'Las preguntas, los cuestionarios y los sondeos te orientan sobre el siguiente paso',
      },
      {
        title: 'Código abierto y autoalojable',
        text: 'Análisis de textos con IA sin servicios externos',
      },
    ],
  },
  estimate: {
    eyebrow: 'Nuevo en el cuestionario en directo',
    title: 'Estima, debate y compara dos rondas',
    lead: 'Usa estimaciones numéricas para fechas, órdenes de magnitud, medidas y probabilidades. Fija un valor de referencia, un intervalo de entrada y una tolerancia. Los participantes solo tienen que introducir un número.',
    summary: [
      'El intervalo de entrada determina qué valores se pueden introducir.',
      'El intervalo de tolerancia determina qué estimaciones cuentan como correctas.',
      'La distribución de respuestas permanece oculta hasta que se muestran los resultados.',
      'La ronda 1 y la ronda 2 se comparan después del debate.',
    ],
    docsLink: 'Abrir la documentación de la pregunta de estimación numérica',
    demoAria:
      'Ejemplo de resultados de una pregunta de estimación numérica sobre la Revolución francesa',
    hostView: 'Vista de moderación tras mostrar los resultados',
    demoQuestion: '¿Cuándo comenzó la Revolución francesa?',
    reference: 'Referencia 1789',
    toleranceBand: 'Banda de tolerancia',
    toleranceValue: '1700 a 1900',
    plausibilityBand: 'Intervalo de entrada permitido',
    plausibilityValue: '1500 a 2000',
    histogramNote:
      'El histograma, la línea de referencia y el intervalo de tolerancia aparecen después de mostrar los resultados. Hasta entonces solo verás cuántas personas han respondido.',
    median: 'Mediana',
    inBand: 'dentro de la tolerancia',
    round2: 'Ronda 2',
    round2Value: '14 respuestas más próximas al valor de referencia',
  },
  confidence: {
    eyebrow: 'Análisis didáctico',
    title: '¿Respuesta correcta o incorrecta, y con qué seguridad?',
    lead: 'Después de responder a una pregunta puntuable, los participantes pueden indicar su seguridad del 1 al 5. Así puedes detectar respuestas incorrectas con alta seguridad, que pueden indicar una concepción errónea. Usa estas señales para preparar la puesta en común y revísalas en el informe PDF al finalizar la sesión.',
    summary: [
      'Ajuste opcional para preguntas puntuables, no un tipo de pregunta independiente.',
      'Escala del 1 al 5 después de responder, sin efecto en los puntos.',
      'Tras mostrar los resultados, quien dirige la sesión puede comparar el acierto con la seguridad.',
      'Las respuestas incorrectas con alta seguridad pueden indicar posibles concepciones erróneas.',
      'Al terminar la sesión, usa el informe PDF para preparar la puesta en común.',
    ],
    docsConfidence: 'Documentación de seguridad en la respuesta',
    docsExport: 'Documentación del informe de resultados en PDF',
    demoAria: 'Ejemplo de acierto y seguridad en la respuesta tras mostrar los resultados',
    hostView: 'Vista de moderación tras mostrar los resultados',
    demoQuestion: '¿Qué estructura es la más estable?',
    badge: 'Seguridad en la respuesta',
    matrix: [
      { label: 'Correcta · seguridad baja', count: 3, tone: 'emerald' },
      { label: 'Correcta · seguridad media', count: 8, tone: 'emerald' },
      { label: 'Correcta · seguridad alta', count: 11, tone: 'emerald' },
      { label: 'Incorrecta · seguridad baja', count: 2, tone: 'slate' },
      { label: 'Incorrecta · seguridad media', count: 4, tone: 'amber' },
      { label: 'Incorrecta · seguridad alta', count: 2, tone: 'rose' },
    ],
    falseHighTitle: '2 respuestas incorrectas con alta seguridad',
    falseHighText:
      'La opción B se seleccionó dos veces con alta seguridad. Puede indicar una concepción errónea que conviene retomar en la puesta en común.',
    consolidated: 'Consolidado',
    misconceptionRisk: 'Posible concepción errónea',
    fragile: 'Aún no consolidado',
    afterSessionAria: 'Exportación al terminar la sesión',
    afterSession: 'Al terminar la sesión',
    debriefing: 'Puesta en común',
    resultsPdf: 'Informe de resultados (PDF)',
    exportNote:
      'El informe está listo para imprimir e incluye un análisis de la comprensión y la seguridad en la respuesta, un mapa de calor y los enunciados completos. Ábrelo desde la vista de moderación o la tarjeta del cuestionario. La exportación CSV para hojas de cálculo está en «Más».',
  },
  qaWall: {
    eyebrow: 'Un espacio para las preguntas del público',
    title: 'Recoge preguntas, establece prioridades y descubre temas comunes',
    lead: 'Lleva las inquietudes de tu grupo al debate. Dos vistas de análisis te ayudan a detectar expresiones recurrentes y temas comunes, aunque las preguntas se formulen de manera muy distinta.',
    signals: [
      {
        label: 'Moderación previa',
        text: 'Revisa las preguntas antes de publicarlas para los participantes.',
      },
      {
        label: 'Voto colectivo',
        text: 'Los votos a favor y en contra indican las prioridades, los puntos de desacuerdo y las necesidades de aclaración.',
      },
      {
        label: 'Palabras y expresiones',
        text: 'Los términos conservan su contexto. Puedes agrupar formas como «resultado» y «resultados».',
      },
      {
        label: 'Temas',
        text: 'Las aportaciones se agrupan por su significado. La IA alojada localmente puede asignar nombres breves a los grupos.',
      },
      {
        label: 'Aportaciones y ponderación',
        text: 'Consulta las preguntas originales. Pondera la nube según la frecuencia, el saldo de votos, el apoyo claro o los votos divididos.',
      },
      {
        label: 'Brújula de moderación',
        text: 'Identifica los asuntos que podrías abordar a continuación con tu grupo.',
      },
    ],
    docsLink:
      'Consulta en GitHub cómo se ordenan las preguntas de Q&A y se calculan los votos divididos',
    demoAria: 'Ejemplo de muro de preguntas con moderación, votos y nube de palabras',
    hostView: 'Vista de moderación de Q&A',
    demoTitle: 'Preguntas sobre el evento',
    moderationActive: 'Moderación previa activa',
    sortMostSupported: 'Saldo de votos',
    sortBest: 'Apoyo claro',
    sortControversial: 'Votos divididos',
    questions: [
      {
        score: '+11',
        title: '¿En qué se diferencia el Q&A del texto libre en el cuestionario?',
        meta: '100 % a favor · 11 votos',
      },
      {
        score: '+12',
        title: '¿Cuándo está una estimación dentro de un intervalo aceptable?',
        meta: '83,3 % a favor · 18 votos',
      },
      {
        score: '+4',
        title: '¿Debemos ocultar realmente los resultados antes del debate?',
        meta: '64,3 % a favor · 14 votos',
      },
    ],
    wordCloud: 'Nube de palabras de Q&A',
    wordCloudHint: 'El tamaño de los términos refleja la ponderación de las preguntas.',
    frozenLive: 'Visualización en pausa',
    terms: [
      { label: 'Banda de tolerancia', className: 'text-3xl text-landing-primary' },
      { label: 'Debate', className: 'text-2xl text-landing-status-emerald' },
      { label: 'Q&A', className: 'text-4xl text-landing-fg' },
      { label: 'Plausibilidad', className: 'text-xl text-landing-status-amber' },
      { label: 'Votos divididos', className: 'text-2xl text-landing-status-rose' },
      { label: 'Peer Instruction', className: 'text-lg text-landing-fg-muted' },
      { label: 'Moderación', className: 'text-3xl text-landing-tertiary' },
      { label: 'Necesidad de aclaración', className: 'text-xl text-landing-status-violet' },
    ],
    nextStep:
      'Siguiente paso en la brújula: comentar con el grupo la pregunta con votos divididos. Ábrela directamente desde la brújula.',
  },
  compass: {
    eyebrow: 'Ya en la sesión en directo',
    title: 'La brújula de moderación te ayuda a elegir el siguiente paso',
    lead: 'Durante la sesión, la brújula te ayuda a elegir el siguiente paso a partir de preguntas sin responder, nubes de palabras, resultados y opiniones sobre el ritmo. Revisa las señales y sus fuentes, y decide cómo continuar.',
    summary: [
      'Abre «Brújula» en cualquier vista en directo.',
      '«Siguiente paso» propone una acción concreta en la parte superior.',
      'Debajo aparecen opiniones sobre el ritmo, preguntas con votos divididos y puntos por aclarar.',
      'Abre directamente la pregunta, la nube de palabras o los resultados.',
      'Tú decides. La brújula no dirige la sesión por su cuenta.',
    ],
    docsLink: 'Cómo funciona la brújula',
    tryLink: 'Pruébala en la aplicación',
    demoAria: 'Ejemplo de la brújula de moderación con el siguiente paso y señales en directo',
    hostView: 'Vista de moderación',
    demoTitle: 'Brújula de moderación',
    nextLabel: 'Siguiente paso',
    nextTitle: 'Comentar con el grupo la pregunta con votos divididos',
    nextText:
      'La pregunta sobre ocultar los resultados divide al grupo. Aclárala antes de continuar.',
    cards: [
      {
        label: 'Preguntas con votos divididos',
        text: 'El grupo está dividido: hay muchos votos a favor y en contra.',
        tone: 'rose',
      },
      {
        label: 'Opiniones sobre el ritmo de la presentación',
        text: 'Varias personas indican que el ritmo es demasiado rápido. Conviene hacer una breve pausa.',
        tone: 'amber',
      },
      {
        label: 'Por aclarar',
        text: 'Sigue sin respuesta una pregunta con mucho apoyo.',
        tone: 'violet',
      },
    ],
    sourcesLabel: 'Saltar directamente a',
    sources: ['Q&A', 'Nube de palabras', 'Cuestionario', 'Sondeo rápido'],
    note: 'La brújula solo utiliza información ya disponible para quien dirige la sesión. No evalúa a participantes individuales.',
  },
  workflow: {
    eyebrow: 'Para docencia, formación y talleres',
    title: 'De la idea a la sesión en directo en pocos minutos',
    lead: 'Prepara el contenido, invita a los participantes y dirige la sesión. Después, analiza los resultados.',
    stepLabel: 'Paso',
    steps: [
      {
        number: '01',
        title: 'Preparar un cuestionario',
        description:
          'Crea preguntas o importa contenido desde el móvil, en todos los formatos. Usa Markdown, KaTeX, respuestas cortas, estimaciones numéricas, emparejamiento, ordenación y clasificación.',
      },
      {
        number: '02',
        title: 'Compartir la biblioteca',
        description:
          'La biblioteca de cuestionarios permanece en tu dispositivo, lo que ayuda a proteger tus datos. Usa un enlace de sincronización para abrirla en un ordenador prestado en lugar de llevar una memoria USB. Comparte el enlace con otras personas para usarla y editarla conjuntamente. Crea el enlace en la biblioteca. Si recibes uno, pégalo en la página de inicio.',
      },
      {
        number: '03',
        title: 'Iniciar una sesión',
        description:
          'Empieza sin cuenta: abre una sesión, elige un estilo y comparte el código de sesión o el código QR. También puedes conectar un móvil o una tableta y abrir la vista de presentación en un proyector.',
      },
      {
        number: '04',
        title: 'Dirigir en directo',
        description:
          'Controla la sesión desde el móvil mientras te mueves por la sala. Los participantes responden, hacen preguntas y ayudan a establecer prioridades. La brújula de moderación sugiere un siguiente paso. Las vistas de moderación y presentación reúnen cuestionarios, Q&A, sondeos rápidos, nubes de palabras, fases de lectura, cuentas atrás, segundas votaciones y resultados.',
      },
      {
        number: '05',
        title: 'Revisar y exportar',
        description:
          'Al terminar la sesión, abre el informe en PDF para consultar los enunciados completos y el análisis de la comprensión y la seguridad en la respuesta. El análisis y el informe de la última sesión siguen disponibles en la biblioteca. La exportación CSV para hojas de cálculo está en «Más».',
      },
    ],
  },
  pairing: {
    eyebrow: 'Moderación desde el móvil',
    title: 'Controla la presentación desde el móvil o la tableta',
    lead: 'Conecta un móvil o una tableta para controlar la sesión mientras te mueves por la sala. Escanea el código QR y confirma la conexión en el ordenador. Desde el dispositivo conectado solo podrás controlar la sesión actual. No necesitas otra cuenta.',
    whyTitle: 'Qué puede hacer el dispositivo conectado',
    summary: [
      'Muévete por la sala sin perder el control de la presentación.',
      'Controla preguntas, resultados, Q&A, sondeos rápidos y el final de la sesión, además del avance de diapositivas.',
      'Sin cuenta en el teléfono: puedes dárselo a una persona de apoyo sin compartir contraseñas.',
      'Sin compartir credenciales: muestra el QR y confirma la conexión en el ordenador. Desde el móvil solo podrás controlar esta sesión.',
      'La biblioteca permanece en el ordenador. El dispositivo conectado no puede editar ni eliminar cuestionarios.',
    ],
    laptopLabel: 'Portátil y proyector',
    laptopText:
      'El ordenador y el proyector muestran la presentación. Confirma aquí la conexión. La biblioteca permanece en este ordenador.',
    phoneLabel: 'Teléfono o tableta',
    phoneText: 'Controla la sesión actual mientras te mueves por la sala, sin otra cuenta.',
    demoAria: 'El portátil muestra la presentación; el teléfono controla la sesión',
  },
  features: {
    eyebrow: `Lo que distingue a ${APP_INSTANCE_NAME}`,
    title: 'De la participación a la comprensión',
    lead: 'Convierte las preguntas, las respuestas y las opiniones en información que puedes comprobar. Identifica inquietudes comunes y decide cómo continuar la sesión.',
    peerInstructionDescription:
      'Los participantes votan primero de forma individual, debaten sus razonamientos y después vuelven a votar. La comparación de ambas rondas muestra cómo cambiaron las respuestas.',
    items: [
      {
        title: 'Crea y dirige desde el móvil',
        description:
          'Crea todos los tipos de pregunta desde el móvil y controla cuestionarios, Q&A, sondeos rápidos y resultados en la misma vista de moderación. Dirige la sesión sin ordenador o conecta un dispositivo para controlar una presentación proyectada.',
        icon: 'phone',
      },
      {
        title: 'Presenta desde cualquier punto de la sala',
        description:
          'Conecta un móvil o una tableta para controlar preguntas, resultados, Q&A, sondeos rápidos y el final de la sesión. Escanea el QR y confirma la conexión en el ordenador. La biblioteca permanece en el ordenador, de modo que puedes ceder los controles sin compartir contraseñas.',
        icon: 'presenter',
      },
      {
        title: 'Listo en poco tiempo',
        description:
          'Inicia una sesión sin cuenta. Los participantes entran directamente con un código de 6 caracteres o un código QR.',
        icon: 'single',
      },
      {
        title: 'Seguridad en la respuesta durante el cuestionario',
        description:
          'Los participantes indican cuánta seguridad tienen en su respuesta. Las respuestas incorrectas con alta seguridad pueden indicar posibles concepciones erróneas. Usa estas señales para preparar la puesta en común y consultarlas en el informe PDF.',
        icon: 'confidence',
      },
      {
        title: 'Informe de resultados para la puesta en común',
        description:
          'Al terminar la sesión, exporta un informe PDF listo para imprimir con gráficos, textos de preguntas y seguridad en la respuesta. La exportación CSV para hojas de cálculo sigue disponible en «Más».',
        icon: 'export',
      },
      {
        title: 'Estimaciones numéricas para aprender en grupo',
        description:
          'Pide al grupo que estime fechas, órdenes de magnitud o medidas. Define un valor de referencia y un intervalo de tolerancia. Consulta las estadísticas y, si quieres, inicia una segunda ronda.',
        icon: 'estimate',
      },
      {
        title: 'Más que un cuestionario estándar',
        description:
          'Respuesta única y múltiple, respuestas cortas, valoraciones, emparejamiento, ordenación, clasificación, fase de lectura, Peer Instruction y presentación para apoyar el aprendizaje y la moderación en directo.',
        icon: 'toggle',
      },
      {
        title: 'Un espacio para las preguntas del público',
        description:
          'Q&A permite revisar antes de publicar, fijar, archivar, votar a favor o en contra y ordenar por saldo de votos, apoyo claro o votos divididos.',
        icon: 'qa',
      },
      {
        title: 'Nubes de palabras con significado',
        description: `Alterna entre «Palabras y expresiones» y «Temas». En las respuestas libres, ${APP_INSTANCE_NAME} te propone tipos de palabras adecuados a la pregunta: conceptos, actividades o características. En Q&A, puedes dar más peso a las preguntas con votos divididos.`,
        icon: 'cloud',
      },
      {
        title: 'IA que puedes entender',
        description:
          'Consulta las aportaciones originales, detecta los agrupamientos inciertos y descubre cómo se ha realizado el análisis. Los nombres de los temas orientan, no evalúan a las personas.',
        icon: 'ai',
      },
      {
        title: 'Brújula de moderación en la sesión',
        description:
          'Recibe una sugerencia a partir de las opiniones sobre el ritmo, preguntas con votos divididos o resultados que conviene comentar. Abre «Brújula», revisa las señales y decide el siguiente paso.',
        icon: 'compass',
      },
      {
        title: 'Para distintos contextos',
        description:
          'Adapta la sesión a tu grupo. Elige un estilo, activa el modo por equipos o permite que los participantes usen apodos o participen de forma anónima.',
        icon: 'bolt',
      },
      {
        title: 'Cumple las WCAG 2.2, nivel AA',
        description:
          'Uso con teclado, anuncios de lector de pantalla, tiempo de respuesta ajustable individualmente e informes PDF/UA-1 — para que más personas puedan participar de forma autónoma en sesiones en directo.',
        icon: 'a11y',
      },
      {
        title: 'Privacidad y control',
        description:
          'La biblioteca de cuestionarios se guarda en tu navegador. Las opciones de eliminación de datos y el alojamiento en tus propios servidores te dan más control sobre los contenidos y los datos de las sesiones.',
        icon: 'tools',
      },
      {
        title: 'Código abierto con despliegue y gestión operativa',
        description:
          'Docker, PostgreSQL, Redis y un registro de actividad administrativa permiten alojar y gestionar la plataforma y consultar las acciones administrativas.',
        icon: 'server',
      },
    ],
  },
  leaderboard: {
    eyebrow: 'Estilo Lúdico',
    title: 'Una clasificación que anima al grupo a participar',
    lead: 'Apodos de animales, puntos y respuestas correctas: una clasificación sin nombres reales. El estilo Lúdico presenta los resultados en directo sobre un fondo oscuro que facilita la lectura.',
    points: [
      'Apodos de animales en lugar de nombres reales',
      'Puntos y respuestas correctas de un vistazo',
      'El mismo aspecto en claro y en oscuro',
    ],
    demoAria: 'Ejemplo de clasificación en directo con el estilo Lúdico',
    boardTitle: 'Clasificación',
    winnerLabel: 'Va en cabeza',
    winnerMeta: 'Con {score} puntos',
    rankCol: 'Puesto',
    nicknameCol: 'Apodo',
    pointsCol: 'Puntos',
    correctCol: 'Correcto',
    names: [
      'Cara de gato',
      'Loro',
      'Oso',
      'Ratón',
      'Cisne',
      'Dragón',
      'Mariposa',
      'Oso 2',
      'Dragón 8',
      'Jirafa',
    ],
  },
  structuredQuestionTypes: {
    eyebrow: 'Tipos de pregunta estructurados',
    title: 'Empareja, ordena y clasifica, con resultados que puedes analizar',
    lead: 'Explora relaciones, secuencias y categorías con preguntas interactivas que puedes crear íntegramente desde el móvil. Las soluciones permanecen ocultas durante la votación. Después de mostrar los resultados puedes revisar las respuestas correctas y los errores frecuentes.',
    interactionLabel: 'Interacción',
    exampleLabel: 'Ejemplo didáctico',
    resultLabel: 'Resultados',
    scoringNote:
      'Los tres formatos se puntúan. Actualmente, una respuesta recibe todos los puntos o ninguno; no hay puntuación parcial.',
    revealNote:
      'Durante la votación permanecen ocultos los pares correctos, el orden correcto y las categorías de destino. La solución y las distribuciones detalladas aparecen después de mostrar los resultados.',
    items: [
      {
        id: 'matching',
        title: 'Emparejamiento',
        description:
          'Relacionar uno a uno términos, definiciones o ejemplos. Los resultados muestran las confusiones más frecuentes.',
        interaction:
          'Empareja cada elemento de la izquierda con uno de la derecha. Cada elemento se usa una vez y hay que completar todos los pares.',
        example: 'Relacionar fechas históricas con sus acontecimientos.',
        result: 'Pares correctos, tasas de acierto y emparejamientos erróneos frecuentes.',
        symbol: 'A↔B',
      },
      {
        id: 'ordering',
        title: 'Ordenación',
        description:
          'Colocar pasos, acontecimientos o fases de un proceso en el orden correcto. Los resultados muestran qué posiciones generaron más dudas.',
        interaction:
          'Ordena todos los elementos con los controles visibles o con el teclado. No hace falta arrastrar y soltar.',
        example: 'Ordenar las fases de un proceso biológico.',
        result: 'Secuencia correcta, distribución por posición e intercambios frecuentes.',
        symbol: '1→3',
      },
      {
        id: 'categorisation',
        title: 'Clasificación',
        description:
          'Asignar términos o ejemplos a las categorías correspondientes. Los resultados muestran las distinciones bien comprendidas y los errores de clasificación más frecuentes.',
        interaction: 'Asigna cada elemento a una sola categoría hasta clasificarlos todos.',
        example: 'Clasificar obras literarias por época.',
        result: 'Clasificación correcta, distribución por categoría y errores frecuentes.',
        symbol: '▦',
      },
    ],
  },
  accessibility: {
    eyebrow: 'Accesibilidad',
    title: 'WCAG 2.2 AA — para que más personas puedan participar de forma autónoma',
    lead: `Para escuelas, universidades y formación continua, la accesibilidad suele ser un criterio decisivo. ${APP_INSTANCE_NAME} cumple las Web Content Accessibility Guidelines (WCAG) 2.2 en el nivel AA — con uso de teclado, compatibilidad con lectores de pantalla, tiempo de respuesta ajustable individualmente e informes PDF estructurados de forma accesible.`,
    benefits: [
      {
        title: 'Uso con teclado',
        description:
          'Los recorridos principales se pueden usar sin ratón. Los indicadores de foco visibles y un enlace para saltar al contenido facilitan la navegación.',
      },
      {
        title: 'Compatibilidad con lectores de pantalla en directo',
        description:
          'Los lectores de pantalla anuncian cambios importantes al entrar en una sesión, enviar respuestas y pasar a otra fase.',
      },
      {
        title: 'Tiempo de respuesta ajustable individualmente',
        description:
          'En preguntas con temporizador, elige el tiempo estándar, «Tiempo ×10» o «Sin plazo». Estas opciones permiten adaptar el tiempo de respuesta a las necesidades individuales durante la sesión.',
      },
      {
        title: 'Informe de resultados con estructura accesible',
        description:
          'El informe listo para imprimir está validado según PDF/UA-1 e incluye título, idioma y etiquetas estructurales para el seguimiento y la difusión accesible.',
      },
    ],
    statementLink: 'Abrir la declaración de accesibilidad',
  },
  trust: {
    eyebrow: 'Confianza',
    title: 'Años de experiencia en tecnología educativa',
    lead: `${APP_INSTANCE_NAME} forma parte del ecosistema ARSnova y se apoya en años de investigación, práctica docente y desarrollo de tecnología educativa.`,
    proofItems: [
      { value: 'Desde 2012', label: 'Trayectoria de ARSnova en educación y tecnología educativa' },
      { value: 'WCAG 2.2 AA', label: 'Accesibilidad verificada para docencia e instituciones' },
      {
        value: 'Interfaz en 5 idiomas',
        label: 'Alemán, inglés, francés, español, italiano',
      },
      { value: 'Código abierto', label: 'Código transparente en lugar de sistemas opacos' },
    ],
    items: [
      {
        quote:
          'Protección de la privacidad: los datos personales no se almacenan de forma permanente en el servidor.',
        source: 'DeLFI 2017',
        tag: 'Investigación',
      },
      {
        quote:
          'Evaluación de la experiencia de usuario mediante una comparación directa con Kahoot! para comprobar la eficacia del diseño.',
        source: 'fnm-austria',
        tag: 'Estudio',
      },
      {
        quote:
          'La privacidad desde el diseño y la apertura técnica son un verdadero factor diferencial para contextos europeos de tecnología educativa.',
        source: 'Análisis de publicaciones',
        tag: 'Arquitectura',
      },
      {
        quote: 'Probado en entornos educativos reales, no solo descrito como concepto.',
        source: 'Uso en contextos de docencia y formación',
        tag: 'Práctica',
      },
    ],
    referencesPrefix: 'Las referencias completas y la biblioteca de publicaciones de base están en',
    referencesLink: 'ARSnova-Recherche.pdf',
    referencesSuffix: 'en GitHub.',
  },
  comparison: {
    eyebrow: 'Diferenciación',
    title: 'Más allá de las votaciones',
    lead: `Mentimeter y Slido también ofrecen nubes de palabras y agrupación mediante IA. ${APP_INSTANCE_NAME} reúne el análisis lingüístico, los temas comunes, las señales didácticas y las sugerencias de moderación en una plataforma abierta.`,
    points: [
      {
        title: 'Lenguaje en contexto',
        description:
          'La nube extrae palabras y expresiones del texto de las preguntas y respuestas. En el análisis de respuestas libres eliges los tipos de palabras que mejor encajan con tu pregunta. Así distingues «no útil» de «útil».',
      },
      {
        title: 'Temas comunes con aportaciones originales',
        description:
          'Descubre inquietudes comunes pese a las distintas formulaciones. Consulta las aportaciones que forman un tema y detecta las agrupaciones inciertas.',
      },
      {
        title: 'De los resultados a la acción',
        description:
          'La brújula combina Q&A, nubes de palabras, cuestionarios y sondeos rápidos para ayudarte a aclarar dudas, debatir desacuerdos y ajustar el ritmo.',
      },
      {
        title: 'Libertad para moverte mientras moderas',
        description:
          'Crea preguntas de todos los tipos y dirige la sesión desde el móvil. Si lo necesitas, conecta un segundo dispositivo para presentar, sin otra cuenta.',
      },
      {
        title: 'Empieza sin complicaciones',
        description:
          'Inicia una sesión gratis y sin cuenta. Los participantes entran mediante código o QR. Los controles accesibles facilitan la participación.',
      },
      {
        title: 'IA y datos bajo tu control',
        description:
          'Código abierto y autoalojable, con la biblioteca de cuestionarios guardada en tu navegador. El análisis de textos con IA está diseñado para servidores propios, sin servicios de IA externos.',
      },
    ],
    comparePrefix: 'Consulta la comparativa completa de funciones en la documentación:',
    compareLink: 'Abrir la comparación en GitHub',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Preguntas frecuentes antes del primer uso',
    answerLabel: 'Respuesta',
    items: [
      {
        question: '¿Hace falta una cuenta para dirigir una sesión o participar?',
        answer:
          'No. Una sesión puede iniciarse sin cuenta. Los participantes entran con código o QR.',
      },
      {
        question: '¿Puedo crear un cuestionario y dirigir una sesión por completo desde el móvil?',
        answer:
          'Sí. Crea todos los tipos de pregunta desde el móvil: respuesta única y múltiple, respuesta corta, estimación numérica, emparejamiento, ordenación y clasificación. La misma vista de moderación controla cuestionarios, Q&A, sondeos rápidos y resultados. También puedes conectar otro dispositivo para controlar desde el móvil una presentación proyectada, sin otra cuenta.',
      },
      {
        question: '¿Puedo controlar la sesión desde el teléfono?',
        answer:
          'Sí. Al iniciar la presentación, escanea el código QR que aparece en el ordenador y confirma allí la conexión. Desde el móvil puedes gestionar las preguntas, mostrar los resultados, dirigir las Q&A y los sondeos rápidos y finalizar la sesión sin necesidad de una cuenta. Esta conexión no da acceso a tu biblioteca de cuestionarios. Así puedes delegar la moderación sin compartir contraseñas.',
      },
      {
        question: '¿Dónde están los datos?',
        answer: `La biblioteca de cuestionarios se guarda en tu navegador. Cuando inicias una sesión en directo con un cuestionario, ${APP_INSTANCE_NAME} envía al servidor una copia del cuestionario elegido. El análisis de textos con IA está diseñado para servidores propios, sin servicios de IA externos.`,
      },
      {
        question:
          '¿Puedo usar la biblioteca de cuestionarios en otro dispositivo o con otras personas?',
        answer:
          'Sí. Crea un enlace de sincronización en la biblioteca y pégalo en la página de inicio del otro dispositivo. Así puedes abrir la biblioteca en un ordenador prestado en lugar de llevar una memoria USB. Comparte el mismo enlace con otras personas para usar y editar la biblioteca conjuntamente.',
      },
      {
        question: `¿Puedo autoalojar ${APP_INSTANCE_NAME}?`,
        answer:
          'Sí. La plataforma es de código abierto y está diseñada para funcionar con Docker, PostgreSQL y Redis.',
      },
      {
        question: '¿Puedo exigir un código de acceso para iniciar sesiones en mi instancia?',
        answer:
          'Sí. Si alojas la plataforma, puedes exigir un código de acceso para subir cuestionarios e iniciar nuevas sesiones en directo. El sondeo rápido empieza después con el acceso de la sesión. Comparte el código con quienes dirigen las sesiones. Lo introducirán al realizar la primera acción protegida en una pestaña. El acceso dura ocho horas de forma predeterminada. Los participantes entran con un código de sesión o un enlace QR. Puedes crear y editar cuestionarios en tu dispositivo sin código de acceso.',
        link: {
          label: 'Configurar el código de acceso (en alemán)',
          target: 'instanceCreateAccess',
        },
      },
      {
        question: '¿Qué es la seguridad en la respuesta?',
        answer:
          'Es un ajuste opcional para las preguntas puntuables. Después de responder, los participantes indican su seguridad del 1 al 5. No afecta a los puntos. Al mostrar los resultados, puedes comparar el acierto con la seguridad. Una respuesta incorrecta con alta seguridad puede indicar una concepción errónea. Estos datos también aparecen en el informe PDF.',
      },
      {
        question: '¿Puedo exportar los resultados de la sesión?',
        answer:
          'Sí. Al terminar la sesión, abre el informe de resultados en PDF con seguridad en la respuesta, prioridades para la puesta en común y textos completos de las preguntas. El informe de la última sesión sigue disponible en la biblioteca. Los datos en CSV para hojas de cálculo están en «Más».',
      },
      {
        question: '¿Qué tiene de especial la pregunta de estimación numérica?',
        answer:
          'El intervalo de entrada determina los valores permitidos y el de tolerancia determina qué respuestas son correctas. La distribución permanece oculta durante la votación. Después de un debate puedes realizar una segunda ronda y comparar las estadísticas de ambas.',
      },
      {
        question: '¿Qué puede hacer el muro de preguntas?',
        answer:
          'Los participantes envían preguntas y votan a favor o en contra. Quien dirige la sesión puede revisar antes de publicar, fijar, archivar o eliminar preguntas y ordenarlas por saldo de votos, apoyo claro o votos divididos.',
      },
      {
        question: '¿En qué se diferencia la nube de palabras?',
        answer:
          'La nube analiza el texto de las respuestas libres y de las preguntas de Q&A. Antes del análisis, filtra los fragmentos con formato de fórmula o de código. «Palabras y expresiones» muestra las formulaciones concretas. En el análisis de respuestas libres, elige los tipos de palabras y agrupa sus formas flexionadas. «Temas» agrupa las aportaciones por su significado. Puedes seguir consultando las aportaciones originales. En Q&A, pondera la nube según el saldo de votos, el apoyo claro, los votos divididos o la frecuencia.',
      },
      {
        question: '¿Cómo analiza los textos la IA?',
        answer:
          'La identificación de categorías gramaticales, la agrupación temática y los nombres de los temas se complementan. La vista de temas explica cómo se forman los grupos y sus nombres, e indica la incertidumbre de la agrupación. Si no hay temas disponibles, las palabras y expresiones siguen siendo útiles. El análisis está diseñado para servidores propios; tú interpretas los resultados y decides.',
      },
      {
        question: '¿Qué hace la brújula de moderación?',
        answer:
          'Durante la sesión, sugiere un siguiente paso a partir de preguntas sin responder, nubes de palabras, resultados y opiniones sobre el ritmo. «Siguiente paso» aparece arriba y las señales, debajo. Abre la fuente y decide cómo continuar. La brújula no inicia acciones por su cuenta.',
      },
      {
        question: '¿Para quién está pensada la plataforma?',
        answer:
          'Para sesiones participativas en escuelas, universidades, formación continua, talleres, eventos y reuniones.',
      },
      {
        question: `¿Es accesible ${APP_INSTANCE_NAME}?`,
        answer: `${APP_INSTANCE_NAME} cumple las WCAG 2.2, nivel AA. Los recorridos principales se pueden usar con teclado y los lectores de pantalla anuncian cambios importantes. En preguntas con temporizador, el tiempo de respuesta es ajustable: estándar, «Tiempo ×10» o «Sin plazo». Hay una versión del informe PDF validada según PDF/UA-1.`,
        link: { label: 'Abrir la declaración de accesibilidad', target: 'accessibility' },
      },
    ],
  },
  ctaSection: {
    title: '¿Listo para la próxima sesión en directo?',
    lead: 'Descubre lo que le importa a tu grupo. Prueba los cuestionarios, Q&A, las nubes de palabras y la brújula en la aplicación, o consulta el código abierto y la documentación de alojamiento.',
  },
  jsonLd: {
    websiteName: `${APP_INSTANCE_NAME} – Información`,
    webAppDescription:
      'Plataforma gratuita y de código abierto para cuestionarios, Q&A y sondeos rápidos en directo con análisis transparente de textos mediante IA. Descubre expresiones y temas comunes, consulta las aportaciones originales y utiliza la brújula de moderación. Crea y dirige desde el móvil, sin cuenta y en tus propios servidores si lo necesitas.',
    featureList: [
      'Cuestionario en directo y votaciones',
      'Seguridad en la respuesta para preguntas puntuables',
      'Informe de resultados en PDF y puesta en común al terminar la sesión',
      'Preguntas de estimación numérica con dos rondas y estadística',
      'Muro de preguntas con moderación, votos a favor y en contra',
      'Brújula de moderación con el siguiente paso a partir de señales en directo',
      'Sala de espera, vista de presentación y acceso por código de sesión o código QR',
      'Creación de todos los tipos de pregunta y control de la sesión desde el móvil',
      'Control de la sesión desde un móvil o una tableta conectados',
      'Respuesta única y múltiple, respuesta corta, texto libre, encuesta, valoración, estimación numérica, emparejamiento, ordenación y clasificación',
      'Markdown y KaTeX',
      'Fase de lectura y Peer Instruction',
      'Nubes de palabras de Q&A y texto libre: palabras, expresiones y temas semánticos con aportaciones originales',
      'Análisis transparente de textos con IA en tu propia infraestructura, con selección de palabras según la pregunta abierta',
      'Ordenación por saldo de votos, apoyo claro y votos divididos',
      'Modo equipo y ajustes previos',
      'Clasificación, rachas y códigos de bonificación',
      'Importación/exportación y sincronización Yjs',
      'Importación de contenido generado con IA externa, validado con Zod',
      'Interfaz en cinco idiomas',
      'Cumple las WCAG 2.2, nivel AA',
      'Ejecución Docker en tu infraestructura y registro de administración',
      'Biblioteca de cuestionarios guardada localmente en el navegador y funcionamiento respetuoso con el RGPD',
    ],
  },
};

export default es;
