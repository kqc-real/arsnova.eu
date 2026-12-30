import { APP_INSTANCE_NAME } from '../config/github.ts';
import type { Messages } from './types';

const fr: Messages = {
  meta: {
    homeTitle: `${APP_INSTANCE_NAME} – Animation en direct avec l’IA`,
    homeDescription:
      'Quiz, Q&R et feedback express avec une IA transparente. Repère les thèmes communs et anime en direct. Gratuit, open source, sans compte.',
    siteNameInfo: `${APP_INSTANCE_NAME} – Informations`,
    ogLocale: 'fr_FR',
  },
  nav: {
    ariaLabel: 'Navigation principale',
    workflow: 'Fonctionnement',
    features: 'Fonctionnalités',
    accessibility: 'Accessibilité',
    trust: 'Confiance',
    comparison: 'Comparatif',
    faq: 'FAQ',
    tryNow: 'Essayer maintenant',
    menuOpen: 'Ouvrir le menu',
    menuClose: 'Fermer le menu',
    menu: 'Menu',
    skipToContent: 'Aller au contenu',
  },
  languageSwitcher: {
    label: 'Langue',
    currentLanguage: 'Français',
    chooseLanguage: 'FR – Français – Choisir la langue',
  },
  themeSwitcher: {
    label: 'Apparence',
    system: 'Réglage du système',
    light: 'Clair',
    dark: 'Sombre',
    chooseAppearance: 'Choisir l’apparence',
  },
  footer: {
    impressum: 'Mentions légales',
    privacy: 'Confidentialité',
    accessibility: 'Accessibilité',
  },
  cta: {
    appOpen: 'Ouvrir l’application',
    quizCreate: 'Créer un quiz',
    backToApp: `Retour à ${APP_INSTANCE_NAME}`,
    tryLive: 'Essayer en direct',
    howItWorks: 'Comment ça marche',
    viewOpenSource: 'Voir le code source',
  },
  hero: {
    eyebrow: 'Animation en direct pour l’enseignement et les organisations',
    title: 'Comprends ce qui compte pour ton groupe.',
    trustLine: 'Gratuit · Open source · Sans compte',
    euHosting: 'Hébergement dans l’UE',
    lead: 'Quiz, Q&R et feedback express pour enseigner et animer, avec une analyse transparente des textes par l’IA. Repère les thèmes communs, les divergences et les points à approfondir. Crée des questions de tous types et anime depuis ton smartphone.',
    a11yLink: 'Conforme aux WCAG 2.2, niveau AA',
    a11ySuffix: '— clavier, lecteur d’écran et temps de réponse ajustable individuellement.',
    cards: [
      {
        title: 'Pensé pour le smartphone',
        text: 'Crée des questions de tous types et anime une session en direct depuis ton smartphone',
      },
      {
        title: 'Les mots et leur sens',
        text: 'Mots, expressions et thèmes communs dans les questions et les réponses libres',
      },
      {
        title: 'Boussole de modération',
        text: 'Questions, quiz et feedback express t’aident à choisir la suite',
      },
      {
        title: 'Open source et auto-hébergeable',
        text: 'Analyse des textes par l’IA sans service externe',
      },
    ],
  },
  estimate: {
    eyebrow: 'Nouveau dans le quiz en direct',
    title: 'Estimer, discuter et comparer les deux tours',
    lead: 'Utilise les estimations numériques pour des dates, des ordres de grandeur, des mesures ou des probabilités. Définis une valeur de référence, une plage de saisie et une tolérance. Les participants saisissent simplement un nombre.',
    summary: [
      'La plage de saisie délimite les valeurs autorisées.',
      'La plage de tolérance définit les estimations considérées comme correctes.',
      'Personne ne voit la distribution avant la publication des résultats.',
      'Après la discussion, compare les résultats du tour 1 à ceux du tour 2.',
    ],
    docsLink: 'Ouvrir la documentation de la question d’estimation numérique',
    demoAria:
      'Exemple de résultats pour une question d’estimation numérique sur la Révolution française',
    hostView: 'Vue de l’animateur après publication',
    demoQuestion: 'En quelle année la Révolution française a-t-elle commencé ?',
    reference: 'Référence 1789',
    toleranceBand: 'Bande de tolérance',
    toleranceValue: '1700 à 1900',
    plausibilityBand: 'Valeurs autorisées',
    plausibilityValue: '1500 à 2000',
    histogramNote:
      'L’histogramme, la ligne de référence et la bande de tolérance n’apparaissent qu’après publication des résultats. Avant cela, seul un indicateur neutre de progression reste visible.',
    median: 'Médiane',
    inBand: 'dans la plage acceptée',
    round2: 'Tour 2',
    round2Value: '14 réponses plus proches de la référence',
  },
  confidence: {
    eyebrow: 'Analyse pédagogique',
    title: 'Quel est le degré de confiance des participants dans leurs réponses ?',
    lead: 'Après avoir répondu, les participants peuvent indiquer leur degré de confiance dans leur réponse sur une échelle de 1 à 5. Tu peux ainsi repérer les réponses incorrectes données avec une confiance élevée. Ces indices t’aident à préparer le débriefing et figurent dans le rapport PDF de fin de session.',
    summary: [
      'Active cette option sur les questions notées sans changer de type de question.',
      'Une échelle de 1 à 5 après la réponse, sans effet sur les points.',
      'Après publication des résultats, la vue d’animation croise l’exactitude des réponses et le degré de confiance.',
      'Les réponses incorrectes données avec un degré de confiance élevé peuvent signaler des conceptions erronées.',
      'Après la session, retrouve ces informations dans le rapport PDF pour préparer le débriefing.',
    ],
    docsConfidence: 'Documentation sur la confiance dans la réponse',
    docsExport: 'Documentation du rapport PDF',
    demoAria: 'Exemple de résultats croisant réponses et confiance après publication',
    hostView: 'Vue de l’animateur après publication',
    demoQuestion: 'Quelle structure est la plus stable ?',
    badge: 'Confiance dans la réponse',
    matrix: [
      { label: 'Réponse correcte · confiance faible', count: 3, tone: 'emerald' },
      { label: 'Réponse correcte · confiance moyenne', count: 8, tone: 'emerald' },
      { label: 'Réponse correcte · confiance élevée', count: 11, tone: 'emerald' },
      { label: 'Réponse incorrecte · confiance faible', count: 2, tone: 'slate' },
      { label: 'Réponse incorrecte · confiance moyenne', count: 4, tone: 'amber' },
      { label: 'Réponse incorrecte · confiance élevée', count: 2, tone: 'rose' },
    ],
    falseHighTitle: '2 réponses incorrectes avec une confiance élevée',
    falseHighText:
      'L’option B a été choisie deux fois avec une confiance élevée. Cela peut indiquer une conception erronée à reprendre lors du débriefing.',
    consolidated: 'Connaissances consolidées',
    misconceptionRisk: 'Possible conception erronée',
    fragile: 'Fragile',
    afterSessionAria: 'Export après la fin de session',
    afterSession: 'Après la session',
    debriefing: 'Bilan',
    resultsPdf: 'Rapport de résultats (PDF)',
    exportNote:
      'Retrouve le rapport prêt à imprimer dans la vue d’animation et sur la carte du quiz. Il présente le niveau de maîtrise, la carte thermique et les énoncés des questions. Le CSV pour Excel reste disponible sous « Plus ».',
  },
  qaWall: {
    eyebrow: 'Un espace Q&R en direct',
    title: 'Recueillir les questions, définir les priorités et découvrir les thèmes communs',
    lead: 'Intègre les préoccupations de ton groupe à la discussion. Deux vues d’analyse font ressortir les expressions récurrentes et les thèmes communs, même si les questions sont formulées très différemment.',
    signals: [
      {
        label: 'Pré-modération',
        text: 'Publier les questions uniquement lorsqu’elles sont pertinentes dans le contexte pédagogique.',
      },
      {
        label: 'Vote collectif',
        text: 'Les votes pour et contre indiquent les priorités, les désaccords et les besoins de clarification.',
      },
      {
        label: 'Mots et groupes de mots',
        text: 'Les termes restent dans leur contexte. Des formes comme « résultat » et « résultats » peuvent être regroupées.',
      },
      {
        label: 'Thèmes',
        text: 'Les contributions sont regroupées selon leur sens. L’IA hébergée localement peut donner un nom court à chaque groupe.',
      },
      {
        label: 'Sources et pondération',
        text: 'Consulte les questions originales. Pondère le nuage selon la fréquence, le solde des votes, la forte adhésion ou les votes partagés.',
      },
      {
        label: 'Boussole de modération',
        text: 'Repère les préoccupations que tu pourrais aborder ensuite avec ton groupe.',
      },
    ],
    docsLink: 'Comprendre le tri des questions et le calcul du score de votes partagés sur GitHub',
    demoAria: 'Exemple de mur de questions avec modération, votes et nuage de mots',
    hostView: 'Vue Q&R de l’animateur',
    demoTitle: 'Questions sur l’événement',
    moderationActive: 'Pré-modération active',
    sortMostSupported: 'Solde des votes',
    sortBest: 'Forte adhésion',
    sortControversial: 'Votes partagés',
    questions: [
      {
        score: '+11',
        title: 'En quoi l’espace Q&R diffère-t-il du texte libre dans un quiz ?',
        meta: '100 % pour · 11 votes',
      },
      {
        score: '+12',
        title: 'Comment savoir si une estimation est plausible ?',
        meta: '83,3 % pour · 18 votes',
      },
      {
        score: '+4',
        title: 'Faut-il vraiment masquer les résultats avant la discussion ?',
        meta: '64,3 % pour · 14 votes',
      },
    ],
    wordCloud: 'Nuage de mots Q&R',
    wordCloudHint: 'La taille des termes reflète la pondération des questions.',
    frozenLive: 'Affichage figé',
    terms: [
      { label: 'Bande de tolérance', className: 'text-3xl text-landing-primary' },
      { label: 'Discussion', className: 'text-2xl text-landing-status-emerald' },
      { label: 'Q&R', className: 'text-4xl text-landing-fg' },
      { label: 'Plausibilité', className: 'text-xl text-landing-status-amber' },
      { label: 'Votes partagés', className: 'text-2xl text-landing-status-rose' },
      { label: 'Peer Instruction', className: 'text-lg text-landing-fg-muted' },
      { label: 'Modération', className: 'text-3xl text-landing-tertiary' },
      { label: 'Besoin de clarification', className: 'text-xl text-landing-status-violet' },
    ],
    nextStep:
      'Prochaine étape dans la boussole : discuter avec le groupe de la question qui partage les avis. Accède à la question d’un simple geste.',
  },
  compass: {
    eyebrow: 'Pendant la session',
    title: 'La boussole de modération t’aide à choisir la prochaine étape',
    lead: 'Pendant la session, la boussole t’aide à choisir la prochaine étape à partir des questions en attente, des nuages de mots, des résultats du quiz et des retours sur le rythme. Consulte les signaux et leurs sources, puis décide de la suite.',
    summary: [
      'Ouvre « Boussole » depuis une vue en direct.',
      'En haut, « Prochaine étape » propose une action concrète.',
      'En dessous, retrouve les signaux sur le rythme, les questions aux votes partagés et les points à clarifier.',
      'Accède directement à la question, au nuage de mots ou aux résultats.',
      'C’est toi qui décides. La boussole ne pilote jamais la session toute seule.',
    ],
    docsLink: 'Comprendre le fonctionnement de la boussole',
    tryLink: 'L’essayer dans l’application',
    demoAria: 'Exemple de boussole de modération avec prochaine étape et signaux en direct',
    hostView: 'Vue de l’animateur',
    demoTitle: 'Boussole de modération',
    nextLabel: 'Prochaine étape',
    nextTitle: 'Discuter avec le groupe de la question qui partage les avis',
    nextText:
      'La question sur le masquage des résultats divise le groupe. Prends le temps de la clarifier avant de poursuivre.',
    cards: [
      {
        label: 'Questions aux votes partagés',
        text: 'Le groupe est partagé : la question reçoit de nombreux votes pour et contre.',
        tone: 'rose',
      },
      {
        label: 'Retour sur le rythme de l’exposé',
        text: 'Plusieurs personnes signalent un rythme trop rapide. Une courte pause peut aider.',
        tone: 'amber',
      },
      {
        label: 'À clarifier',
        text: 'Une question qui a reçu de nombreux votes favorables attend encore ta réponse.',
        tone: 'violet',
      },
    ],
    sourcesLabel: 'Aller directement à',
    sources: ['Q&R', 'Nuage de mots', 'Quiz', 'Feedback express'],
    note: 'La boussole utilise uniquement les informations déjà accessibles dans la vue d’animation. Elle n’évalue pas les personnes.',
  },
  workflow: {
    eyebrow: 'Pour l’enseignement, la formation et les ateliers',
    title: 'De l’idée à la session en direct en quelques minutes',
    lead: 'Prépare tes contenus, invite le public et anime la session. Le parcours guide les enseignants, les formateurs et les équipes d’animation de la préparation à l’analyse des résultats.',
    stepLabel: 'Étape',
    steps: [
      {
        number: '01',
        title: 'Préparer un quiz',
        description:
          'Crée tes questions ou importe des contenus existants, entièrement sur smartphone et dans tous les formats. Utilise Markdown et KaTeX, des réponses courtes, des estimations numériques, des associations, des mises en ordre ou des classements par catégorie.',
      },
      {
        number: '02',
        title: 'Partager la collection',
        description:
          'La collection de quiz reste sur ton appareil, ce qui contribue à la protection des données. Si tu dois utiliser un ordinateur d’emprunt dans la salle, tu la récupères avec un lien de synchronisation plutôt qu’avec une clé USB. Tu peux donner le même lien à des collègues pour utiliser et modifier la collection ensemble. Crée le lien dans ta collection de quiz. Si tu reçois un lien, colle-le sur la page d’accueil.',
      },
      {
        number: '03',
        title: 'Démarrer une session',
        description:
          'Démarre sans compte : ouvre une session, choisis un style et partage le code ou le code QR. Tu peux aussi connecter un téléphone ou une tablette et ouvrir la vue présentateur sur le projecteur.',
      },
      {
        number: '04',
        title: 'Animer en direct',
        description:
          'Pilote la session depuis ton smartphone en te déplaçant dans la salle. Les participants répondent, posent des questions et définissent ensemble les priorités. La boussole de modération propose une prochaine étape. La vue d’animation et la vue présentateur donnent accès au quiz, à l’espace Q&R, au feedback express, au nuage de mots, à la phase de lecture, au compte à rebours, au second tour et aux résultats.',
      },
      {
        number: '05',
        title: 'Analyser et exporter',
        description:
          'Après la session, consulte le rapport PDF avec le niveau de maîtrise, la confiance dans les réponses et les textes complets des questions. Le débriefing et le rapport de la dernière session restent accessibles depuis la collection de quiz. L’export CSV pour Excel se trouve sous « Plus ».',
      },
    ],
  },
  pairing: {
    eyebrow: 'Animation mobile',
    title: 'Piloter la présentation depuis un téléphone ou une tablette',
    lead: 'Connecte un téléphone ou une tablette pour piloter la session en te déplaçant dans la salle. Scanne le code QR et confirme la connexion sur l’ordinateur. L’appareil connecté donne accès aux seules commandes de la session en cours, sans compte supplémentaire.',
    whyTitle: 'Les possibilités de l’appareil connecté',
    summary: [
      'Déplace-toi librement dans la salle tout en pilotant la présentation.',
      'Retrouve les commandes de la session : questions, résultats, Q&R, feedback express et fin de session. Le pilotage va au-delà du défilement des diapositives.',
      'Sans compte sur le téléphone : confie les commandes à une personne qui t’assiste sans partager de mot de passe.',
      'Aucun identifiant à partager : le code QR s’affiche sur l’ordinateur, où tu confirmes la connexion. Le téléphone reçoit uniquement les droits de pilotage de cette session.',
      'La collection de quiz reste sur l’ordinateur. L’appareil connecté ne permet pas de modifier ou de supprimer les quiz.',
    ],
    laptopLabel: 'Ordinateur et projecteur',
    laptopText:
      'La présentation s’affiche sur l’ordinateur et le projecteur. Confirme la connexion sur l’ordinateur, où reste ta collection de quiz.',
    phoneLabel: 'Téléphone ou tablette',
    phoneText:
      'Pilote la session en cours depuis la salle, sans connexion supplémentaire à un compte.',
    demoAria: 'L’ordinateur affiche la présentation ; le téléphone pilote la session',
  },
  features: {
    eyebrow: `Ce qui distingue ${APP_INSTANCE_NAME}`,
    title: 'De la participation à la compréhension',
    lead: 'Tire des enseignements vérifiables des questions, réponses et retours. Repère les préoccupations communes et décide comment poursuivre la session.',
    peerInstructionDescription:
      'Les participants votent d’abord individuellement, discutent de leurs raisonnements, puis votent à nouveau. La comparaison des deux tours montre comment les réponses ont évolué.',
    items: [
      {
        title: 'Créer et animer depuis un smartphone',
        description:
          'Crée des questions de tous types sur smartphone et pilote le quiz, les Q&R, le feedback express et les résultats depuis la même interface. Tu peux animer sans ordinateur ou connecter un appareil à la présentation projetée.',
        icon: 'phone',
      },
      {
        title: 'Présenter depuis n’importe où dans la salle',
        description:
          'Connecte un téléphone ou une tablette pour piloter les questions, les résultats, les Q&R, le feedback express et la fin de session. Le code QR s’affiche sur l’ordinateur, où tu confirmes la connexion. La collection de quiz reste sur l’ordinateur. Tu peux confier l’appareil connecté à une autre personne sans partager de mot de passe.',
        icon: 'presenter',
      },
      {
        title: 'Démarrer en quelques instants',
        description:
          'Les animateurs démarrent sans compte. Les participants rejoignent la session directement avec un code à six caractères ou un code QR.',
        icon: 'single',
      },
      {
        title: 'Autoévaluation dans le quiz en direct',
        description:
          'Après avoir répondu, les participants indiquent leur degré de confiance. Repère les réponses incorrectes données avec une confiance élevée, prépare le débriefing et retrouve le niveau de maîtrise dans le rapport PDF.',
        icon: 'confidence',
      },
      {
        title: 'Rapport de résultats pour le suivi',
        description:
          'Après la session, tu exportes un rapport PDF prêt à imprimer avec graphiques, textes des questions et autoévaluation. Pour exporter les données au format CSV pour Excel, ouvre « Plus ».',
        icon: 'export',
      },
      {
        title: 'Estimer des valeurs numériques',
        description:
          'Fais estimer des dates, des ordres de grandeur ou des mesures. Définis la valeur de référence et la bande de tolérance, consulte les statistiques et lance un second tour si tu le souhaites.',
        icon: 'estimate',
      },
      {
        title: 'Plus qu’un quiz standard',
        description:
          'QCM/QCU, réponses courtes, évaluations, association, mise en ordre, classement, phase de lecture, Peer Instruction et mode présentateur soutiennent l’apprentissage et l’animation en direct.',
        icon: 'toggle',
      },
      {
        title: 'Un espace dédié aux questions du public',
        description:
          'L’espace Q&R propose la pré-modération, l’épinglage, l’archivage, les votes positifs et négatifs et le tri par solde des votes, forte adhésion ou votes partagés.',
        icon: 'qa',
      },
      {
        title: 'Des nuages de mots qui ont du sens',
        description: `Passe de « Mots et groupes de mots » à « Thèmes ». Pour les réponses libres, ${APP_INSTANCE_NAME} te propose des catégories de mots adaptées à la question : notions, activités ou qualités. En Q&R, tu peux donner plus de poids aux questions aux votes partagés.`,
        icon: 'cloud',
      },
      {
        title: 'Une IA dont tu comprends les résultats',
        description:
          'Consulte les contributions originales, repère les regroupements incertains et découvre comment l’analyse a été produite. Les noms de thèmes servent à s’orienter, pas à évaluer les personnes.',
        icon: 'ai',
      },
      {
        title: 'Boussole de modération en session',
        description:
          'Consulte les signaux sur le rythme, une question aux votes partagés ou un résultat du quiz à reprendre. Ouvre « Boussole » pour voir l’action proposée et décider de la suite.',
        icon: 'compass',
      },
      {
        title: 'Pour des contextes variés',
        description:
          'Préréglages, mode équipe, mode anonyme, pseudonymes et choix de style s’adaptent à différents contextes : classes, séminaires, ateliers, événements et réunions.',
        icon: 'bolt',
      },
      {
        title: 'Conforme aux WCAG 2.2, niveau AA',
        description:
          'Navigation au clavier, annonces des lecteurs d’écran, temps de réponse ajustable individuellement et rapports PDF/UA-1 — pour que davantage d’apprenant·es participent en autonomie aux sessions en direct.',
        icon: 'a11y',
      },
      {
        title: 'Confidentialité et contrôle',
        description:
          'Ta bibliothèque de quiz est enregistrée dans ton navigateur. La suppression optionnelle des données et l’exploitation sur ta propre infrastructure te donnent plus de contrôle sur les contenus et les données en direct.',
        icon: 'tools',
      },
      {
        title: 'Open source, du déploiement à l’exploitation',
        description:
          'La plateforme s’appuie sur Docker, Postgres et Redis. Le journal d’administration permet de retracer les opérations effectuées.',
        icon: 'server',
      },
    ],
  },
  leaderboard: {
    eyebrow: 'Style Ludique',
    title: 'Un classement qui donne du rythme à la session',
    lead: 'Pseudonymes d’animaux, points et bonnes réponses : le classement affiche les résultats sans noms réels. Le style Ludique apporte une présentation sombre et lisible aux résultats en direct.',
    points: [
      'Des pseudonymes à la place des noms réels',
      'Points et bonnes réponses d’un seul coup d’œil',
      'Le même aspect en mode clair et sombre',
    ],
    demoAria: 'Exemple de classement en direct avec le style Ludique',
    boardTitle: 'Classement',
    winnerLabel: 'En tête',
    winnerMeta: 'Avec {score} points',
    rankCol: 'Rang',
    nicknameCol: 'Pseudonyme',
    pointsCol: 'Points',
    correctCol: 'Bonnes réponses',
    names: [
      'Tête de chat',
      'Perroquet',
      'Ours',
      'Souris',
      'Cygne',
      'Dragon',
      'Papillon',
      'Ours 2',
      'Dragon 8',
      'Girafe',
    ],
  },
  structuredQuestionTypes: {
    eyebrow: 'Formats de questions structurées',
    title: 'Associer, ordonner et classer, puis analyser les résultats',
    lead: 'Crée ces trois types de questions sur ton smartphone pour explorer les liens entre les notions, leur enchaînement et ce qui les distingue. Les solutions restent masquées pendant le vote. Elles apparaissent avec les erreurs les plus fréquentes à la publication des résultats.',
    interactionLabel: 'Interaction',
    exampleLabel: 'Exemple pédagogique',
    resultLabel: 'Résultats',
    scoringNote:
      'Les trois formats sont notés. Une réponse rapporte actuellement tous les points ou aucun.',
    revealNote:
      'Pendant un tour actif, les bonnes associations, l’ordre attendu et les catégories cibles restent cachés. Le corrigé et la répartition détaillée des réponses apparaissent à la publication des résultats.',
    items: [
      {
        id: 'matching',
        title: 'Associer',
        description:
          'Associer un à un des termes, des définitions ou des exemples. Les résultats font apparaître les confusions les plus fréquentes.',
        interaction:
          'Associe chaque terme de gauche à un seul terme de droite. Utilise chaque terme une seule fois et complète toutes les paires.',
        example: 'Associer des dates historiques aux événements correspondants.',
        result: 'Paires correctes, taux de réussite et cibles souvent confondues.',
        symbol: 'A↔B',
      },
      {
        id: 'ordering',
        title: 'Ordonner',
        description:
          'Remettre dans le bon ordre des étapes, des événements ou des phases d’un processus. Les résultats montrent les positions qui ont suscité des hésitations.',
        interaction:
          'Remets tous les éléments dans l’ordre avec les commandes de déplacement visibles ou le clavier. Le glisser-déposer n’est pas obligatoire.',
        example: 'Ordonner les étapes d’un processus biologique.',
        result: 'Ordre correct, répartition par position et inversions fréquentes.',
        symbol: '1→3',
      },
      {
        id: 'categorisation',
        title: 'Classer',
        description:
          'Classer des termes ou des exemples dans les catégories appropriées. Les résultats font apparaître les distinctions bien comprises et les erreurs de classement fréquentes.',
        interaction: 'Classe chaque élément dans une seule catégorie.',
        example: 'Classer des œuvres littéraires par période.',
        result: 'Catégories correctes, répartition des réponses et erreurs fréquentes.',
        symbol: '▦',
      },
    ],
  },
  accessibility: {
    eyebrow: 'Accessibilité',
    title: 'WCAG 2.2 AA — pour que davantage d’apprenant·es participent en autonomie',
    lead: `${APP_INSTANCE_NAME} est conforme aux Règles pour l’accessibilité des contenus web (WCAG) 2.2, niveau AA. Navigation au clavier, lecteurs d’écran, temps de réponse personnel et rapports PDF structurés facilitent la participation dans l’enseignement et la formation.`,
    benefits: [
      {
        title: 'Utilisation au clavier',
        description:
          'Les personnes qui animent une session ou y participent peuvent utiliser les fonctions essentielles sans souris. Des indicateurs de focus visibles et un lien d’évitement vers le contenu facilitent la navigation.',
      },
      {
        title: 'Prise en charge des lecteurs d’écran en direct',
        description:
          'Les lecteurs d’écran annoncent les changements importants lors de l’entrée dans une session, de l’envoi d’une réponse et du passage à une nouvelle phase.',
      },
      {
        title: 'Temps de réponse ajustable individuellement',
        description:
          'Pour les questions chronométrées, tu choisis le temps standard, le temps décuplé ou une participation sans limite. Ces options permettent d’adapter le temps de réponse aux besoins de chacun.',
      },
      {
        title: 'Rapport de résultats accessible',
        description:
          'Le rapport prêt à imprimer est validé PDF/UA-1 et contient un titre, une langue et des balises de structure — pour le suivi et un partage accessible.',
      },
    ],
    statementLink: 'Ouvrir la déclaration d’accessibilité',
  },
  trust: {
    eyebrow: 'Confiance',
    title: 'Une longue expérience de l’interaction en direct',
    lead: `${APP_INSTANCE_NAME} s’inscrit dans l’écosystème ARSnova et s’appuie sur de nombreuses années de recherche, de pratique pédagogique et de développement dans les technologies éducatives.`,
    proofItems: [
      {
        value: 'Depuis 2012',
        label: 'ARSnova au service de l’enseignement et des technologies éducatives',
      },
      {
        value: 'WCAG 2.2 AA',
        label: 'Accessibilité vérifiée pour l’enseignement et les institutions',
      },
      {
        value: '5 langues d’interface',
        label: 'Allemand, anglais, français, espagnol, italien',
      },
      { value: 'Open source', label: 'Code transparent plutôt que des systèmes opaques' },
    ],
    items: [
      {
        quote:
          'Le respect de la vie privée passe par l’absence de stockage durable des données personnelles sur le serveur.',
        source: 'DeLFI 2017',
        tag: 'Recherche',
      },
      {
        quote:
          'Pour évaluer les choix de conception, l’étude compare directement l’expérience utilisateur à celle de Kahoot!',
        source: 'fnm-austria',
        tag: 'Étude',
      },
      {
        quote:
          'La protection des données dès la conception et l’ouverture technique distinguent cette plateforme dans le paysage européen des technologies éducatives.',
        source: 'Analyse de publications',
        tag: 'Architecture',
      },
      {
        quote: 'Éprouvé en conditions réelles d’enseignement, pas seulement décrit comme concept.',
        source: 'Usage en contextes d’enseignement et de formation',
        tag: 'Pratique',
      },
    ],
    referencesPrefix:
      'Les références complètes et la collection de publications sous-jacente se trouvent dans',
    referencesLink: 'ARSnova-Recherche.pdf',
    referencesSuffix: 'sur GitHub.',
  },
  comparison: {
    eyebrow: 'Positionnement',
    title: 'Au-delà du vote',
    lead: `Mentimeter et Slido proposent aussi des nuages de mots et des regroupements par l’IA. ${APP_INSTANCE_NAME} réunit l’analyse linguistique, les thèmes communs, les indices pédagogiques et les suggestions d’animation sur une plateforme ouverte.`,
    points: [
      {
        title: 'Les mots dans leur contexte',
        description:
          'Le nuage extrait des mots et des expressions du texte des questions et des réponses. Pour les réponses libres, tu choisis les catégories de mots adaptées à ta question. Tu peux distinguer « pas utile » d’« utile ».',
      },
      {
        title: 'Des thèmes étayés par les contributions',
        description:
          'Repère les préoccupations communes au-delà des différences de formulation. Consulte les contributions originales d’un thème et les incertitudes du regroupement.',
      },
      {
        title: 'Des résultats à l’action',
        description:
          'La boussole associe Q&R, nuages de mots, quiz et feedback express pour t’aider à éclaircir les points en suspens, à discuter des désaccords et à ajuster le rythme.',
      },
      {
        title: 'Anime en toute liberté',
        description:
          'Crée des questions de tous types et anime ta session depuis ton smartphone. Au besoin, associe un second appareil pour présenter, sans compte supplémentaire.',
      },
      {
        title: 'Démarre facilement',
        description:
          'Lance une session gratuitement et sans compte. Les participants la rejoignent par code ou code QR. Des commandes accessibles facilitent la participation.',
      },
      {
        title: 'Maîtrise de l’IA et des données',
        description:
          'Open source et auto-hébergeable, avec une bibliothèque de quiz enregistrée dans ton navigateur. L’analyse des textes par l’IA est conçue pour des serveurs auto-hébergés, sans service d’IA externe.',
      },
    ],
    comparePrefix: 'Retrouve le comparatif complet dans la documentation.',
    compareLink: 'Ouvrir la comparaison sur GitHub',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Questions fréquentes avant la première utilisation',
    answerLabel: 'Réponse',
    items: [
      {
        question: 'Les animateurs ou les participants ont-ils besoin d’un compte ?',
        answer:
          'Non. Une session peut démarrer sans compte. Les participants rejoignent la session à l’aide d’un code ou d’un code QR.',
      },
      {
        question: 'Puis-je créer un quiz et animer une session entièrement depuis un smartphone ?',
        answer:
          'Oui. Crée des questions de tous types sur smartphone : réponse unique, réponses multiples, réponse courte, estimation numérique, association, mise en ordre et classement par catégorie. Utilise la même vue d’animation pour piloter le quiz, les Q&R, le feedback express et les résultats. Tu peux aussi connecter un second appareil : la présentation reste sur l’ordinateur et le téléphone pilote la session, sans compte supplémentaire.',
      },
      {
        question: 'Puis-je piloter la session depuis mon téléphone ?',
        answer:
          'Oui. Au lancement de la présentation, scanne le code QR affiché sur l’ordinateur, puis confirme la connexion sur celui-ci. Depuis ton téléphone, tu peux gérer les questions, afficher les résultats, animer les Q&R et le feedback express ou mettre fin à la session, le tout sans compte. Cette connexion ne donne pas accès à ta collection de quiz. Tu peux donc passer la main sans partager de mot de passe.',
      },
      {
        question: 'Où sont les données ?',
        answer: `Ta bibliothèque de quiz est enregistrée dans ton navigateur. Quand tu lances une session en direct avec un quiz, ${APP_INSTANCE_NAME} envoie une copie du quiz choisi au serveur. L’analyse des textes par l’IA est conçue pour des serveurs auto-hébergés, sans service d’IA externe.`,
      },
      {
        question:
          'Puis-je utiliser la collection de quiz sur un autre appareil ou avec des collègues ?',
        answer:
          'Oui. La collection reste volontairement sur ton appareil — un choix important pour le respect du RGPD. Si tu dois utiliser un ordinateur d’emprunt dans la salle, tu la récupères avec un lien de synchronisation plutôt qu’avec une clé USB. Tu peux donner le même lien à des collègues pour utiliser et modifier la collection ensemble. Crée le lien dans ta collection de quiz. Si tu reçois un lien, colle-le sur la page d’accueil.',
      },
      {
        question: `Puis-je héberger ${APP_INSTANCE_NAME} moi-même ?`,
        answer:
          'Oui. La plateforme est open source et conçue pour fonctionner avec Docker, PostgreSQL et Redis.',
      },
      {
        question: 'Puis-je exiger un code d’accès pour les lancements en direct sur mon instance ?',
        answer:
          'Oui. Si tu héberges la plateforme, tu peux exiger un code d’accès pour envoyer des quiz sur le serveur et lancer de nouvelles sessions en direct. Le feedback express démarre ensuite avec l’accès de la session. Les animateurs reçoivent le code de ta part et le saisissent lors de la première action protégée dans un onglet. L’accès dure huit heures par défaut. Les participants rejoignent la session avec un code de session ou un lien QR. Tu peux créer et modifier des quiz sur ton appareil sans code d’accès.',
        link: { label: 'Configurer le code d’accès (en allemand)', target: 'instanceCreateAccess' },
      },
      {
        question: 'Pourquoi demander aux participants d’indiquer leur degré de confiance ?',
        answer:
          'Pour les questions notées, tu peux demander aux participants d’indiquer leur degré de confiance dans leur réponse sur une échelle de 1 à 5. Cela ne change pas les points. Le croisement entre l’exactitude des réponses et la confiance aide à repérer de possibles conceptions erronées, notamment lorsqu’une réponse incorrecte est donnée avec une confiance élevée. Ces informations alimentent le débriefing et le rapport PDF après la session.',
      },
      {
        question: 'Puis-je exporter les résultats de session ?',
        answer:
          'Oui. Après la session, exporte le rapport PDF avec la confiance dans les réponses, les points à reprendre lors du débriefing et les textes complets des questions. Le débriefing et le rapport de la dernière session sont accessibles depuis la collection de quiz. L’export CSV pour Excel se trouve sous « Plus ».',
      },
      {
        question: 'Qu’a de particulier la question d’estimation numérique ?',
        answer:
          'Elle distingue les valeurs autorisées à la saisie de la plage considérée comme correcte. Les résultats restent masqués pendant le vote. Après une discussion, un second tour permet de comparer les estimations à l’aide de statistiques.',
      },
      {
        question: 'Que peut faire le mur de questions ?',
        answer:
          'Les participants posent des questions et votent pour ou contre celles des autres. La modération peut publier, épingler, archiver ou supprimer les questions et les trier selon le solde des votes, la forte adhésion ou les votes partagés.',
      },
      {
        question: 'En quoi le nuage de mots est-il différent ?',
        answer:
          'Le nuage analyse le texte des réponses libres et des questions du mur de Q&R. Avant l’analyse, il écarte les passages mis en forme comme des formules ou du code. « Mots et groupes de mots » fait ressortir les formulations concrètes. Pour les réponses libres, choisis les catégories de mots et regroupe leurs formes fléchies. « Thèmes » rassemble les contributions selon leur sens. Tu peux toujours consulter les contributions d’origine. En Q&R, pondère le nuage selon le solde des votes, la forte adhésion, les votes partagés ou la fréquence.',
      },
      {
        question: 'Comment l’IA analyse-t-elle les textes ?',
        answer:
          'La reconnaissance des catégories de mots, le regroupement thématique et la formulation des noms se complètent. La vue des thèmes explique comment les groupes et noms sont produits et indique les incertitudes du regroupement. Si les thèmes sont indisponibles, la vue « Mots et groupes de mots » reste disponible. L’analyse est conçue pour des serveurs auto-hébergés ; l’interprétation et les décisions te reviennent.',
      },
      {
        question: 'Que fait la boussole de modération ?',
        answer:
          'Pendant la session, elle propose une prochaine étape à partir des questions en attente, du nuage de mots, des résultats du quiz et du retour sur le rythme. L’action apparaît sous « Prochaine étape », suivie des signaux qui la motivent. Accède à la source pour décider de la suite. La boussole ne lance aucune action automatiquement.',
      },
      {
        question: 'À qui s’adresse la plateforme ?',
        answer:
          'La plateforme s’adresse à toute personne qui souhaite faire participer un public dans un cours, un séminaire, une formation, un atelier, un événement ou une réunion.',
      },
      {
        question: `${APP_INSTANCE_NAME} est-il accessible ?`,
        answer: `${APP_INSTANCE_NAME} est conforme aux WCAG 2.2, niveau AA. Les fonctions essentielles sont utilisables au clavier, les lecteurs d’écran annoncent les changements d’état, le temps de réponse des questions chronométrées est ajustable individuellement (temps standard, temps décuplé ou sans limite), et le rapport de résultats structuré de façon accessible est validé PDF/UA-1.`,
        link: { label: 'Ouvrir la déclaration d’accessibilité', target: 'accessibility' },
      },
    ],
  },
  ctaSection: {
    title: 'Prêt·e pour la prochaine session en direct ?',
    lead: 'Découvre ce qui compte pour ton groupe. Essaie le quiz, les Q&R, les nuages de mots et la boussole de modération dans l’application, ou consulte le code source et la documentation d’hébergement.',
  },
  jsonLd: {
    websiteName: `${APP_INSTANCE_NAME} – Informations`,
    webAppDescription:
      'Plateforme gratuite et open source pour quiz, Q&R et feedback express en direct, avec analyse transparente des textes par l’IA. Découvre les expressions et thèmes communs, consulte les contributions originales et utilise la boussole de modération. Création et animation sur smartphone, sans compte et auto-hébergeable.',
    featureList: [
      'Quiz en direct et votes',
      'Autoévaluation sur les questions notées',
      'Rapport de résultats (PDF) et bilan après la session',
      'Questions d’estimation numérique avec deux tours et statistiques',
      'Mur de questions avec modération, votes pour et contre',
      'Boussole de modération avec prochaine étape à partir des signaux en direct',
      'Salle d’attente, vue présentateur, accès par code de session ou code QR',
      'Création de quiz et animation depuis un smartphone, avec tous les types de questions',
      'Pilotage de la session en direct depuis un téléphone ou une tablette',
      'Types de questions QCM/QCU/réponses courtes/texte libre/sondage/évaluation/estimation numérique/association/mise en ordre/classement',
      'Markdown et KaTeX',
      'Phase de lecture et Peer Instruction',
      'Nuages de mots Q&R et réponses libres : mots, expressions et thèmes sémantiques avec contributions originales',
      'Analyse transparente des textes par l’IA sur ta propre infrastructure, avec une sélection des mots adaptée aux questions ouvertes',
      'Tri par solde des votes, forte adhésion et votes partagés',
      'Mode équipe et préréglages',
      'Classement, séries de bonnes réponses et codes bonus',
      'Import/export et synchronisation Yjs',
      'Import de quiz créés avec une IA externe et vérification du format',
      'Interface en cinq langues',
      'Conforme aux WCAG 2.2, niveau AA',
      'Exploitation Docker sur ton infrastructure et journal d’administration',
      'Bibliothèque de quiz conservée localement dans le navigateur et fonctionnement dans le respect du RGPD',
    ],
  },
};

export default fr;
