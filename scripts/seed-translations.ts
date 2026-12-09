import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import {
  books,
  curriculumNodes,
  sciences,
  type BookTranslationMap,
  type NodeTranslationMap,
  type ScienceTranslationMap,
} from "../src/db/schema";

const SCIENCE_TRANSLATIONS: Record<string, ScienceTranslationMap> = {
  nahw: {
    fa: {
      name: "نحو",
      description: "قواعد اعراب و ساختار جمله عربی برای فهم دقیق متون شرعی.",
    },
    en: {
      name: "Arabic Syntax (Nahw)",
      description:
        "Rules of grammatical inflection and sentence structure essential for reading classical Islamic texts.",
    },
  },
  sarf: {
    fa: {
      name: "صرف",
      description: "ساختار واژگان، اشتقاق، اعلال و ابدال در زبان عربی.",
    },
    en: {
      name: "Arabic Morphology (Sarf)",
      description:
        "Word patterns, derivation, root transformations, and morphological rules.",
    },
  },
  balagha: {
    fa: {
      name: "بلاغت",
      description: "علوم معانی، بیان و بدیع برای درک ظرافت‌های قرآن و حدیث.",
    },
    en: {
      name: "Arabic Rhetoric (Balaghah)",
      description:
        "Semantics, figurative expression, and stylistic beauty in the Quran and Hadith.",
    },
  },
  mantiq: {
    fa: {
      name: "منطق",
      description: "قواعد مصون‌ساز اندیشه از خطا، تعریف، قیاس و برهان.",
    },
    en: {
      name: "Islamic Logic (Mantiq)",
      description:
        "Formal principles of sound reasoning, definition, syllogism, and demonstration.",
    },
  },
  fiqh: {
    fa: {
      name: "فقه",
      description: "شناخت و استنباط احکام فرعی شرعی از ادله تفصیلی.",
    },
    en: {
      name: "Islamic Jurisprudence (Fiqh)",
      description:
        "Deriving and studying detailed practical Islamic rulings from scriptural sources.",
    },
  },
  usul: {
    fa: {
      name: "اصول فقه",
      description: "عناصر مشترک و قواعد استنباط احکام شرعی در فرایند اجتهاد.",
    },
    en: {
      name: "Principles of Jurisprudence (Usul al-Fiqh)",
      description:
        "Methodological rules and shared principles governing legal derivation (ijtihad).",
    },
  },
  aqaid: {
    fa: {
      name: "عقاید و کلام",
      description: "اصول دین و استدلال بر معارف الهی، نبوت، امامت و معاد.",
    },
    en: {
      name: "Theology & Creed (Aqaid / Kalam)",
      description:
        "Foundational Islamic beliefs and rational proofs of Divine Unity, Prophethood, Imamate, and Resurrection.",
    },
  },
  falsafa: {
    fa: {
      name: "فلسفه اسلامی",
      description: "حکمت متعالیه و مباحث هستی‌شناسی، علیت و معرفت‌شناسی.",
    },
    en: {
      name: "Islamic Philosophy (Falsafah)",
      description:
        "Metaphysics, ontology, causality, and epistemology in the Transcendent Philosophy tradition.",
    },
  },
  tafsir: {
    fa: {
      name: "تفسیر و علوم قرآن",
      description: "روش‌های تفسیر قرآن کریم، علوم وحی و شأن نزول.",
    },
    en: {
      name: "Quranic Exegesis & Sciences",
      description:
        "Methodologies of Quranic interpretation, revelation sciences, and textual study.",
    },
  },
  "hadith-rijal": {
    fa: {
      name: "حدیث و رجال",
      description: "علم درایه، شناخت راویان، بررسی سند و نقد روایات.",
    },
    en: {
      name: "Hadith & Narrator Criticism (Rijal)",
      description:
        "Authentication of chains of transmission, narrator biographies, and hadith methodology.",
    },
  },
};

const NODE_TRANSLATIONS: Record<string, NodeTranslationMap> = {
  "hawza-najaf": {
    fa: {
      name: "حوزه علمیه نجف اشرف",
      nodeType: "حوزه / برنامه درسی",
      description:
        "ساختار درختی قابل ویرایش: سطوح حوزه نجف (مقدمات در ۴ پایه، سطوح میانی، سطوح عالی و درس خارج).",
    },
    en: {
      name: "Hawza of Najaf al-Ashraf",
      nodeType: "Seminary Track",
      description:
        "Fully customizable curriculum tree: Introductory Stages (4 years), Intermediate & Higher Sutuh, and Bahth al-Kharij.",
    },
  },
  "najaf-muqaddimat": {
    fa: {
      name: "مقدمات",
      nodeType: "سطح",
      description: "شامل ۴ پایه بنیادین در ادبیات عرب، منطق، فقه، عقاید و آغاز اصول.",
    },
    en: {
      name: "Muqaddimat (Introductory Level)",
      nodeType: "Level",
      description:
        "Four foundational stages in Arabic sciences, Logic, Fiqh, Theology, and introductory Usul.",
    },
  },
  "najaf-muqaddimat-1": {
    fa: {
      name: "پایه اول",
      nodeType: "پایه",
      description: "مبانی نحو و صرف، فقه فتوایی و عقاید امامیه.",
    },
    en: {
      name: "Stage 1",
      nodeType: "Stage",
      description:
        "Foundational Arabic grammar and morphology, practical jurisprudence, and theology.",
    },
  },
  "najaf-muqaddimat-2": {
    fa: {
      name: "پایه دوم",
      nodeType: "پایه",
      description: "منطق مظفر و نحو میانی (شرح قطر الندی).",
    },
    en: {
      name: "Stage 2",
      nodeType: "Stage",
      description: "Intermediate Arabic syntax (Qatr al-Nada) and Islamic Logic.",
    },
  },
  "najaf-muqaddimat-3": {
    fa: {
      name: "پایه سوم",
      nodeType: "پایه",
      description: "الفیه ابن مالک (شرح ابن عقیل)، بلاغت و تکمیل منطق.",
    },
    en: {
      name: "Stage 3",
      nodeType: "Stage",
      description: "Alfiyyah of Ibn Malik (Sharh Ibn Aqil) and Arabic Rhetoric.",
    },
  },
  "najaf-muqaddimat-4": {
    fa: {
      name: "پایه چهارم",
      nodeType: "پایه",
      description: "آشنایی روشمند با علم اصول فقه از طریق حلقه اول.",
    },
    en: {
      name: "Stage 4",
      nodeType: "Stage",
      description: "Methodological gateway to Usul al-Fiqh via Al-Halaqah al-Ula.",
    },
  },
  "najaf-sutuh-wusta": {
    fa: {
      name: "سطوح میانی",
      nodeType: "سطح",
      description: "فقه استدلالی (شرح لمعه)، حلقات اصول و بدایة الحکمه.",
    },
    en: {
      name: "Intermediate Sutuh",
      nodeType: "Level",
      description:
        "Analytical jurisprudence (Al-Lum'ah), intermediate Usul (Halaqat), and Islamic philosophy.",
    },
  },
  "najaf-sutuh-wusta-1": {
    fa: { name: "پایه اول سطوح میانی", nodeType: "پایه" },
    en: { name: "Intermediate Stage 1", nodeType: "Stage" },
  },
  "najaf-sutuh-wusta-2": {
    fa: { name: "پایه دوم سطوح میانی", nodeType: "پایه" },
    en: { name: "Intermediate Stage 2", nodeType: "Stage" },
  },
  "najaf-sutuh-ulya": {
    fa: {
      name: "سطوح عالی",
      nodeType: "سطح",
      description: "متون عالی پیش‌نیاز درس خارج: رسائل، مکاسب و کفایة الاصول.",
    },
    en: {
      name: "Higher Sutuh",
      nodeType: "Level",
      description:
        "Advanced texts preparing for Bahth al-Kharij: Rasa'il, Makasib, and Kifayat al-Usul.",
    },
  },
  "najaf-sutuh-ulya-1": {
    fa: { name: "پایه اول سطوح عالی", nodeType: "پایه" },
    en: { name: "Higher Stage 1", nodeType: "Stage" },
  },
  "najaf-sutuh-ulya-2": {
    fa: { name: "پایه دوم سطوح عالی", nodeType: "پایه" },
    en: { name: "Higher Stage 2", nodeType: "Stage" },
  },
  "najaf-bahth-kharij": {
    fa: {
      name: "درس خارج",
      nodeType: "سطح",
      description: "تحقیق اجتهادی پیشرفته در فقه، اصول و تفسیر.",
    },
    en: {
      name: "Bahth al-Kharij (Advanced Research)",
      nodeType: "Level",
      description:
        "Independent scholarly research in jurisprudence, Usul al-Fiqh, and Quranic exegesis.",
    },
  },
  "hawza-qom": {
    fa: {
      name: "حوزه علمیه قم مقدس",
      nodeType: "حوزه / برنامه درسی",
      description:
        "الگوی دوم برای نمایش ساختار پایه‌ها در حوزه قم با اشتراک‌گذاری کتاب‌های مشترک بدون تکرار.",
    },
    en: {
      name: "Hawza of Qom",
      nodeType: "Seminary Track",
      description:
        "Second seminary structure demonstrating custom Payah stages sharing the same books without duplication.",
    },
  },
  "qom-muqaddimat": {
    fa: { name: "مقدمات (پایه‌های ۱ تا ۳)", nodeType: "سطح" },
    en: { name: "Muqaddimat (Payah 1–3)", nodeType: "Level" },
  },
  "qom-paya-1": {
    fa: { name: "پایه اول", nodeType: "پایه" },
    en: { name: "Payah 1", nodeType: "Stage" },
  },
  "qom-paya-2": {
    fa: { name: "پایه دوم", nodeType: "پایه" },
    en: { name: "Payah 2", nodeType: "Stage" },
  },
  "qom-paya-3": {
    fa: { name: "پایه سوم", nodeType: "پایه" },
    en: { name: "Payah 3", nodeType: "Stage" },
  },
  "qom-sutuh": {
    fa: { name: "سطوح", nodeType: "سطح" },
    en: { name: "Sutuh (Intermediate & Advanced)", nodeType: "Level" },
  },
  "qom-sutuh-1": {
    fa: { name: "سطوح میانی", nodeType: "پایه" },
    en: { name: "Intermediate Sutuh", nodeType: "Stage" },
  },
  "qom-sutuh-2": {
    fa: { name: "سطوح عالی", nodeType: "پایه" },
    en: { name: "Higher Sutuh", nodeType: "Stage" },
  },
};

const BOOK_TRANSLATIONS: Record<string, BookTranslationMap> = {
  "al-tuhfa-al-saniyya": {
    fa: {
      title: "التحفة السنیة بشرح المقدمة الآجرومیة",
      author: "محمد محیی‌الدین عبدالحمید",
      description:
        "مشهورترین و روان‌ترین شرح آموزشی بر مقدمه آجرومیه در پایه‌گذاری علم نحو عربی.",
      studyOverview:
        "شرح کامل ۴۲ مبحث در ۹ فصل مطابق نسخه PDF همراه با ۱۸۸ سؤال تعاملی چهارنوعی برای تسلط کامل بر علم نحو.",
    },
    en: {
      title: "Al-Tuhfah al-Saniyyah (Commentary on al-Ajurrumiyyah)",
      author: "Muhammad Muhyi al-Din Abd al-Hamid",
      description:
        "The most widely studied, accessible commentary on al-Ajurrumiyyah for mastering foundational Arabic grammar.",
      studyOverview:
        "Complete 9-chapter, 42-topic interactive curriculum synchronized page-by-page with the PDF, with 188 four-type exam questions.",
    },
  },
  "jami-al-muqaddimat": {
    fa: {
      title: "جامع المقدمات",
      author: "مجموعه‌ای از علمای ادب",
      description:
        "مجموعه رساله‌های پایه در صرف و نحو عربی در آغاز تحصیلات حوزوی.",
    },
    en: {
      title: "Jami' al-Muqaddimat",
      author: "Classical Grammarians",
      description:
        "Essential anthology of foundational Arabic morphology and grammar treatises studied at the start of Hawza.",
    },
  },
  "sharh-qatr-al-nada": {
    fa: {
      title: "شرح قطر الندی و بل الصدی",
      author: "ابن هشام انصاری",
      description:
        "متن استوار نحو میانی که پل میان مقدمات و کتاب‌های مفصل نحوی است.",
    },
    en: {
      title: "Sharh Qatr al-Nada wa Ball al-Sada",
      author: "Ibn Hisham al-Ansari",
      description:
        "A solid intermediate Arabic syntax textbook bridging elementary grammar and advanced treatises.",
    },
  },
  "al-mantiq-al-muzaffar": {
    fa: {
      title: "المنطق",
      author: "شیخ محمدرضا مظفر",
      investigator: "مؤسسه نشر اسلامی",
      description:
        "مهم‌ترین کتاب درسی معاصر منطق حوزوی؛ شامل مباحث الفاظ، معرّف، قضایا، قیاس و صناعات خمس.",
      studyOverview:
        "جلد اول کتاب المنطق شیخ مظفر، پایه‌های معرفتی منطق، اقسام علم و مباحث الفاظ و دلالت را به صورت منظم بیان می‌کند.",
    },
    en: {
      title: "Al-Mantiq (Islamic Logic)",
      author: "Sheikh Muhammad Rida al-Muzaffar",
      investigator: "Islamic Publications Institute",
      description:
        "The definitive modern seminary textbook in Islamic Logic covering terms, definitions, propositions, syllogisms, and the Five Arts.",
      studyOverview:
        "Covers the foundational epistemology of logic, conception and assent, linguistic signification, and definition.",
    },
  },
  "aqaid-al-imamiyya": {
    fa: {
      title: "عقاید الامامیه",
      author: "شیخ محمدرضا مظفر",
      description: "بیانی روشن، مستند و روشمند از اصول اعتقادات شیعه امامیه.",
    },
    en: {
      title: "Aqaid al-Imamiyyah (Beliefs of Imami Shi'ism)",
      author: "Sheikh Muhammad Rida al-Muzaffar",
      description:
        "A clear, authoritative exposition of the core doctrinal beliefs of Twelver Shi'a Islam.",
    },
  },
  "al-masail-al-muntakhaba": {
    fa: {
      title: "المسائل المنتخبة",
      author: "آیت‌الله العظمی سید علی حسینی سیستانی",
      description:
        "متن فقهی فتوایی روان در عبادات و معاملات برای آشنایی طلاب با اصطلاحات فقهی.",
    },
    en: {
      title: "Al-Masa'il al-Muntakhabah (Selected Juristic Rulings)",
      author: "Grand Ayatollah Sayyid Ali al-Sistani",
      description:
        "Accessible legal manual of worship and transactions introducing students to core juristic terminology.",
    },
  },
  "sharh-ibn-aqil": {
    fa: {
      title: "شرح ابن عقیل بر الفیه ابن مالک",
      author: "بهاءالدین عبدالله بن عقیل",
      description: "مرحله پیشرفته نحو حوزوی شامل قواعد کامل عربی همراه با شواهد.",
    },
    en: {
      title: "Sharh Ibn Aqil on Alfiyyah of Ibn Malik",
      author: "Baha' al-Din Abd Allah ibn Aqil",
      description:
        "Upper-level Arabic grammar textbook comprehensively explaining classical syntax with poetic citations.",
    },
  },
  "mukhtasar-al-maani": {
    fa: {
      title: "مختصر المعانی",
      author: "سعدالدین تفتازانی",
      description:
        "برجسته‌ترین کتاب درسی علم بلاغت حوزوی (معانی، بیان و بدیع).",
    },
    en: {
      title: "Mukhtasar al-Ma'ani",
      author: "Sa'd al-Din al-Taftazani",
      description:
        "The premier seminary textbook on Arabic rhetoric covering semantics, figurative speech, and literary devices.",
    },
  },
  "halaqa-1-al-sadr": {
    fa: {
      title: "دروس فی علم الاصول — حلقه اول",
      author: "شهید سید محمدباقر صدر",
      description:
        "دروازه نوین و روشمند به علم اصول فقه؛ ارائه نقشه جامع ادله محرزه و اصول عملیه.",
    },
    en: {
      title: "Lessons in Islamic Jurisprudence — First Cycle (Al-Halaqah al-Ula)",
      author: "Martyr Sayyid Muhammad Baqir al-Sadr",
      description:
        "The modern systematic introduction to Usul al-Fiqh mapping probative proofs and procedural principles.",
    },
  },
  "halaqa-2-al-sadr": {
    fa: {
      title: "دروس فی علم الاصول — حلقه دوم",
      author: "شهید سید محمدباقر صدر",
      description:
        "سطح میانی سلسله دروس اصولی در مباحث الفاظ، حجج و اصول عملیه.",
    },
    en: {
      title: "Lessons in Islamic Jurisprudence — Second Cycle (Al-Halaqah al-Thaniyah)",
      author: "Martyr Sayyid Muhammad Baqir al-Sadr",
      description:
        "Intermediate tier of the Halaqat series deepening verbal implications, evidentiary proofs, and practical principles.",
    },
  },
  "halaqa-3-al-sadr": {
    fa: {
      title: "دروس فی علم الاصول — حلقه سوم",
      author: "شهید سید محمدباقر صدر",
      description:
        "سطح عمیق و تخصصی حلقات که طلبه را برای سطوح عالی آماده می‌کند.",
    },
    en: {
      title: "Lessons in Islamic Jurisprudence — Third Cycle (Al-Halaqah al-Thalithah)",
      author: "Martyr Sayyid Muhammad Baqir al-Sadr",
      description:
        "Advanced analytical volume of the Halaqat series preparing students for Higher Sutuh.",
    },
  },
  "al-rawda-al-bahiyya-al-lumaa": {
    fa: {
      title: "الروضة البهیة فی شرح اللمعة الدمشقیة",
      author: "شهید ثانی زین‌الدین عاملی",
      description:
        "متن اصلی فقه استدلالی در سطوح میانی حوزه در همه ابواب فقه.",
    },
    en: {
      title: "Al-Rawdah al-Bahiyyah (Commentary on al-Lum'ah al-Dimashqiyyah)",
      author: "Al-Shahid al-Thani (Zayn al-Din al-Amili)",
      description:
        "The classic analytical jurisprudence textbook of Intermediate Sutuh spanning all chapters of Islamic law.",
    },
  },
  "bidayat-al-hikma": {
    fa: {
      title: "بدایة الحکمة",
      author: "علامه سید محمدحسین طباطبایی",
      description:
        "مهم‌ترین کتاب درسی معاصر در فلسفه اسلامی بر پایه حکمت متعالیه.",
    },
    en: {
      title: "Bidayat al-Hikmah (The Elements of Islamic Metaphysics)",
      author: "Allamah Sayyid Muhammad Husayn Tabataba'i",
      description:
        "The most influential contemporary seminary manual of Islamic philosophy in the Sadrian tradition.",
    },
  },
  "faraid-al-usul-rasail": {
    fa: {
      title: "فرائد الاصول (رسائل)",
      author: "شیخ مرتضی انصاری",
      description:
        "ستون فقرات سطوح عالی در مباحث قطع، ظن و اصول عملیه.",
    },
    en: {
      title: "Fara'id al-Usul (Al-Rasa'il)",
      author: "Sheikh Murtada al-Ansari",
      description:
        "The cornerstone of Higher Sutuh in certainty, conjecture, and procedural principles.",
    },
  },
  "kitab-al-makasib": {
    fa: {
      title: "کتاب المکاسب",
      author: "شیخ مرتضی انصاری",
      description:
        "دائرةالمعارف فقه استدلالی سطوح عالی در مکاسب محرمه، بیع و خیارات.",
    },
    en: {
      title: "Kitab al-Makasib (Transactions & Commercial Law)",
      author: "Sheikh Murtada al-Ansari",
      description:
        "The monumental analytical jurisprudence textbook of Higher Sutuh on prohibited trades, sales, and contract options.",
    },
  },
  "kifayat-al-usul": {
    fa: {
      title: "کفایة الاصول",
      author: "آخوند محمدکاظم خراسانی",
      description:
        "خاتمه سطوح عالی در علم اصول فقه؛ ممتاز در ایجاز عبارت و ژرفای تحقیق.",
    },
    en: {
      title: "Kifayat al-Usul",
      author: "Akhund Muhammad Kazim al-Khurasani",
      description:
        "The culminating Higher Sutuh text in Usul al-Fiqh renowned for concise expression and deep juristic analysis.",
    },
  },
  "al-bayan-fi-tafsir-al-quran": {
    fa: {
      title: "البیان فی تفسیر القرآن",
      author: "آیت‌الله العظمی سید ابوالقاسم خویی",
      description:
        "مقدمه علمی و استدلالی برجسته در علوم قرآن و روش تفسیر.",
    },
    en: {
      title: "Al-Bayan fi Tafsir al-Quran (Prolegomena to the Quran)",
      author: "Grand Ayatollah Sayyid Abu al-Qasim al-Khu'i",
      description:
        "A landmark critical introduction to Quranic sciences, textual preservation, and exegetical methodology.",
    },
  },
};

function mergeLocaleMaps<T extends Record<string, string | undefined>>(
  existing: Partial<Record<"fa" | "en", T>> | null | undefined,
  seedMap: Partial<Record<"fa" | "en", T>>
): { changed: boolean; merged: Partial<Record<"fa" | "en", T>> } {
  const merged: Partial<Record<"fa" | "en", T>> = { ...(existing ?? {}) };
  let changed = false;

  for (const lang of ["fa", "en"] as const) {
    const seedLang = seedMap[lang];
    if (!seedLang) continue;
    const currentLang = { ...(merged[lang] ?? {}) } as Record<string, string | undefined>;
    for (const [k, v] of Object.entries(seedLang)) {
      if (v && !currentLang[k]?.trim()) {
        currentLang[k] = v;
        changed = true;
      }
    }
    merged[lang] = currentLang as T;
  }

  return { changed, merged };
}

async function seedTranslations() {
  let updatedSciences = 0;
  let updatedNodes = 0;
  let updatedBooks = 0;

  const allSciences = await db.select().from(sciences);
  for (const sc of allSciences) {
    const seed = SCIENCE_TRANSLATIONS[sc.slug];
    if (!seed) continue;
    const { changed, merged } = mergeLocaleMaps(sc.translations, seed);
    if (changed) {
      await db
        .update(sciences)
        .set({ translations: merged })
        .where(eq(sciences.id, sc.id));
      updatedSciences++;
    }
  }

  const allNodes = await db.select().from(curriculumNodes);
  for (const node of allNodes) {
    const seed = NODE_TRANSLATIONS[node.slug];
    if (!seed) continue;
    const { changed, merged } = mergeLocaleMaps(node.translations, seed);
    if (changed) {
      await db
        .update(curriculumNodes)
        .set({ translations: merged })
        .where(eq(curriculumNodes.id, node.id));
      updatedNodes++;
    }
  }

  const allBooks = await db.select().from(books);
  for (const b of allBooks) {
    const seed = BOOK_TRANSLATIONS[b.slug];
    if (!seed) continue;
    const { changed, merged } = mergeLocaleMaps(b.translations, seed);
    if (changed) {
      await db
        .update(books)
        .set({ translations: merged })
        .where(eq(books.id, b.id));
      updatedBooks++;
    }
  }

  console.log(
    `Multilingual translations seeded cleanly: ${updatedSciences} sciences, ${updatedNodes} tree nodes, ${updatedBooks} books updated.`
  );
}

seedTranslations()
  .catch((err) => {
    console.error("Seed translations error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
