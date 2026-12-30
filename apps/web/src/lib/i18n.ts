import type { AudienceMode, AnalysisStage, StepLayer } from "@basewalk/core/schemas";

export type UiLanguage = "en" | "ar";

export const AUDIENCE_MODES: ReadonlyArray<{
  value: AudienceMode;
  en: string;
  ar: string;
}> = [
  { value: "beginner", en: "Beginner", ar: "مبتدئ" },
  { value: "developer", en: "Developer", ar: "مطور" },
  { value: "founder", en: "Founder", ar: "مؤسس" },
];

export interface SpecFeatureItem {
  id: string;
  title: string;
  description: string;
  spec: string;
}

export interface UiCopy {
  langToggle: {
    ariaLabel: string;
    en: string;
    ar: string;
  };
  theme: {
    toLight: string;
    toDark: string;
  };
  audience: {
    ariaLabel: string;
    guideLabels: Record<AudienceMode, string>;
  };
  home: {
    heroLine1: string;
    heroLine2: string;
    heroSubtitleBeforeCode: string;
    heroSubtitleAfterCode: string;
    repoInputAriaLabel: string;
    repoPlaceholder: string;
    walkRepoCta: string;
    useOwnKey: string;
    hideApiKey: string;
    invalidRepoError: string;
    tryLive: string;
    recentWalks: string;
    clearRecent: string;
    specimenPreviewAria: string;
    specimenLiveLabel: string;
    specimenCopy: Record<AudienceMode, string>;
    specimenSteps: Array<{
      id: number;
      label: string;
      lines: number[];
      rangeLabel: string;
    }>;
    specimenFooterNote: string;
    openFullWalkthrough: string;
    ledgerHeading: string;
    ledgerSubheading: string;
    ledgerItems: SpecFeatureItem[];
    footerPrivacy: string;
    footerBrand: string;
  };
  header: {
    openNavAria: string;
    share: string;
    copied: string;
    reanalyze: string;
    clearApiKeyTitle: string;
  };
  streaming: {
    initialMessage: string;
    checkingMessage: string;
    stages: Record<AnalysisStage, string>;
    overviewStreaming: string;
    architectureSummary: string;
    streamEndedUnexpectedly: string;
    failedToStart: string;
    networkError: string;
    byokPlaceholder: string;
    retry: string;
  };
  sidebar: {
    navAria: string;
    closeNavAria: string;
    overviewGroup: string;
    introduction: string;
    mentalModel: string;
    userJourney: string;
    glossary: string;
    guidedWalkGroup: string;
    exploreGroup: string;
    gitHistory: string;
    askCodebase: string;
    localSetupGroup: string;
    quickStart: string;
    envVariables: string;
    starsUnit: string;
    cachedBadge: string;
    exportOnboarding: string;
    trailProgressLabel: (visited: number, total: number) => string;
    shortcutsButton: string;
  };
  walkthrough: {
    problemSolved: string;
    whoUsesIt: string;
    whoUsesItFallback: string;
    mentalModel: string;
    userJourney: string;
    userJourneyHint: string;
    glossary: string;
    architectureSummary: string;
    layers: Record<StepLayer, string>;
    showDeepDive: string;
    hideDeepDive: string;
    whyItMatters: string;
    nextStep: string;
  };
  setup: {
    heading: string;
    minutesUnit: string;
    difficulty: Record<"quick" | "moderate" | "involved", string>;
    expectedOutcome: string;
    prerequisites: string;
    envVariables: string;
    envColVariable: string;
    envColRequired: string;
    envColDetails: string;
    required: string;
    optional: string;
    whereToGet: string;
    example: string;
    ifMissing: string;
    commands: string;
    reviewBeforeRunning: string;
    copy: string;
    copied: string;
    parsedFrom: string;
  };
  inspector: {
    tablistAria: string;
    codeTab: string;
    filesTab: string;
    graphTab: string;
    askTab: string;
    filterPlaceholder: string;
    filterAria: string;
    loadingFiles: string;
    noFilesMatch: string;
    noFilesAvailable: string;
    failedFileTree: string;
    failedFileLoad: string;
    noDiagram: string;
    closeChatAria: string;
    codeInspectorAria: string;
  };
  exportModal: {
    dialogAria: string;
    titlePrefix: string;
    subtitle: string;
    copy: string;
    copied: string;
    download: string;
    closeAria: string;
    badgeLabel: string;
    copyBadge: string;
    badgeCopied: string;
  };
  codeViewer: {
    verifiedTitle: string;
    verifiedAria: string;
    unverifiedTitle: string;
    unverifiedAria: string;
    selectCitationPrompt: string;
    disableWrap: string;
    enableWrap: string;
    wrapTitle: string;
    copySnippet: string;
    copied: string;
    openOnGitHub: string;
    closeAria: string;
    emptyFile: string;
    unverifiedBody: string;
    emptySelectionBody: string;
  };
  mermaid: {
    diagramTab: string;
    sourceTab: string;
    fallbackTitle: string;
    zoomOut: string;
    zoomIn: string;
    resetZoom: string;
    copySource: string;
    copied: string;
    expandFullscreen: string;
    rendering: string;
    renderFallbackNotice: string;
    clickNodeHint: string;
    fullscreenAria: string;
    fullscreenTitle: string;
    closeAria: string;
  };
  history: {
    heading: string;
    regenerate: string;
    initialTitle: string;
    initialDescription: string;
    generateCta: string;
    loadingMessage: string;
    retry: string;
    commitsUnit: string;
    releasesUnit: string;
    verifiedCommitsUnit: string;
    keyDecisions: string;
    momentum: Record<"active" | "steady" | "mature" | "early", string>;
  };
  chat: {
    headerTitle: string;
    clear: string;
    clearAria: string;
    emptyTitle: string;
    emptyDescription: string;
    suggestedQuestions: string;
    searchingFiles: string;
    verifiedCitations: string;
    inputPlaceholder: string;
    inputAria: string;
    stopAria: string;
    sendAria: string;
    connectionInterrupted: string;
    starterPrompts: Record<AudienceMode, string[]>;
  };
  shortcuts: {
    title: string;
    closeAria: string;
    nextChapter: string;
    prevChapter: string;
    switchPanels: string;
    filterFiles: string;
    toggleHelp: string;
    closeModal: string;
  };
}

const EN_COPY: UiCopy = {
  langToggle: {
    ariaLabel: "Language",
    en: "EN",
    ar: "عربي",
  },
  theme: {
    toLight: "Switch to light mode",
    toDark: "Switch to dark mode",
  },
  audience: {
    ariaLabel: "Audience mode",
    guideLabels: {
      beginner: "Beginner Guide",
      developer: "Developer Docs",
      founder: "Founder Brief",
    },
  },
  home: {
    heroLine1: "Understand any GitHub repo",
    heroLine2: "in five minutes.",
    heroSubtitleBeforeCode:
      "Clear codebase walkthroughs in English or Arabic, linked to verified source lines, local setup steps, and one-click",
    heroSubtitleAfterCode: "export.",
    repoInputAriaLabel: "GitHub repository URL",
    repoPlaceholder: "owner/repo or full GitHub URL",
    walkRepoCta: "Walk Repo",
    useOwnKey: "Use own API key",
    hideApiKey: "Hide API key",
    invalidRepoError: "Invalid GitHub repository URL.",
    tryLive: "Try live:",
    recentWalks: "Recent walks:",
    clearRecent: "Clear",
    specimenPreviewAria: "Preview audience modes",
    specimenLiveLabel: "Live example",
    specimenCopy: {
      beginner:
        "Think of Hono as a fast mail sorting hub: every incoming request enters one door, matches its exact route, runs through lightweight checks, and returns a standard web response.",
      developer:
        "Hono.dispatch() normalizes the Fetch API Request, resolves handlers through SmartRouter, wraps execution state in a lightweight Context, and runs the middleware chain with compose().",
      founder:
        "Built directly on Web Standards with zero third-party dependencies, so the same codebase deploys to Cloudflare Workers, Bun, Deno, and Node.js without cloud lock-in.",
    },
    specimenSteps: [
      {
        id: 1,
        label: "Request enters dispatch()",
        lines: [412, 413],
        rangeLabel: "L412-L413",
      },
      {
        id: 2,
        label: "SmartRouter matches route",
        lines: [414],
        rangeLabel: "L414",
      },
      {
        id: 3,
        label: "Context + middleware compose",
        lines: [415, 416, 417],
        rangeLabel: "L415-L417",
      },
    ],
    specimenFooterNote: "Interactive preview · switch modes & steps above",
    openFullWalkthrough: "Open full walkthrough",
    ledgerHeading: "Grounded in the real codebase",
    ledgerSubheading:
      "Every section links back to actual repository files, line ranges, and commit history.",
    ledgerItems: [
      {
        id: "verification",
        title: "Exact-Line Verification",
        description:
          "Every file path and line range is checked against the real repository archive before rendering, preventing broken paths or invented line numbers.",
        spec: "Archive line verifier",
      },
      {
        id: "modes",
        title: "Three Audience Modes",
        description:
          "Switch between Beginner, Developer, and Founder perspectives in English or full right-to-left Arabic.",
        spec: "Beginner · Developer · Founder",
      },
      {
        id: "history",
        title: "Git Evolution Timeline",
        description:
          "Turns commit history and releases into chronological chapters explaining why the architecture changed, anchored to real commit SHAs.",
        spec: "Real commit SHAs & releases",
      },
      {
        id: "chat",
        title: "Ask the Codebase",
        description:
          "Ask follow-up questions that search and read repository files on demand, returning clickable links straight into the code inspector.",
        spec: "Live file search & citations",
      },
    ],
    footerPrivacy:
      "API keys stay in your browser session and are sent via request header only, never stored on our servers.",
    footerBrand: "Open-source core · Basewalk",
  },
  header: {
    openNavAria: "Open docs sidebar",
    share: "Share",
    copied: "Copied",
    reanalyze: "Re-analyze",
    clearApiKeyTitle: "Clear saved API key",
  },
  streaming: {
    initialMessage: "Checking repository status and cache...",
    checkingMessage: "Checking repository metadata and cache...",
    stages: {
      checking_cache: "Check Cache",
      fetching_repo: "Fetch Archive",
      analyzing: "Stream Walkthrough",
      verifying: "Verify Citations",
    },
    overviewStreaming: "Overview · Streaming",
    architectureSummary: "Architecture Summary",
    streamEndedUnexpectedly:
      "Analysis stream ended unexpectedly before completing. Please try again.",
    failedToStart: "Failed to start repository analysis.",
    networkError: "An unexpected network error occurred.",
    byokPlaceholder: "Paste your GEMINI_API_KEY to continue",
    retry: "Retry",
  },
  sidebar: {
    navAria: "Documentation navigation",
    closeNavAria: "Close navigation",
    overviewGroup: "Overview",
    introduction: "Introduction",
    mentalModel: "Mental Model",
    userJourney: "User Journey",
    glossary: "Glossary",
    guidedWalkGroup: "Guided Walk",
    exploreGroup: "Explore",
    gitHistory: "Git History",
    askCodebase: "Ask Codebase",
    localSetupGroup: "Local Setup",
    quickStart: "Quick Start",
    envVariables: "Env Variables",
    starsUnit: "stars",
    cachedBadge: "Cached",
    exportOnboarding: "Export ONBOARDING.md",
    trailProgressLabel: (visited: number, total: number) =>
      `${visited}/${total} steps read`,
    shortcutsButton: "Shortcuts",
  },
  walkthrough: {
    problemSolved: "Problem Solved",
    whoUsesIt: "Who Uses It",
    whoUsesItFallback: "Engineering teams and contributors.",
    mentalModel: "Mental Model",
    userJourney: "User Journey",
    userJourneyHint: "Select a step to jump to its chapter",
    glossary: "Glossary",
    architectureSummary: "Architecture Summary",
    layers: {
      interface: "Interface",
      logic: "Logic",
      data: "Data",
      infrastructure: "Infrastructure",
      config: "Config",
    },
    showDeepDive: "Technical Deep Dive",
    hideDeepDive: "Hide Technical Deep Dive",
    whyItMatters: "Why it matters: ",
    nextStep: "Next: ",
  },
  setup: {
    heading: "Local Setup",
    minutesUnit: "min",
    difficulty: {
      quick: "Quick Setup",
      moderate: "Moderate Setup",
      involved: "Involved Setup",
    },
    expectedOutcome: "Expected outcome: ",
    prerequisites: "Prerequisites",
    envVariables: "Environment Variables",
    envColVariable: "Variable",
    envColRequired: "Required",
    envColDetails: "Details",
    required: "Required",
    optional: "Optional",
    whereToGet: "Where to get: ",
    example: "Example: ",
    ifMissing: "If missing: ",
    commands: "Commands",
    reviewBeforeRunning: "Review before running",
    copy: "Copy",
    copied: "Copied",
    parsedFrom: "Parsed from: ",
  },
  inspector: {
    tablistAria: "Inspector panels",
    codeTab: "Code",
    filesTab: "Files",
    graphTab: "Graph",
    askTab: "Ask",
    filterPlaceholder: "Filter repository files...",
    filterAria: "Filter repository files",
    loadingFiles: "Loading file tree...",
    noFilesMatch: "No files match your filter.",
    noFilesAvailable: "No files available.",
    failedFileTree: "Could not load file tree.",
    failedFileLoad: "Could not load this file.",
    noDiagram: "No architecture diagram available for this repository.",
    closeChatAria: "Close chat",
    codeInspectorAria: "Code inspector",
  },
  exportModal: {
    dialogAria: "Export ONBOARDING.md",
    titlePrefix: "Export",
    subtitle:
      "Ready to commit to your repository root or share with new contributors.",
    copy: "Copy",
    copied: "Copied",
    download: "Download .md",
    closeAria: "Close",
    badgeLabel: "README Badge:",
    copyBadge: "Copy Badge Markdown",
    badgeCopied: "Badge Copied",
  },
  codeViewer: {
    verifiedTitle: "Verified against repository archive",
    verifiedAria: "Verified",
    unverifiedTitle: "Unverified",
    unverifiedAria: "Unverified",
    selectCitationPrompt: "Select a citation to inspect",
    disableWrap: "Disable line wrap",
    enableWrap: "Enable line wrap",
    wrapTitle: "Wrap long lines",
    copySnippet: "Copy snippet",
    copied: "Copied",
    openOnGitHub: "Open on GitHub",
    closeAria: "Close code inspector",
    emptyFile: "This file is empty.",
    unverifiedBody:
      "This file path or line range could not be verified in the repository archive.",
    emptySelectionBody:
      "Click any citation chip in the guided walk to inspect the verified source lines.",
  },
  mermaid: {
    diagramTab: "Diagram",
    sourceTab: "Source",
    fallbackTitle: "Architecture Graph",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    resetZoom: "Reset zoom",
    copySource: "Copy source",
    copied: "Copied",
    expandFullscreen: "Expand fullscreen",
    rendering: "Rendering architecture diagram...",
    renderFallbackNotice:
      "Diagram syntax could not be rendered automatically; showing raw Mermaid source.",
    clickNodeHint:
      "Click a diagram node to open its matching file in the code inspector.",
    fullscreenAria: "Architecture diagram fullscreen",
    fullscreenTitle: "System Architecture",
    closeAria: "Close",
  },
  history: {
    heading: "Evolution Story",
    regenerate: "Regenerate",
    initialTitle: "Git History Storyteller",
    initialDescription:
      "Discover how and why this repository evolved from its commit history and releases.",
    generateCta: "Generate Git Story",
    loadingMessage:
      "Reading commit log and releases to trace the repository timeline...",
    retry: "Retry",
    commitsUnit: "commits",
    releasesUnit: "releases",
    verifiedCommitsUnit: "verified commits",
    keyDecisions: "Key Decisions",
    momentum: {
      active: "Active",
      steady: "Steady",
      mature: "Mature",
      early: "Early",
    },
  },
  chat: {
    headerTitle: "Ask the Codebase",
    clear: "Clear",
    clearAria: "Clear chat",
    emptyTitle: "Ask anything about this codebase",
    emptyDescription:
      "Answers are grounded in actual repository files with clickable, verified line citations.",
    suggestedQuestions: "Suggested questions",
    searchingFiles: "Searching repository files...",
    verifiedCitations: "Verified citations",
    inputPlaceholder:
      "Ask about files, architecture, or flows... (Enter to send)",
    inputAria: "Ask a question about the codebase",
    stopAria: "Stop generating",
    sendAria: "Send question",
    connectionInterrupted:
      "Connection interrupted before response finished. Please try again.",
    starterPrompts: {
      beginner: [
        "Where should I start reading first?",
        "How does a user action flow through the code?",
        "What are the key files to understand?",
      ],
      developer: [
        "Explain the core data flow and main abstractions",
        "Where are the key extension points or tradeoffs?",
        "How is error handling and validation structured?",
      ],
      founder: [
        "What external services or cost drivers does this depend on?",
        "What are the core user-facing features implemented here?",
        "What technical risks or gaps stand out?",
      ],
    },
  },
  shortcuts: {
    title: "Keyboard shortcuts",
    closeAria: "Close shortcuts",
    nextChapter: "Next chapter in guided walk",
    prevChapter: "Previous chapter in guided walk",
    switchPanels: "Switch Code, Files, Graph, Ask",
    filterFiles: "Search repository files",
    toggleHelp: "Show or hide shortcuts",
    closeModal: "Close open dialog",
  },
};

const AR_COPY: UiCopy = {
  langToggle: {
    ariaLabel: "اللغة",
    en: "EN",
    ar: "عربي",
  },
  theme: {
    toLight: "التبديل إلى الوضع الفاتح",
    toDark: "التبديل إلى الوضع الداكن",
  },
  audience: {
    ariaLabel: "مستوى الشرح",
    guideLabels: {
      beginner: "دليل المبتدئ",
      developer: "توثيق المطور",
      founder: "ملخص للمؤسس",
    },
  },
  home: {
    heroLine1: "افهم أي مشروع على GitHub",
    heroLine2: "في 5 دقائق.",
    heroSubtitleBeforeCode:
      "شرح واضح للكود بالعربي أو الإنجليزي، مربوط بأرقام السطور الفعلية، مع خطوات التشغيل المحلي وتصدير",
    heroSubtitleAfterCode: "بضغطة واحدة.",
    repoInputAriaLabel: "رابط مشروع GitHub",
    repoPlaceholder: "owner/repo أو رابط المشروع على GitHub",
    walkRepoCta: "افتح الشرح",
    useOwnKey: "استخدام مفتاح API خاص",
    hideApiKey: "إخفاء مفتاح API",
    invalidRepoError:
      "رابط المشروع غير صالح. استخدم الصيغة owner/repo أو رابط GitHub الكامل.",
    tryLive: "جرّب على مشروع جاهز:",
    recentWalks: "آخر المشاريع:",
    clearRecent: "مسح",
    specimenPreviewAria: "معاينة مستويات الشرح",
    specimenLiveLabel: "مثال حي",
    specimenCopy: {
      beginner:
        "تخيّل Hono كمركز فرز سريع للطلبات: كل طلب يدخل من بوابة واحدة، يطابق مساره الصحيح، يمر بخطوات فحص خفيفة، ثم يعود باستجابة ويب قياسية.",
      developer:
        "تستقبل الدالة Hono.dispatch() كائن Request القياسي، وتطابق المسار عبر SmartRouter، ثم تنشئ كائن Context خفيفاً وتنفّذ سلسلة الـ Middleware عبر compose().",
      founder:
        "مبني مباشرة على معايير الويب بدون مكتبات خارجية، ما يتيح تشغيل نفس الكود على Cloudflare Workers وNode.js وBun بتكلفة أقل ودون التقيّد بمزود سحابي واحد.",
    },
    specimenSteps: [
      {
        id: 1,
        label: "دخول الطلب عبر dispatch()",
        lines: [412, 413],
        rangeLabel: "L412-L413",
      },
      {
        id: 2,
        label: "مطابقة المسار عبر SmartRouter",
        lines: [414],
        rangeLabel: "L414",
      },
      {
        id: 3,
        label: "إنشاء Context وتنفيذ الـ Middleware",
        lines: [415, 416, 417],
        rangeLabel: "L415-L417",
      },
    ],
    specimenFooterNote: "معاينة تفاعلية · بدّل بين الأوضاع والخطوات أعلاه",
    openFullWalkthrough: "افتح الشرح الكامل",
    ledgerHeading: "كل شرح مربوط بالكود الفعلي",
    ledgerSubheading:
      "كل قسم مرتبط بملفات المشروع الحقيقية، وأرقام السطور، وسجل التعديلات.",
    ledgerItems: [
      {
        id: "verification",
        title: "ربط مباشر بأرقام السطور",
        description:
          "يتم التحقق من كل مسار ملف ورقم سطر مقابل ملفات المشروع الفعلية قبل العرض، لضمان عدم ظهور أي مسار أو سطر غير حقيقي.",
        spec: "فحص مباشر للملفات",
      },
      {
        id: "modes",
        title: "ثلاثة مستويات للشرح",
        description:
          "انتقل بسلاسة بين وضع المبتدئ، والمطور، والمؤسس بالعربي أو الإنجليزي مع دعم RTL كامل.",
        spec: "مبتدئ · مطور · مؤسس",
      },
      {
        id: "history",
        title: "قصة تطور المشروع",
        description:
          "يحوّل سجل الـ Commits والإصدارات إلى مراحل زمنية توضّح كيف ولماذا تطوّر المشروع، مع روابط للـ Commits الحقيقية.",
        spec: "سجل Commits وإصدارات حقيقي",
      },
      {
        id: "chat",
        title: "اسأل عن أي جزء في الكود",
        description:
          "اطرح أسئلتك ليبحث المساعد داخل ملفات المشروع عند الطلب ويرد عليك بإجابة مربوطة بمراجع تفتح مباشرة في مستعرض الكود.",
        spec: "بحث مباشر داخل الملفات",
      },
    ],
    footerPrivacy:
      "تبقى مفاتيح API داخل جلسة المتصفح فقط وتُرسل مع الطلب دون تخزينها على السيرفر.",
    footerBrand: "مفتوح المصدر · Basewalk",
  },
  header: {
    openNavAria: "فتح قائمة التنقل",
    share: "مشاركة",
    copied: "تم النسخ",
    reanalyze: "إعادة التحليل",
    clearApiKeyTitle: "مسح مفتاح API المحفوظ",
  },
  streaming: {
    initialMessage: "جارٍ فحص المشروع والنسخة المخزنة...",
    checkingMessage: "جارٍ فحص بيانات المشروع والنسخة المخزنة...",
    stages: {
      checking_cache: "فحص النسخة المخزنة",
      fetching_repo: "تحميل الملفات",
      analyzing: "كتابة الشرح",
      verifying: "فحص أرقام السطور",
    },
    overviewStreaming: "نظرة عامة · بث مباشر",
    architectureSummary: "ملخص المعمارية",
    streamEndedUnexpectedly:
      "انقطع الاتصال قبل اكتمال التحليل. حاول مرة أخرى.",
    failedToStart: "تعذر بدء تحليل المشروع. حاول مرة أخرى.",
    networkError: "حدث خطأ غير متوقع في الاتصال بالشبكة.",
    byokPlaceholder: "أدخل مفتاح GEMINI_API_KEY للمتابعة",
    retry: "إعادة المحاولة",
  },
  sidebar: {
    navAria: "فهرس الشرح",
    closeNavAria: "إغلاق القائمة",
    overviewGroup: "نظرة عامة",
    introduction: "مقدمة",
    mentalModel: "الفكرة باختصار",
    userJourney: "رحلة المستخدم",
    glossary: "مصطلحات مهمة",
    guidedWalkGroup: "جولة في الكود",
    exploreGroup: "استكشاف",
    gitHistory: "تاريخ المشروع",
    askCodebase: "اسأل عن الكود",
    localSetupGroup: "التشغيل المحلي",
    quickStart: "خطوات التشغيل",
    envVariables: "متغيرات البيئة",
    starsUnit: "نجمة",
    cachedBadge: "نسخة مخزنة",
    exportOnboarding: "تصدير ONBOARDING.md",
    trailProgressLabel: (visited: number, total: number) =>
      `${visited} من ${total} خطوات`,
    shortcutsButton: "اختصارات",
  },
  walkthrough: {
    problemSolved: "المشكلة التي يحلها",
    whoUsesIt: "لمن هذا المشروع",
    whoUsesItFallback: "فرق التطوير والمهندسون.",
    mentalModel: "الفكرة باختصار",
    userJourney: "رحلة المستخدم",
    userJourneyHint: "اضغط على أي خطوة للانتقال إلى شرحها",
    glossary: "مصطلحات مهمة",
    architectureSummary: "ملخص المعمارية",
    layers: {
      interface: "الواجهة",
      logic: "المنطق",
      data: "البيانات",
      infrastructure: "البنية التحتية",
      config: "الإعدادات",
    },
    showDeepDive: "التفاصيل التقنية",
    hideDeepDive: "إخفاء التفاصيل التقنية",
    whyItMatters: "أهمية هذه الخطوة: ",
    nextStep: "الخطوة التالية: ",
  },
  setup: {
    heading: "التشغيل المحلي",
    minutesUnit: "دقيقة",
    difficulty: {
      quick: "إعداد سريع",
      moderate: "إعداد متوسط",
      involved: "إعداد متقدم",
    },
    expectedOutcome: "ما الذي ستراه بعد التشغيل: ",
    prerequisites: "المتطلبات الأساسية",
    envVariables: "متغيرات البيئة",
    envColVariable: "المتغير",
    envColRequired: "الحالة",
    envColDetails: "التفاصيل",
    required: "مطلوب",
    optional: "اختياري",
    whereToGet: "من أين تحصل عليه: ",
    example: "مثال: ",
    ifMissing: "عند غيابه: ",
    commands: "خطوات التشغيل",
    reviewBeforeRunning: "راجع الأمر قبل التشغيل",
    copy: "نسخ",
    copied: "تم النسخ",
    parsedFrom: "مستخرج من: ",
  },
  inspector: {
    tablistAria: "لوحة الفحص",
    codeTab: "الكود",
    filesTab: "الملفات",
    graphTab: "المخطط",
    askTab: "اسأل",
    filterPlaceholder: "ابحث في ملفات المشروع...",
    filterAria: "تصفية الملفات",
    loadingFiles: "جارٍ تحميل شجرة الملفات...",
    noFilesMatch: "لا توجد ملفات مطابقة للبحث.",
    noFilesAvailable: "لا توجد ملفات متاحة للعرض.",
    failedFileTree: "تعذر تحميل شجرة الملفات.",
    failedFileLoad: "تعذر تحميل هذا الملف.",
    noDiagram: "لا يتوفر مخطط معماري لهذا المشروع.",
    closeChatAria: "إغلاق المحادثة",
    codeInspectorAria: "مستعرض الكود",
  },
  exportModal: {
    dialogAria: "تصدير ملف ONBOARDING.md",
    titlePrefix: "تصدير",
    subtitle: "جاهز للإضافة إلى ملفات المشروع أو مشاركته مع الفريق.",
    copy: "نسخ النص",
    copied: "تم النسخ",
    download: "تحميل .md",
    closeAria: "إغلاق",
    badgeLabel: "شارة README:",
    copyBadge: "نسخ كود الشارة",
    badgeCopied: "تم نسخ كود الشارة",
  },
  codeViewer: {
    verifiedTitle: "تم التحقق من الملف مقابل المشروع الفعلي",
    verifiedAria: "موثق",
    unverifiedTitle: "غير موثق",
    unverifiedAria: "غير موثق",
    selectCitationPrompt: "اختر مرجع كود لعرض السطور",
    disableWrap: "إلغاء التفاف السطور",
    enableWrap: "تفعيل التفاف السطور",
    wrapTitle: "التفاف السطور الطويلة",
    copySnippet: "نسخ الكود",
    copied: "تم النسخ",
    openOnGitHub: "فتح على GitHub",
    closeAria: "إغلاق مستعرض الكود",
    emptyFile: "هذا الملف فارغ.",
    unverifiedBody:
      "تعذر التحقق من مسار الملف أو نطاق السطور داخل ملفات المشروع.",
    emptySelectionBody:
      "اضغط على أي مرجع كود في الجولة لعرض السطور الفعلية هنا.",
  },
  mermaid: {
    diagramTab: "المخطط",
    sourceTab: "المصدر",
    fallbackTitle: "المخطط المعماري",
    zoomOut: "تصغير",
    zoomIn: "تكبير",
    resetZoom: "إعادة الحجم الافتراضي",
    copySource: "نسخ كود المخطط",
    copied: "تم النسخ",
    expandFullscreen: "ملء الشاشة",
    rendering: "جارٍ رسم المخطط المعماري...",
    renderFallbackNotice:
      "تعذر رسم المخطط تلقائياً؛ يتم عرض كود Mermaid الخام بدلاً منه.",
    clickNodeHint:
      "اضغط على أي عنصر في المخطط لفتح الملف المرتبط به في مستعرض الكود.",
    fullscreenAria: "مخطط المعمارية بملء الشاشة",
    fullscreenTitle: "المخطط المعماري",
    closeAria: "إغلاق",
  },
  history: {
    heading: "قصة تطور المشروع",
    regenerate: "تحديث",
    initialTitle: "تاريخ التطوّر والإصدارات",
    initialDescription:
      "اكتشف كيف ولماذا تطوّر هذا المشروع من خلال سجل الـ Commits والإصدارات.",
    generateCta: "اعرض قصة التطور",
    loadingMessage:
      "جارٍ قراءة سجل الـ Commits والإصدارات وبناء الخط الزمني...",
    retry: "إعادة المحاولة",
    commitsUnit: "Commit",
    releasesUnit: "إصدار",
    verifiedCommitsUnit: "موثقة",
    keyDecisions: "أبرز القرارات",
    momentum: {
      active: "نشط",
      steady: "مستقر",
      mature: "ناضج",
      early: "مبكر",
    },
  },
  chat: {
    headerTitle: "اسأل عن الكود",
    clear: "مسح",
    clearAria: "مسح المحادثة",
    emptyTitle: "اسأل عن أي جزء في هذا المشروع",
    emptyDescription:
      "إجابات مباشرة مبنية على ملفات المشروع الفعلية مع مراجع سطور قابلة للفتح.",
    suggestedQuestions: "أسئلة مقترحة",
    searchingFiles: "جارٍ البحث داخل الملفات...",
    verifiedCitations: "مراجع من الكود",
    inputPlaceholder: "اكتب سؤالك عن الكود... (Enter للإرسال)",
    inputAria: "سؤال حول الكود",
    stopAria: "إيقاف الرد",
    sendAria: "إرسال السؤال",
    connectionInterrupted:
      "انقطع الاتصال قبل اكتمال الإجابة. حاول مرة أخرى.",
    starterPrompts: {
      beginner: [
        "من أين أبدأ قراءة المشروع؟",
        "كيف يمر الطلب أو التفاعل داخل الكود؟",
        "ما أهم الملفات التي أحتاج فهمها أولاً؟",
      ],
      developer: [
        "اشرح تدفق البيانات والملفات الأساسية في المشروع",
        "أين نقاط التوسع الرئيسية والقرارات المعمارية المهمة؟",
        "كيف يتعامل المشروع مع الأخطاء والتحقق من المدخلات؟",
      ],
      founder: [
        "ما الخدمات الخارجية أو عناصر التكلفة التي يعتمد عليها المشروع؟",
        "ما الميزات الأساسية المتوفرة حالياً للمستخدم؟",
        "ما أبرز المخاطر التقنية أو النواقص الحالية؟",
      ],
    },
  },
  shortcuts: {
    title: "اختصارات لوحة المفاتيح",
    closeAria: "إغلاق الاختصارات",
    nextChapter: "الخطوة التالية في الجولة",
    prevChapter: "الخطوة السابقة في الجولة",
    switchPanels: "التبديل بين الكود والملفات والمخطط واسأل",
    filterFiles: "البحث في ملفات المشروع",
    toggleHelp: "عرض أو إخفاء الاختصارات",
    closeModal: "إغلاق النافذة المفتوحة",
  },
};

export function getUiCopy(lang: UiLanguage): UiCopy {
  return lang === "ar" ? AR_COPY : EN_COPY;
}
