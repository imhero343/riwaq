import type {
  BookTranslationMap,
  NodeTranslationMap,
  ScienceTranslationMap,
} from "@/db/schema";

export type Locale = "ar" | "fa" | "en";

export const LOCALES: readonly Locale[] = ["ar", "fa", "en"] as const;
export const DEFAULT_LOCALE: Locale = "ar";
export const LOCALE_COOKIE = "riwaq_lang";

export interface LocaleMeta {
  code: Locale;
  nativeName: string;
  shortLabel: string;
  dir: "rtl" | "ltr";
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  ar: { code: "ar", nativeName: "العربية", shortLabel: "AR", dir: "rtl" },
  fa: { code: "fa", nativeName: "فارسی", shortLabel: "FA", dir: "rtl" },
  en: { code: "en", nativeName: "English", shortLabel: "EN", dir: "ltr" },
};

export function isLocale(value: unknown): value is Locale {
  return value === "ar" || value === "fa" || value === "en";
}

export function getLocaleDir(locale: Locale): "rtl" | "ltr" {
  return LOCALE_META[locale].dir;
}

export function formatBytesLocalized(
  bytes: number | null | undefined,
  locale: Locale
): string {
  if (!bytes || bytes <= 0) return "";
  const unitSets: Record<Locale, string[]> = {
    ar: ["بايت", "ك.ب", "م.ب", "ج.ب"],
    fa: ["بایت", "ک.ب", "م.ب", "گ.ب"],
    en: ["B", "KB", "MB", "GB"],
  };
  const units = unitSets[locale];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function getSupplementLabelLocalized(
  type: string,
  locale: Locale
): string {
  const dict = MESSAGES[locale].supplements.types;
  return (dict as Record<string, string>)[type] ?? dict.other;
}

export function getQuestionTypeLabelLocalized(
  type: "mcq" | "true_false" | "fill_blank" | "short_answer",
  locale: Locale
): string {
  return MESSAGES[locale].quiz.types[type];
}

export function getDifficultyLabelLocalized(
  difficulty: string,
  locale: Locale
): string {
  const map = MESSAGES[locale].quiz.difficulty as Record<string, string>;
  return map[difficulty] ?? difficulty;
}

export function getOptionLetters(locale: Locale): string[] {
  if (locale === "en") return ["A", "B", "C", "D", "E", "F"];
  if (locale === "fa") return ["الف", "ب", "ج", "د", "هـ", "و"];
  return ["أ", "ب", "ج", "د", "هـ", "و"];
}

/* Localized DB Entity Resolvers (gracefully fall back to Arabic defaults) */

export function localizeNode<
  T extends {
    name: string;
    nodeType: string;
    description: string | null;
    translations?: NodeTranslationMap | null;
  }
>(node: T, locale: Locale): T {
  if (locale === "ar" || !node.translations) return node;
  const tr = node.translations[locale];
  if (!tr) return node;
  return {
    ...node,
    name: tr.name?.trim() || node.name,
    nodeType: tr.nodeType?.trim() || node.nodeType,
    description: tr.description?.trim() || node.description,
  };
}

export function localizeScience<
  T extends {
    name: string;
    description: string | null;
    translations?: ScienceTranslationMap | null;
  }
>(science: T, locale: Locale): T {
  if (locale === "ar" || !science.translations) return science;
  const tr = science.translations[locale];
  if (!tr) return science;
  return {
    ...science,
    name: tr.name?.trim() || science.name,
    description: tr.description?.trim() || science.description,
  };
}

export function localizeBook<
  T extends {
    title: string;
    subtitle?: string | null;
    author: string;
    investigator?: string | null;
    description?: string | null;
    studyOverview?: string | null;
    translations?: BookTranslationMap | null;
  }
>(book: T, locale: Locale): T {
  if (locale === "ar" || !book.translations) return book;
  const tr = book.translations[locale];
  if (!tr) return book;
  return {
    ...book,
    title: tr.title?.trim() || book.title,
    subtitle: tr.subtitle?.trim() || book.subtitle,
    author: tr.author?.trim() || book.author,
    investigator: tr.investigator?.trim() || book.investigator,
    description: tr.description?.trim() || book.description,
    studyOverview: tr.studyOverview?.trim() || book.studyOverview,
  };
}

export const MESSAGES = {
  ar: {
    brand: {
      name: "رِواق",
      tagline: "مناهج الحوزة العلمية",
      siteTitle: "رِواق — منصة المناهج الحوزوية",
      siteDescription:
        "منصة علمية متكاملة للمناهج والكتب الحوزوية مرتّبة حسب الشجرة الحوزوية والعلوم مع وضع الدراسة والاختبارات وملفات PDF.",
    },
    nav: {
      home: "الرئيسية",
      tree: "المناهج والمراحل",
      treeShort: "المناهج",
      sciences: "العلوم والتخصصات",
      sciencesShort: "العلوم",
      search: "البحث والتصفية",
      searchShort: "البحث",
      searchBtn: "بحث",
      admin: "الإدارة",
      adminPanel: "لوحة التحكم",
      adminFull: "لوحة التحكم والإدارة",
      treeBuilder: "باني الشجرة الحوزوية",
      openMenu: "فتح القائمة",
      closeMenu: "إغلاق القائمة",
      menu: "القائمة",
      mainNavLabel: "التنقل الرئيسي",
      mobileNavLabel: "التنقل السريع للموبايل",
      language: "اللغة",
      chooseLanguage: "اختيار اللغة",
      readingTheme: "مظهر القراءة",
      switchToLight: "التبديل إلى الوضع النهاري",
      switchToDark: "التبديل إلى الوضع الليلي",
      lightMode: "الوضع النهاري",
      darkMode: "الوضع الليلي",
    },
    footer: {
      about:
        "منصة «رواق» العلمية لجمع وتنظيم المناهج الحوزوية ضمن شجرة هرمية مرنة تستوعب خصوصية كل حوزة ومستوياتها ومراحلها، مع القراءة المباشرة ووضع الدراسة والاختبارات.",
      browse: "التصفح",
      treeLink: "شجرة المناهج والمراحل",
      sciencesLink: "العلوم والتخصصات",
      searchLink: "البحث المتقدم",
      adminTitle: "الإدارة",
      treeBuilderLink: "باني الشجرة الحوزوية",
      booksAdminLink: "إدارة الكتب والملفات",
      dashboardLink: "لوحة التحكم",
      copyright: "منصة رِواق للمناهج الحوزوية",
      motto: "نظام شجري مرن للمستويات والمراحل الحوزوية",
    },
    common: {
      viewAll: "عرض الكل",
      browse: "تصفح",
      oneVolume: "جزء واحد",
      volumesSuffix: "أجزاء",
      supplementSuffix: "ملحق",
      bookSingular: "كتاب",
      booksWord: "مقرر",
      booksAccusative: "مقرراً",
      branchSingular: "فرع",
      branchesWord: "فروع",
      stagesWord: "مراحل",
      pageAbbr: "ص",
      pagesWord: "صفحة",
      sizeLabel: "الحجم",
      all: "الكل",
      open: "فتح",
      backHome: "العودة إلى الرئيسية",
      close: "إغلاق",
      preview: "معاينة",
      download: "تحميل",
      telegram: "تليكرام",
      viaTelegram: "عبر تليكرام",
      none: "بدون",
      saving: "جاري الحفظ...",
      loading: "جاري التحميل...",
      cancel: "إلغاء",
      saveChanges: "حفظ التعديلات",
      delete: "حذف",
      remove: "إزالة",
      add: "إضافة",
      optional: "اختياري",
    },
    home: {
      badge: "المكتبة الحوزوية المنهجية",
      heroTitlePrefix: "منصة",
      heroTitleBrand: "رِواق",
      heroTitleSuffix: "للمناهج والكتب الحوزوية",
      heroDesc:
        "شجرة منهجية مرنة للمستويات والمراحل الحوزوية والعلوم والتخصصات، مع القراءة المباشرة لملفات PDF ووضع الدراسة والاختبارات.",
      searchPlaceholder: "ابحث عن كتاب أو مؤلف (مثلاً: المنطق، الحلقات، المظفر)...",
      statBooks: "كتاباً منهجياً",
      statNodes: "عقدة ومرحلة",
      statSciences: "علماً وتخصصاً",
      statRoots: "حوزات / جذور",
      quickJump: "انتقال سريع:",
      pdfsReady: "ملفات PDF جاهزة للقراءة الفورية",
      treeTitle: "شجرة المناهج والمراحل الحوزوية",
      treeSubtitle: "هيكلة مرنة للمستويات والمراحل الفرعية لكل حوزة أو مسار",
      fullTree: "الشجرة الكاملة",
      emptyTreeBefore: "لم يتم إنشاء الشجرة بعد — أنشئها بحرية كاملة من",
      emptyTreeLink: "باني الشجرة",
      exploreFullPrefix: "استعراض كامل",
      sciencesTitle: "العلوم والتخصصات",
      sciencesSubtitle: "تصفّح مباشر حسب العلم الحوزوي",
      featuredTitle: "مقررات مختارة",
      featuredSubtitle: "أبرز المتون الحوزوية المتوفرة في المنصة",
      allBooks: "جميع الكتب",
      adminCalloutTitle: "باني الشجرة الحوزوية وإدارة المناهج",
      adminCalloutDesc:
        "تحكم كامل بإنشاء الحوزات والمستويات والمراحل الفرعية بأي عمق ورفع ملفات الـ PDF.",
      openTreeBuilder: "فتح باني الشجرة",
    },
    tree: {
      pageTitle: "شجرة المناهج والمراحل الحوزوية",
      pageSubtitle: "استعرض الحوزات والمستويات والمراحل الفرعية كما رُتّبت في المنصة",
      totalNodes: "إجمالي الفروع والمراحل:",
      editFromAdmin: "تعديل الشجرة من لوحة التحكم",
      expandBranches: "فتح الفروع",
      collapseBranches: "طي الفروع",
      emptyTitle: "لم يتم إنشاء الشجرة الحوزوية بعد",
      emptyDescBefore: "يمكن للمشرف بناء الحوزات والمستويات والمراحل بالكامل من",
      breadcrumbRoot: "شجرة المناهج",
      subNodesTitle: "الفروع والمراحل التابعة",
      directBooksTitle: "مقررات",
      emptyNodeBefore: "لا توجد مقررات أو فروع مضافة داخل",
      emptyNodeAfter: "بعد. يمكنك إضافتها من",
    },
    sciences: {
      pageTitle: "العلوم والتخصصات الحوزوية",
      pageSubtitle: "اختر العلم لاستعراض جميع متونه عبر المراحل",
      browseBooksOf: "تصفح كتب",
      allSciences: "جميع العلوم والتخصصات",
      sciencePrefix: "علم",
      emptyScience: "لا توجد كتب مضافة ضمن هذا العلم بعد.",
    },
    search: {
      pageTitle: "البحث والتصفية",
      placeholder: "بحث في الكتب والمؤلفين (يدعم العربية والفارسية والإنجليزية)...",
      executeSearch: "تنفيذ البحث",
      filterBadge: "تصفية",
      clearFilters: "مسح الفلاتر",
      allNodesOption: "جميع الحوزات والمراحل",
      allSciencesOption: "جميع العلوم والتخصصات",
      onlyPdf: "يتوفر PDF فقط",
      apply: "تطبيق",
      resultsCountLabel: "عدد النتائج:",
      searchForLabel: "نتائج البحث عن:",
      noResultsTitle: "لم نعثر على نتائج مطابقة",
      noResultsDesc: "جرّب البحث بكلمة أقصر أو إزالة بعض الفلاتر.",
    },
    book: {
      authorLabel: "المؤلف:",
      investigatorLabel: "التحقيق:",
      treeLocationLabel: "موقع الكتاب في الشجرة الحوزوية:",
      tabStudy: "وضع الدراسة والفهرست",
      tabPdf: "الكتاب PDF (تصفح وتحميل)",
      tabSupplements: "التشجيرات والملخصات",
      saveOfflineTitle: "حفظ صفحة الدراسة وملفات PDF على جهازك للتصفح بدون إنترنت",
      savingOffline: "جاري الحفظ...",
      savedOffline: "محفوظ بدون إنترنت",
      saveOffline: "حفظ بدون إنترنت",
      volumesHeading: "أجزاء الكتاب:",
      pdfAvailable: "ملف PDF متوفر للقراءة المباشرة",
      pdfMissing: "لم يُرفع ملف PDF لهذا الجزء بعد",
      directDownload: "تحميل مباشر",
      openFullscreen: "فتح ملء الشاشة",
      noPdfTitle: "لم يتم رفع ملف PDF لهذا الجزء بعد",
      noPdfDesc:
        "يمكن للمشرف رفع ملف PDF لهذا الجزء مباشرة من لوحة التحكم ليظهر في العارض الفوري هنا.",
      noVolumes: "لم تُضف أجزاء لهذا الكتاب بعد.",
      noSupplementsTitle: "لا توجد تشجيرات أو ملخصات مرفقة بعد",
      noSupplementsDesc:
        "يمكنك رفع التشجيرات (صور أو PDF) والملخصات والحواشي من صفحة تعديل الكتاب في لوحة التحكم.",
    },
    supplements: {
      types: {
        tree: "تشجير",
        summary: "ملخص",
        footnote: "حاشية / تعليقة",
        exam: "أسئلة امتحانية",
        other: "ملحق مساعد",
      },
    },
    study: {
      emptyTitle: "لم يُضف محتوى «وضع الدراسة» لهذا الكتاب بعد",
      emptyDesc:
        "يمكن للمشرف استيراد الفهرست والشروحات والأسئلة بضغطة زر عبر ملف JSON من صفحة تعديل الكتاب في لوحة التحكم.",
      fallbackNoticePrefix: "محتوى وضع الدراسة متوفر حالياً باللغة",
      chaptersWord: "فصول",
      topicsWord: "موضوعاً",
      topicsShort: "مواضيع",
      questionBankLabel: "بنك الأسئلة:",
      questionsAccusative: "سؤالاً",
      questionsPlural: "أسئلة",
      fullBookExamBtn: "امتحان شامل للكتاب كله",
      progressLabel: "تقدمك في الدراسة",
      ofWord: "من",
      tocTitle: "فهرست الكتاب",
      tocHint: "اختر موضوعاً للقراءة أو الامتحان",
      chapterExamBtn: "امتحان شامل للفصل",
      openInPdf: "افتح في PDF",
      completed: "تمت الدراسة",
      markAsRead: "تحديد كمقروء",
      originalTextLabel: "من عبارة المتن:",
      explanationTitle: "الشرح التفصيلي للموضوع",
      keyPointsTitle: "خلاصة ونقاط رئيسية للحفظ",
      termsTitle: "المصطلحات والتعاريف",
      prevTopic: "الموضوع السابق",
      nextTopic: "الموضوع التالي",
      topicExamBtn: "اختبر فهمك في هذا الموضوع",
      topicExamTitlePrefix: "امتحان موضوع:",
      topicExamSubtitleSuffix: "أسئلة تفاعلية مع التصحيح الفوري والتعليل",
      chapterExamTitlePrefix: "امتحان شامل للفصل:",
      chapterExamSubtitlePrefix: "يغطي جميع مواضيع الفصل",
      availableSuffix: "سؤالاً متوفراً",
      bookExamTitlePrefix: "الامتحان الشامل لكتاب:",
      bookExamSubtitlePrefix: "امتحان متكامل يجمع أسئلة جميع الفصول والمواضيع",
      sourceBookQuestion: "سؤال شامل للكتاب",
      sourceChapterQuestion: "سؤال شامل للفصل",
    },
    quiz: {
      types: {
        mcq: "اختيار من متعدد",
        true_false: "صح أو خطأ",
        fill_blank: "أكمل الفراغ",
        short_answer: "إجابة دقيقة",
      },
      difficulty: {
        easy: "سهل",
        medium: "متوسط",
        hard: "دقيق",
      },
      backToStudy: "العودة إلى قراءة الشرح",
      questionCount: "عدد الأسئلة:",
      yourScore: "نتيجتك:",
      of: "من",
      msgExcellent: "ممتاز جداً! استيعابك للمادة متقن ودقيق.",
      msgGood: "أحسنت! راجع التعليلات أدناه لتثبيت النقاط الدقيقة.",
      msgReview: "تحتاج مراجعة سريعة للشرح ثم إعادة الاختبار.",
      retryExam: "إعادة الاختبار",
      noQuestions: "لا توجد أسئلة مضافة لهذا القسم بعد.",
      correctBadge: "إجابة صحيحة",
      wrongBadge: "إجابة غير مطابقة",
      blankPlaceholder: "فراغ",
      trueLabel: "صحيح",
      falseLabel: "خطأ",
      shortAnswerPlaceholder: "اكتب الإجابة النموذجية بدقة (كلمة أو عبارة)...",
      shortAnswerHint:
        "ملاحظة: يتم التصحيح بمطابقة الكلمات مع الجواب النموذجي (مع تجاهل التشكيل والهمزات).",
      modelAnswerLabel: "الجواب النموذجي:",
      explanationLabel: "التعليل:",
      submitAnswers: "تصحيح الإجابات وعرض النتيجة",
    },
    pwa: {
      offlineBanner: "الوضع غير المتصل — يمكنك متابعة دراسة الكتب المحفوظة",
      installTitle: "ثبّت تطبيق رِواق على جهازك",
      installDescNative:
        "تصفّح أسرع كتطبيق مستقل مع إمكانية حفظ الكتب للدراسة بدون إنترنت.",
      installDescIos:
        "لتثبيت التطبيق على آيفون: اضغط زر المشاركة ثم اختر «إضافة إلى الشاشة الرئيسية».",
      installBtn: "تثبيت التطبيق الآن",
      iosStep: "مشاركة ← إضافة إلى الشاشة الرئيسية",
      offlinePageTitle: "لا يوجد اتصال بالإنترنت",
      offlinePageDesc:
        "هذه الصفحة غير محفوظة محلياً بعد. يمكنك تصفح الكتب التي فتحتها سابقاً أو حفظتها للدراسة بدون إنترنت، أو إعادة المحاولة عند عودة الاتصال.",
      retry: "إعادة المحاولة",
      notFoundTitle: "الصفحة غير موجودة",
      notFoundDesc: "يبدو أن الرابط الذي تبحث عنه غير متوفر أو تم نقله.",
    },
    admin: {
      panelBadge: "لوحة التحكم",
      welcome: "مرحباً،",
      navOverview: "نظرة عامة",
      navTree: "الشجرة والمراحل الحوزوية",
      navBooks: "الكتب والملفات",
      navSciences: "العلوم والتخصصات",
      treeBuilderBtn: "باني الشجرة",
      newBookBtn: "كتاب جديد",
      viewSiteBtn: "عرض الموقع",
      logout: "تسجيل الخروج",
      loginTitle: "لوحة تحكم رِواق",
      loginSubtitle: "سجّل الدخول لإدارة المناهج والكتب ورفع الملفات",
      emailLabel: "البريد الإلكتروني",
      passwordLabel: "كلمة المرور",
      signingIn: "جاري التحقق...",
      signInBtn: "تسجيل الدخول",
      backToSite: "العودة إلى الموقع",
      adminFooterNote: "إدارة منصة رِواق",
      loginFailed: "تعذر تسجيل الدخول",
      serverError: "تعذر الاتصال بالسيرفر",
      dashboardTitle: "لوحة إدارة منصة رِواق",
      dashboardDesc:
        "تحكم كامل ببناء شجرة الحوزات والمستويات والمراحل بعمق غير محدود ورفع الكتب والملفات.",
      addBookBtn: "إضافة كتاب",
      statTreeNodes: "عقد الشجرة الحوزوية",
      statRoots: "الحوزات / الجذور",
      statBooks: "الكتب المنهجية",
      statPdfs: "ملفات PDF المرفوعة",
      statSciencesSupps: "العلوم / الملحقات",
      recentBooksTitle: "أحدث الكتب المضافة",
      manageAllBooks: "إدارة جميع الكتب",
      noScience: "بدون علم",
      editAndFiles: "تعديل ورفع ملفات",
      translationsTitle: "الترجمات (فارسی / English) — اختياري",
      translationsHint:
        "اترك أي حقل فارغاً ليظهر النص العربي الأصلي تلقائياً عند التبديل إلى تلك اللغة.",
      persianSection: "الفارسية (فارسی)",
      englishSection: "الإنجليزية (English)",
      studyLanguageLabel: "لغة وضع الدراسة:",
      studyLanguageHint:
        "يمكنك استيراد وضع دراسة منفصل لكل لغة (العربية، الفارسية، الإنجليزية) لنفس الكتاب دون حذف اللغات الأخرى.",
      copyPromptForLang: "نسخ برومبت الذكاء الاصطناعي",
      copiedPrompt: "تم نسخ البرومبت!",
      downloadSampleJson: "تحميل ملف JSON نموذجي",
      exportCurrentJson: "تصدير المحتوى الحالي (.json)",
      clearLanguageChapters: "مسح فصول هذه اللغة",
    },
  },

  fa: {
    brand: {
      name: "رِواق",
      tagline: "متون و دروس حوزوی",
      siteTitle: "رِواق — سامانه متون و دروس حوزوی",
      siteDescription:
        "سامانه علمی جامع متون و کتب حوزوی بر پایه درخت سطوح و علوم حوزوی همراه با حالت مطالعه، آزمون‌های تعاملی و PDF.",
    },
    nav: {
      home: "صفحه اصلی",
      tree: "سطوح و پایه‌ها",
      treeShort: "سطوح",
      sciences: "علوم و گرایش‌ها",
      sciencesShort: "علوم",
      search: "جستجو و فیلتر",
      searchShort: "جستجو",
      searchBtn: "جستجو",
      admin: "مدیریت",
      adminPanel: "پنل مدیریت",
      adminFull: "پنل مدیریت و تنظیمات",
      treeBuilder: "سازنده درخت حوزوی",
      openMenu: "باز کردن منو",
      closeMenu: "بستن منو",
      menu: "منو",
      mainNavLabel: "ناوبری اصلی",
      mobileNavLabel: "ناوبری سریع موبایل",
      language: "زبان",
      chooseLanguage: "انتخاب زبان",
      readingTheme: "پوسته مطالعه",
      switchToLight: "تغییر به حالت روز",
      switchToDark: "تغییر به حالت شب",
      lightMode: "حالت روز",
      darkMode: "حالت شب",
    },
    footer: {
      about:
        "سامانه علمی «رواق» برای گردآوری و ساماندهی متون حوزوی در قالب یک درخت منعطف منطبق بر سطوح و پایه‌های هر حوزه، همراه با مطالعه آنلاین، آزمون و PDF.",
      browse: "مرور بخش‌ها",
      treeLink: "درخت سطوح و پایه‌ها",
      sciencesLink: "علوم و گرایش‌ها",
      searchLink: "جستجوی پیشرفته",
      adminTitle: "مدیریت",
      treeBuilderLink: "سازنده درخت حوزوی",
      booksAdminLink: "مدیریت کتاب‌ها و فایل‌ها",
      dashboardLink: "پنل مدیریت",
      copyright: "سامانه رِواق برای متون و دروس حوزوی",
      motto: "سامانه درختی منعطف برای سطوح و پایه‌های حوزوی",
    },
    common: {
      viewAll: "مشاهده همه",
      browse: "مشاهده",
      oneVolume: "یک جلد",
      volumesSuffix: "جلد",
      supplementSuffix: "پیوست",
      bookSingular: "کتاب",
      booksWord: "کتاب درسی",
      booksAccusative: "کتاب درسی",
      branchSingular: "شاخه",
      branchesWord: "شاخه",
      stagesWord: "پایه",
      pageAbbr: "ص",
      pagesWord: "صفحه",
      sizeLabel: "حجم",
      all: "همه",
      open: "مشاهده",
      backHome: "بازگشت به صفحه اصلی",
      close: "بستن",
      preview: "پیش‌نمایش",
      download: "دانلود",
      telegram: "تلگرام",
      viaTelegram: "از طریق تلگرام",
      none: "بدون",
      saving: "در حال ذخیره...",
      loading: "در حال بارگذاری...",
      cancel: "انصراف",
      saveChanges: "ذخیره تغییرات",
      delete: "حذف",
      remove: "حذف",
      add: "افزودن",
      optional: "اختیاری",
    },
    home: {
      badge: "کتابخانه درسی حوزوی",
      heroTitlePrefix: "سامانه",
      heroTitleBrand: "رِواق",
      heroTitleSuffix: "برای متون و دروس حوزوی",
      heroDesc:
        "درخت درسی منعطف برای سطوح و پایه‌های حوزوی و علوم دینی، همراه با خوانش مستقیم PDF، حالت مطالعه تعاملی و آزمون‌ها.",
      searchPlaceholder: "جستجوی کتاب یا مؤلف (مثلاً: المنطق، آجرومیه، مظفر)...",
      statBooks: "کتاب درسی",
      statNodes: "سطح و پایه",
      statSciences: "علم و گرایش",
      statRoots: "حوزه‌ها / ریشه‌ها",
      quickJump: "دسترسی سریع:",
      pdfsReady: "فایل PDF آماده مطالعه فوری",
      treeTitle: "درخت متون و پایه‌های حوزوی",
      treeSubtitle: "ساختار منعطف سطوح و پایه‌های فرعی برای هر حوزه یا مسیر درسی",
      fullTree: "درخت کامل",
      emptyTreeBefore: "هنوز درختی ساخته نشده است — می‌توانید از بخش",
      emptyTreeLink: "سازنده درخت",
      exploreFullPrefix: "مشاهده کامل",
      sciencesTitle: "علوم و گرایش‌ها",
      sciencesSubtitle: "مرور مستقیم بر اساس دانش‌های حوزوی",
      featuredTitle: "متون برگزیده",
      featuredSubtitle: "مهم‌ترین کتاب‌های درسی موجود در سامانه",
      allBooks: "همه کتاب‌ها",
      adminCalloutTitle: "سازنده درخت حوزوی و مدیریت دروس",
      adminCalloutDesc:
        "کنترل کامل برای تعریف حوزه‌ها، سطوح و پایه‌های فرعی با عمق نامحدود و بارگذاری فایل‌های PDF.",
      openTreeBuilder: "ورود به سازنده درخت",
    },
    tree: {
      pageTitle: "درخت متون و پایه‌های حوزوی",
      pageSubtitle: "مرور حوزه‌ها، سطوح و پایه‌های فرعی مطابق چیدمان سامانه",
      totalNodes: "مجموع شاخه‌ها و پایه‌ها:",
      editFromAdmin: "ویرایش درخت از پنل مدیریت",
      expandBranches: "باز کردن شاخه‌ها",
      collapseBranches: "بستن شاخه‌ها",
      emptyTitle: "هنوز درخت حوزوی ایجاد نشده است",
      emptyDescBefore: "مدیر می‌تواند حوزه‌ها، سطوح و پایه‌ها را از بخش",
      breadcrumbRoot: "درخت دروس",
      subNodesTitle: "شاخه‌ها و پایه‌های زیرمجموعه",
      directBooksTitle: "متون درسی",
      emptyNodeBefore: "هنوز کتاب یا شاخه‌ای درون",
      emptyNodeAfter: "ثبت نشده است. می‌توانید از این بخش اضافه کنید:",
    },
    sciences: {
      pageTitle: "علوم و گرایش‌های حوزوی",
      pageSubtitle: "علم مورد نظر را برای مشاهده همه متون آن انتخاب کنید",
      browseBooksOf: "مشاهده کتاب‌های",
      allSciences: "همه علوم و گرایش‌ها",
      sciencePrefix: "علم",
      emptyScience: "هنوز کتابی در این علم ثبت نشده است.",
    },
    search: {
      pageTitle: "جستجو و فیلتر",
      placeholder: "جستجو در کتاب‌ها و مؤلفان (پشتیبانی از فارسی، عربی و انگلیسی)...",
      executeSearch: "اجرای جستجو",
      filterBadge: "فیلتر",
      clearFilters: "پاک کردن فیلترها",
      allNodesOption: "همه حوزه‌ها و پایه‌ها",
      allSciencesOption: "همه علوم و گرایش‌ها",
      onlyPdf: "فقط دارای فایل PDF",
      apply: "اعمال",
      resultsCountLabel: "تعداد نتایج:",
      searchForLabel: "نتایج جستجو برای:",
      noResultsTitle: "نتیجه منطبقی یافت نشد",
      noResultsDesc: "با واژه کوتاه‌تری جستجو کنید یا برخی فیلترها را بردارید.",
    },
    book: {
      authorLabel: "مؤلف:",
      investigatorLabel: "محقق / ناشر:",
      treeLocationLabel: "جایگاه کتاب در درخت حوزوی:",
      tabStudy: "حالت مطالعه و فهرست",
      tabPdf: "کتاب PDF (مطالعه و دانلود)",
      tabSupplements: "نمودارها و خلاصه‌ها",
      saveOfflineTitle: "ذخیره صفحه مطالعه و فایل‌های PDF روی دستگاه برای مطالعه آفلاین",
      savingOffline: "در حال ذخیره...",
      savedOffline: "ذخیره‌شده برای آفلاین",
      saveOffline: "ذخیره آفلاین",
      volumesHeading: "جلدهای کتاب:",
      pdfAvailable: "فایل PDF آماده مطالعه آنلاین است",
      pdfMissing: "هنوز فایل PDF برای این جلد بارگذاری نشده است",
      directDownload: "دانلود مستقیم",
      openFullscreen: "نمایش تمام‌صفحه",
      noPdfTitle: "هنوز فایل PDF برای این جلد بارگذاری نشده است",
      noPdfDesc:
        "مدیر می‌تواند فایل PDF این جلد را از پنل مدیریت بارگذاری کند تا در اینجا نمایش داده شود.",
      noVolumes: "هنوز جلدی برای این کتاب ثبت نشده است.",
      noSupplementsTitle: "هنوز نمودار یا خلاصه‌ای پیوست نشده است",
      noSupplementsDesc:
        "می‌توانید نمودارها (تصویر یا PDF)، خلاصه‌ها و حواشی را از صفحه ویرایش کتاب بارگذاری کنید.",
    },
    supplements: {
      types: {
        tree: "نمودار درختی",
        summary: "خلاصه درس",
        footnote: "حاشیه / تعلیقه",
        exam: "نمونه سؤال امتحانی",
        other: "پیوست کمکی",
      },
    },
    study: {
      emptyTitle: "محتوای «حالت مطالعه» برای این کتاب هنوز ثبت نشده است",
      emptyDesc:
        "مدیر می‌تواند فهرست، شرح مباحث و سؤالات را با یک فایل JSON از صفحه ویرایش کتاب در پنل مدیریت وارد کند.",
      fallbackNoticePrefix: "محتوای مطالعه این کتاب در حال حاضر به زبان",
      chaptersWord: "فصل",
      topicsWord: "مبحث",
      topicsShort: "مبحث",
      questionBankLabel: "بانک سؤالات:",
      questionsAccusative: "سؤال",
      questionsPlural: "سؤال",
      fullBookExamBtn: "آزمون جامع کل کتاب",
      progressLabel: "پیشرفت مطالعه شما",
      ofWord: "از",
      tocTitle: "فهرست کتاب",
      tocHint: "یک مبحث را برای مطالعه یا آزمون انتخاب کنید",
      chapterExamBtn: "آزمون جامع فصل",
      openInPdf: "نمایش در PDF",
      completed: "مطالعه شد",
      markAsRead: "علامت‌گذاری خوانده‌شده",
      originalTextLabel: "عبارت متن کتاب:",
      explanationTitle: "شرح تفصیلی مبحث",
      keyPointsTitle: "خلاصه و نکات کلیدی",
      termsTitle: "اصطلاحات و تعاریف",
      prevTopic: "مبحث قبلی",
      nextTopic: "مبحث بعدی",
      topicExamBtn: "آزمون این مبحث",
      topicExamTitlePrefix: "آزمون مبحث:",
      topicExamSubtitleSuffix: "سؤال تعاملی با تصحیح فوری و توضیح",
      chapterExamTitlePrefix: "آزمون جامع فصل:",
      chapterExamSubtitlePrefix: "پوشش‌دهنده همه مباحث این فصل",
      availableSuffix: "سؤال موجود",
      bookExamTitlePrefix: "آزمون جامع کتاب:",
      bookExamSubtitlePrefix: "آزمون کامل شامل سؤالات همه فصول و مباحث",
      sourceBookQuestion: "سؤال جامع کتاب",
      sourceChapterQuestion: "سؤال جامع فصل",
    },
    quiz: {
      types: {
        mcq: "چهارگزینه‌ای",
        true_false: "صحیح یا غلط",
        fill_blank: "جای خالی",
        short_answer: "پاسخ کوتاه دقیق",
      },
      difficulty: {
        easy: "آسان",
        medium: "متوسط",
        hard: "دقیق",
      },
      backToStudy: "بازگشت به مطالعه شرح",
      questionCount: "تعداد سؤالات:",
      yourScore: "نمره شما:",
      of: "از",
      msgExcellent: "بسیار عالی! تسلط شما بر این مبحث دقیق و کامل است.",
      msgGood: "آفرین! توضیحات زیر را برای تثبیت نکات دقیق مرور کنید.",
      msgReview: "پیشنهاد می‌شود شرح را یک بار دیگر مرور و دوباره آزمون دهید.",
      retryExam: "تکرار آزمون",
      noQuestions: "هنوز سؤالی برای این بخش ثبت نشده است.",
      correctBadge: "پاسخ صحیح",
      wrongBadge: "پاسخ نادرست",
      blankPlaceholder: "جای خالی",
      trueLabel: "صحیح",
      falseLabel: "غلط",
      shortAnswerPlaceholder: "پاسخ دقیق را بنویسید (کلمه یا عبارت)...",
      shortAnswerHint:
        "نکته: تصحیح با تطبیق دقیق واژه‌ها انجام می‌شود (اعراب و همزه نادیده گرفته می‌شود).",
      modelAnswerLabel: "پاسخ نمونه:",
      explanationLabel: "توضیح:",
      submitAnswers: "تصحیح پاسخ‌ها و نمایش نتیجه",
    },
    pwa: {
      offlineBanner: "حالت آفلاین — می‌توانید کتاب‌های ذخیره‌شده را مطالعه کنید",
      installTitle: "نصب اپلیکیشن رِواق روی دستگاه",
      installDescNative:
        "دسترسی سریع‌تر به عنوان اپلیکیشن مستقل همراه با ذخیره کتاب‌ها برای مطالعه آفلاین.",
      installDescIos:
        "برای نصب روی آیفون: دکمه اشتراک‌گذاری را بزنید و «Add to Home Screen» را انتخاب کنید.",
      installBtn: "نصب اپلیکیشن",
      iosStep: "اشتراک‌گذاری ← افزودن به صفحه اصلی",
      offlinePageTitle: "اتصال اینترنت برقرار نیست",
      offlinePageDesc:
        "این صفحه هنوز به صورت آفلاین ذخیره نشده است. می‌توانید کتاب‌هایی را که پیش‌تر ذخیره کرده‌اید مرور کنید یا پس از اتصال مجدد تلاش نمایید.",
      retry: "تلاش مجدد",
      notFoundTitle: "صفحه یافت نشد",
      notFoundDesc: "به نظر می‌رسد نشانی مورد نظر موجود نیست یا جابه‌جا شده است.",
    },
    admin: {
      panelBadge: "پنل مدیریت",
      welcome: "خوش آمدید،",
      navOverview: "نمای کلی",
      navTree: "درخت و پایه‌های حوزوی",
      navBooks: "کتاب‌ها و فایل‌ها",
      navSciences: "علوم و گرایش‌ها",
      treeBuilderBtn: "سازنده درخت",
      newBookBtn: "کتاب جدید",
      viewSiteBtn: "مشاهده سایت",
      logout: "خروج",
      loginTitle: "پنل مدیریت رِواق",
      loginSubtitle: "برای مدیریت متون، کتاب‌ها و فایل‌ها وارد شوید",
      emailLabel: "ایمیل",
      passwordLabel: "رمز عبور",
      signingIn: "در حال بررسی...",
      signInBtn: "ورود به پنل",
      backToSite: "بازگشت به سایت",
      adminFooterNote: "مدیریت سامانه رِواق",
      loginFailed: "ورود ناموفق بود",
      serverError: "خطا در ارتباط با سرور",
      dashboardTitle: "پنل مدیریت سامانه رِواق",
      dashboardDesc:
        "کنترل کامل بر ساخت درخت حوزه‌ها، سطوح و پایه‌ها با عمق نامحدود و بارگذاری کتاب‌ها و فایل‌ها.",
      addBookBtn: "افزودن کتاب",
      statTreeNodes: "گره‌های درخت حوزوی",
      statRoots: "حوزه‌ها / ریشه‌ها",
      statBooks: "کتاب‌های درسی",
      statPdfs: "فایل‌های PDF بارگذاری‌شده",
      statSciencesSupps: "علوم / پیوست‌ها",
      recentBooksTitle: "تازه‌ترین کتاب‌های افزوده‌شده",
      manageAllBooks: "مدیریت همه کتاب‌ها",
      noScience: "بدون علم",
      editAndFiles: "ویرایش و فایل‌ها",
      translationsTitle: "ترجمه‌ها (فارسی / English) — اختیاری",
      translationsHint:
        "در صورت خالی ماندن هر فیلد، متن عربی اصلی به صورت خودکار نمایش داده می‌شود.",
      persianSection: "فارسی",
      englishSection: "انگلیسی (English)",
      studyLanguageLabel: "زبان حالت مطالعه:",
      studyLanguageHint:
        "می‌توانید برای هر کتاب محتوای مطالعه جداگانه به عربی، فارسی و انگلیسی وارد کنید بدون آنکه زبان‌های دیگر حذف شوند.",
      copyPromptForLang: "کپی پرامپت هوش مصنوعی",
      copiedPrompt: "پرامپت کپی شد!",
      downloadSampleJson: "دانلود فایل JSON نمونه",
      exportCurrentJson: "خروجی JSON محتوای فعلی",
      clearLanguageChapters: "حذف فصل‌های این زبان",
    },
  },

  en: {
    brand: {
      name: "Riwaq",
      tagline: "Hawza Curricula Platform",
      siteTitle: "Riwaq — Hawza Curricula & Study Platform",
      siteDescription:
        "A comprehensive digital library for Hawza curricula organized by seminary hierarchy and sciences, featuring Study Mode, interactive quizzes, and PDFs.",
    },
    nav: {
      home: "Home",
      tree: "Curricula Tree",
      treeShort: "Curricula",
      sciences: "Sciences",
      sciencesShort: "Sciences",
      search: "Search & Filter",
      searchShort: "Search",
      searchBtn: "Search",
      admin: "Admin",
      adminPanel: "Admin Panel",
      adminFull: "Admin Dashboard",
      treeBuilder: "Curriculum Tree Builder",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      menu: "Menu",
      mainNavLabel: "Main navigation",
      mobileNavLabel: "Mobile quick navigation",
      language: "Language",
      chooseLanguage: "Select Language",
      readingTheme: "Reading theme",
      switchToLight: "Switch to light mode",
      switchToDark: "Switch to dark mode",
      lightMode: "Light mode",
      darkMode: "Dark mode",
    },
    footer: {
      about:
        "Riwaq is an academic platform organizing Hawza curricula in a flexible hierarchical tree tailored to each seminary's levels and stages, with PDF reading, Study Mode, and exams.",
      browse: "Browse",
      treeLink: "Curricula & Stages Tree",
      sciencesLink: "Sciences & Disciplines",
      searchLink: "Advanced Search",
      adminTitle: "Administration",
      treeBuilderLink: "Hawza Tree Builder",
      booksAdminLink: "Manage Books & Files",
      dashboardLink: "Admin Dashboard",
      copyright: "Riwaq Hawza Curricula Platform",
      motto: "Flexible hierarchical curricula & interactive study",
    },
    common: {
      viewAll: "View all",
      browse: "Explore",
      oneVolume: "1 volume",
      volumesSuffix: "volumes",
      supplementSuffix: "supplements",
      bookSingular: "book",
      booksWord: "books",
      booksAccusative: "books",
      branchSingular: "branch",
      branchesWord: "branches",
      stagesWord: "stages",
      pageAbbr: "p.",
      pagesWord: "pages",
      sizeLabel: "Size",
      all: "All",
      open: "Open",
      backHome: "Back to Home",
      close: "Close",
      preview: "Preview",
      download: "Download",
      telegram: "Telegram",
      viaTelegram: "Via Telegram",
      none: "None",
      saving: "Saving...",
      loading: "Loading...",
      cancel: "Cancel",
      saveChanges: "Save Changes",
      delete: "Delete",
      remove: "Remove",
      add: "Add",
      optional: "optional",
    },
    home: {
      badge: "Structured Hawza Digital Library",
      heroTitlePrefix: "",
      heroTitleBrand: "Riwaq",
      heroTitleSuffix: "Hawza Curricula & Study Platform",
      heroDesc:
        "A flexible hierarchical tree for seminary levels, stages, and Islamic sciences—complete with direct PDF reading, Study Mode, and interactive exams.",
      searchPlaceholder: "Search books or authors (e.g., Logic, Al-Tuhfa, Al-Sadr)...",
      statBooks: "Curricular Books",
      statNodes: "Tree Nodes & Stages",
      statSciences: "Sciences",
      statRoots: "Seminaries / Roots",
      quickJump: "Quick jump:",
      pdfsReady: "PDF files ready for instant reading",
      treeTitle: "Hawza Curricula & Stages Tree",
      treeSubtitle: "Flexible hierarchy of levels and sub-stages for every seminary",
      fullTree: "Full Tree",
      emptyTreeBefore: "No curriculum tree created yet — build it freely from",
      emptyTreeLink: "Tree Builder",
      exploreFullPrefix: "Explore full",
      sciencesTitle: "Sciences & Disciplines",
      sciencesSubtitle: "Browse directly by Islamic scholarly discipline",
      featuredTitle: "Featured Textbooks",
      featuredSubtitle: "Core Hawza texts available on the platform",
      allBooks: "All Books",
      adminCalloutTitle: "Hawza Tree Builder & Curriculum Management",
      adminCalloutDesc:
        "Full control to define seminaries, levels, and nested stages at any depth, upload PDFs, and import Study Mode packages.",
      openTreeBuilder: "Open Tree Builder",
    },
    tree: {
      pageTitle: "Hawza Curricula & Stages Tree",
      pageSubtitle: "Browse seminaries, levels, and stages exactly as structured",
      totalNodes: "Total branches & stages:",
      editFromAdmin: "Edit tree in Admin Panel",
      expandBranches: "Expand branches",
      collapseBranches: "Collapse branches",
      emptyTitle: "No curriculum tree created yet",
      emptyDescBefore: "Administrators can build seminaries, levels, and stages from",
      breadcrumbRoot: "Curricula Tree",
      subNodesTitle: "Sub-branches & Stages",
      directBooksTitle: "Books in",
      emptyNodeBefore: "No books or branches added inside",
      emptyNodeAfter: "yet. You can add them from",
    },
    sciences: {
      pageTitle: "Hawza Sciences & Disciplines",
      pageSubtitle: "Choose a discipline to explore all its texts across stages",
      browseBooksOf: "Browse books in",
      allSciences: "All Sciences & Disciplines",
      sciencePrefix: "",
      emptyScience: "No books have been added under this discipline yet.",
    },
    search: {
      pageTitle: "Search & Filter",
      placeholder: "Search books and authors (Arabic, Persian & English supported)...",
      executeSearch: "Run search",
      filterBadge: "Filter",
      clearFilters: "Clear filters",
      allNodesOption: "All seminaries & stages",
      allSciencesOption: "All sciences & disciplines",
      onlyPdf: "PDF available only",
      apply: "Apply",
      resultsCountLabel: "Results:",
      searchForLabel: "Search results for:",
      noResultsTitle: "No matching books found",
      noResultsDesc: "Try a shorter keyword or remove some active filters.",
    },
    book: {
      authorLabel: "Author:",
      investigatorLabel: "Editor / Publisher:",
      treeLocationLabel: "Position in Hawza Tree:",
      tabStudy: "Study Mode & Index",
      tabPdf: "Book PDF (Read & Download)",
      tabSupplements: "Diagrams & Summaries",
      saveOfflineTitle: "Save study page & PDF files to your device for offline use",
      savingOffline: "Saving...",
      savedOffline: "Saved Offline",
      saveOffline: "Save Offline",
      volumesHeading: "Book Volumes:",
      pdfAvailable: "PDF file ready for inline reading",
      pdfMissing: "No PDF uploaded for this volume yet",
      directDownload: "Direct Download",
      openFullscreen: "Open Fullscreen",
      noPdfTitle: "No PDF uploaded for this volume yet",
      noPdfDesc:
        "An administrator can upload the PDF file from the Admin Panel to enable instant inline reading here.",
      noVolumes: "No volumes added for this book yet.",
      noSupplementsTitle: "No diagrams or summaries attached yet",
      noSupplementsDesc:
        "You can upload mind-maps (images or PDF), summaries, and glosses from the book editor in Admin.",
    },
    supplements: {
      types: {
        tree: "Mind Map",
        summary: "Summary",
        footnote: "Gloss / Footnote",
        exam: "Exam Sheet",
        other: "Study Supplement",
      },
    },
    study: {
      emptyTitle: "Study Mode content has not been added for this book yet",
      emptyDesc:
        "Administrators can import the table of contents, topic explanations, and exams via a JSON file from the Admin Panel.",
      fallbackNoticePrefix: "Study Mode content is currently shown in",
      chaptersWord: "chapters",
      topicsWord: "topics",
      topicsShort: "topics",
      questionBankLabel: "Question bank:",
      questionsAccusative: "questions",
      questionsPlural: "questions",
      fullBookExamBtn: "Full Book Comprehensive Exam",
      progressLabel: "Your study progress",
      ofWord: "of",
      tocTitle: "Book Index",
      tocHint: "Select a topic to read or take a quiz",
      chapterExamBtn: "Chapter Comprehensive Exam",
      openInPdf: "Open in PDF",
      completed: "Completed",
      markAsRead: "Mark as read",
      originalTextLabel: "Original Text Excerpt:",
      explanationTitle: "Detailed Topic Explanation",
      keyPointsTitle: "Key Takeaways",
      termsTitle: "Glossary & Key Terms",
      prevTopic: "Previous Topic",
      nextTopic: "Next Topic",
      topicExamBtn: "Test yourself on this topic",
      topicExamTitlePrefix: "Topic Quiz:",
      topicExamSubtitleSuffix: "interactive questions with instant grading & explanations",
      chapterExamTitlePrefix: "Chapter Exam:",
      chapterExamSubtitlePrefix: "Covers all topics in this chapter",
      availableSuffix: "questions available",
      bookExamTitlePrefix: "Comprehensive Book Exam:",
      bookExamSubtitlePrefix: "Full exam covering all chapters and topics",
      sourceBookQuestion: "Book-wide question",
      sourceChapterQuestion: "Chapter-wide question",
    },
    quiz: {
      types: {
        mcq: "Multiple Choice",
        true_false: "True / False",
        fill_blank: "Fill in the Blank",
        short_answer: "Exact Short Answer",
      },
      difficulty: {
        easy: "Easy",
        medium: "Medium",
        hard: "Advanced",
      },
      backToStudy: "Back to Explanation",
      questionCount: "Questions:",
      yourScore: "Your Score:",
      of: "of",
      msgExcellent: "Excellent! Your mastery of this topic is accurate and thorough.",
      msgGood: "Well done! Review the explanations below to solidify key points.",
      msgReview: "Review the explanation briefly and try the quiz again.",
      retryExam: "Retake Quiz",
      noQuestions: "No questions have been added to this section yet.",
      correctBadge: "Correct",
      wrongBadge: "Incorrect",
      blankPlaceholder: "Blank",
      trueLabel: "True",
      falseLabel: "False",
      shortAnswerPlaceholder: "Type the exact model answer (word or phrase)...",
      shortAnswerHint:
        "Note: Graded by exact normalized word match (ignoring diacritics, hamza variants & casing).",
      modelAnswerLabel: "Model Answer:",
      explanationLabel: "Explanation:",
      submitAnswers: "Grade Answers & View Score",
    },
    pwa: {
      offlineBanner: "Offline Mode — you can continue studying saved books",
      installTitle: "Install Riwaq App on your device",
      installDescNative:
        "Faster standalone reading experience with one-click offline saving for books & PDFs.",
      installDescIos:
        "To install on iPhone: tap Share and choose 'Add to Home Screen'.",
      installBtn: "Install App Now",
      iosStep: "Share → Add to Home Screen",
      offlinePageTitle: "You are currently offline",
      offlinePageDesc:
        "This page hasn't been cached offline yet. You can browse previously saved books or retry once reconnected.",
      retry: "Try Again",
      notFoundTitle: "Page Not Found",
      notFoundDesc: "The link you requested is unavailable or has been moved.",
    },
    admin: {
      panelBadge: "Admin Panel",
      welcome: "Welcome,",
      navOverview: "Overview",
      navTree: "Hawza Tree & Stages",
      navBooks: "Books & Files",
      navSciences: "Sciences & Disciplines",
      treeBuilderBtn: "Tree Builder",
      newBookBtn: "New Book",
      viewSiteBtn: "View Site",
      logout: "Sign Out",
      loginTitle: "Riwaq Admin Panel",
      loginSubtitle: "Sign in to manage curricula, books, and uploaded files",
      emailLabel: "Email Address",
      passwordLabel: "Password",
      signingIn: "Verifying...",
      signInBtn: "Sign In",
      backToSite: "Back to Site",
      adminFooterNote: "Riwaq Administration",
      loginFailed: "Unable to sign in",
      serverError: "Could not reach the server",
      dashboardTitle: "Riwaq Management Dashboard",
      dashboardDesc:
        "Full control over unlimited-depth Hawza trees, curricular books, PDF uploads, and multilingual Study Mode.",
      addBookBtn: "Add Book",
      statTreeNodes: "Tree Nodes",
      statRoots: "Seminaries / Roots",
      statBooks: "Curricular Books",
      statPdfs: "Uploaded PDFs",
      statSciencesSupps: "Sciences / Supplements",
      recentBooksTitle: "Recently Added Books",
      manageAllBooks: "Manage all books",
      noScience: "No discipline",
      editAndFiles: "Edit & Files",
      translationsTitle: "Translations (Persian / English) — Optional",
      translationsHint:
        "Leave any field blank to fall back automatically to the primary Arabic text.",
      persianSection: "Persian (فارسی)",
      englishSection: "English",
      studyLanguageLabel: "Study Mode Language:",
      studyLanguageHint:
        "You can import separate Study Mode packages in Arabic, Persian, and English for the same book without overwriting other languages.",
      copyPromptForLang: "Copy AI Study Prompt",
      copiedPrompt: "Prompt Copied!",
      downloadSampleJson: "Download Sample JSON",
      exportCurrentJson: "Export Current JSON",
      clearLanguageChapters: "Clear chapters for this language",
    },
  },
} as const;

export type Dictionary = (typeof MESSAGES)["ar"];
