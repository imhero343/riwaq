import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import {
  books,
  bookVolumes,
  curriculumNodes,
  nodeBooks,
  sciences,
  type BookTranslationMap,
  type NodeTranslationMap,
  type ScienceTranslationMap,
} from "../src/db/schema";
import { normalizeArabic } from "../src/lib/arabic";

interface ManifestBookEntry {
  coverUrl: string | null;
  volumes: Array<{
    volumeNumber: number;
    title: string;
    pdfUrl: string;
    pdfSizeBytes: number;
    pageCount: number;
  }>;
}

const EXTRA_SCIENCES: Array<{
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  translations: ScienceTranslationMap;
}> = [
  {
    slug: "akhlaq",
    name: "الأخلاق والآداب",
    description: "تهذيب النفس وآداب طلب العلم والسير والسلوك الحوزوي.",
    sortOrder: 11,
    translations: {
      fa: {
        name: "اخلاق و آداب",
        description: "تهذیب نفس، آداب طلبگی و سلوک علمی و معنوی.",
      },
      en: {
        name: "Islamic Ethics & Scholarly Conduct",
        description:
          "Self-purification, spiritual refinement, and classical etiquette of seeking knowledge.",
      },
    },
  },  {
    slug: "tarikh",
    name: "التاريخ والسيرة",
    description: "تاريخ الإسلام وسيرة النبي ﷺ وأهل البيت عليهم السلام.",
    sortOrder: 12,
    translations: {
      fa: {
        name: "تاریخ و سیره",
        description: "تاریخ اسلام و سیره پیامبر و اهل بیت علیهم السلام.",
      },
      en: {
        name: "History & Sira",
        description: "Islamic history and the lives of the Prophet and his Household.",
      },
    },
  },
];

const EXTRA_BOOKS: Array<{
  slug: string;
  title: string;
  author: string;
  investigator?: string;
  description: string;
  scienceSlug: string;
  isFeatured?: boolean;
  translations: BookTranslationMap;
}> = [
  {
    slug: "khulasat-al-mantiq",
    title: "خلاصة المنطق",
    author: "الشيخ عبد الهادي الفضلي",
    description:
      "مدخل ميسّر ومنظّم إلى علم المنطق يمهّد لطالب المقدمات قبل الشروع في منطق المظفر.",
    scienceSlug: "mantiq",
    translations: {
      fa: {
        title: "خلاصة المنطق",
        author: "شیخ عبدالهادی فضلی",
        description: "درآمدی روان و منظم به علم منطق برای مرحله مقدمات پیش از منطق مظفر.",
      },
      en: {
        title: "Khulasat al-Mantiq (Concise Islamic Logic)",
        author: "Sheikh Abd al-Hadi al-Fadli",
        description:
          "Clear introductory handbook in formal logic preparing seminary beginners for al-Muzaffar's Al-Mantiq.",
      },
    },
  },
  {
    slug: "al-balagha-al-wadiha",
    title: "البلاغة الواضحة",
    author: "علي الجارم ومصطفى أمين",
    description:
      "متن تأسيسي ميسّر في علوم البيان والمعاني والبديع مع أمثلة وتمرينات تطبيقية.",
    scienceSlug: "balagha",
    translations: {
      fa: {
        title: "البلاغة الواضحة",
        author: "علی الجارم و مصطفی امین",
        description: "متن آموزشی روان در علم بیان، معانی و بدیع همراه با مثال و تمرین.",
      },
      en: {
        title: "Al-Balaghah al-Wadihah (Clear Arabic Rhetoric)",
        author: "Ali al-Jarim & Mustafa Amin",
        description:
          "Accessible introductory textbook on Arabic rhetoric covering figurative speech, semantics, and literary style.",
      },
    },
  },
  {
    slug: "jawahir-al-balagha",
    title: "جواهر البلاغة في المعاني والبيان والبديع",
    author: "السيد أحمد الهاشمي",
    description:
      "مرجع منهجي متوسط جامع لقواعد البلاغة العربية وشواهدها القرآنية والأدبية.",
    scienceSlug: "balagha",
    translations: {
      fa: {
        title: "جواهر البلاغة در معانی، بیان و بدیع",
        author: "سید احمد هاشمی",
        description: "کتاب درسی جامع میانی در قواعد بلاغت عربی همراه با شواهد قرآنی و ادبی.",
      },
      en: {
        title: "Jawahir al-Balaghah (Gems of Arabic Rhetoric)",
        author: "Sayyid Ahmad al-Hashimi",
        description:
          "Comprehensive intermediate manual of Arabic rhetoric rich with Quranic and classical poetic examples.",
      },
    },
  },
  {
    slug: "al-hidaya-fi-al-nahw",
    title: "الهداية في النحو",
    author: "سراج الدين الأوشي",
    description:
      "متن نحوي حوزوي عريق يُدرّس في المقدمات ضمن رسائل جامع المقدمات.",
    scienceSlug: "nahw",
    translations: {
      fa: {
        title: "الهداية في النحو",
        author: "سراج‌الدین اوشی",
        description: "متن کهن و پرکاربرد نحو حوزوی در دوره مقدمات.",
      },
      en: {
        title: "Al-Hidayah fi al-Nahw",
        author: "Siraj al-Din al-Ushi",
        description:
          "Classic introductory seminary syntax primer traditionally studied within Jami' al-Muqaddimat.",
      },
    },
  },
  {
    slug: "al-bahja-al-mardiyya",
    title: "البهجة المرضية في شرح الألفية (السيوطي)",
    author: "جلال الدين السيوطي",
    description:
      "الشرح الحوزوي المعتمد على ألفية ابن مالك في حوزة قم المقدسة وبعض مدارس النجف.",
    scienceSlug: "nahw",
    translations: {
      fa: {
        title: "البهجة المرضية في شرح الألفية (سیوطی)",
        author: "جلال‌الدین سیوطی",
        description: "شرح حوزوی معتمد بر الفیه ابن مالک در پایه‌های مقدمات حوزه علمیه قم.",
      },
      en: {
        title: "Al-Bahjah al-Mardiyyah (Al-Suyuti on Alfiyyah)",
        author: "Jalal al-Din al-Suyuti",
        description:
          "Renowned concise commentary on Ibn Malik's Alfiyyah widely taught across Qom and Najaf.",
      },
    },
  },
  {
    slug: "mughni-al-labib",
    title: "مغني اللبيب عن كتب الأعاريب",
    author: "ابن هشام الأنصاري",
    investigator: "محمد محيي الدين عبد الحميد",
    description:
      "قمة التأليف النحوي المتقدم في معاني الحروف والجمل وأسرار الإعراب.",
    scienceSlug: "nahw",
    translations: {
      fa: {
        title: "مغنی اللبیب عن کتب الاعاریب",
        author: "ابن هشام انصاری",
        description: "اوج تألیفات پیشرفته نحو عربی در معانی حروف، جمله‌ها و ظرافت‌های اعراب.",
      },
      en: {
        title: "Mughni al-Labib 'an Kutub al-A'arib",
        author: "Ibn Hisham al-Ansari",
        description:
          "Masterwork of advanced Arabic grammar analyzing particles, clauses, and subtle syntactic principles.",
      },
    },
  },
  {
    slug: "sharh-al-nizam",
    title: "شرح النظام على شافية ابن الحاجب",
    author: "نظام الدين الحسن النيسابوري",
    description:
      "الشرح المتقدم المعتمد في علم الصرف على متن الشافية لابن الحاجب.",
    scienceSlug: "sarf",
    translations: {
      fa: {
        title: "شرح النظام بر شافیه ابن حاجب",
        author: "نظام‌الدین حسن نیشابوری",
        description: "شرح پیشرفته و معتمد علم صرف بر متن شافیه ابن حاجب.",
      },
      en: {
        title: "Sharh al-Nizam on al-Shafiyah",
        author: "Nizam al-Din al-Nisaburi",
        description:
          "Advanced classical commentary on Ibn al-Hajib's al-Shafiyah in Arabic morphology.",
      },
    },
  },
  {
    slug: "sharai-al-islam",
    title: "شرائع الإسلام في مسائل الحلال والحرام",
    author: "المحقق نجم الدين جعفر الحلي",
    description:
      "أشهر المتون الفقهية الجامعة في الفقه الإمامي؛ مقسّم إلى العبادات والعقود والإيقاعات والأحكام.",
    scienceSlug: "fiqh",
    isFeatured: true,
    translations: {
      fa: {
        title: "شرائع الاسلام فی مسائل الحلال و الحرام",
        author: "محقق حلی",
        description: "مشهورترین متن جامع فقه امامیه در چهار بخش عبادات، عقود، ایقاعات و احکام.",
      },
      en: {
        title: "Shara'i al-Islam fi Masa'il al-Halal wa al-Haram",
        author: "Al-Muhaqqiq al-Hilli",
        description:
          "Landmark foundational code of Shi'i jurisprudence organizing worship, contracts, unilateral acts, and rulings.",
      },
    },
  },
  {
    slug: "tabsirat-al-mutaallimin",
    title: "تبصرة المتعلمين في أحكام الدين",
    author: "العلامة الحسن بن يوسف الحلي",
    description:
      "متن فقهي موجز ومتين للمبتدئين يجمع أمهات المسائل الفقهية بعبارة رشيقة.",
    scienceSlug: "fiqh",
    translations: {
      fa: {
        title: "تبصرة المتعلمین فی احکام الدین",
        author: "علامه حلی",
        description: "متن فقهی موجز و استوار برای طلاب مقدمات در بیان امهات مسائل فقهی.",
      },
      en: {
        title: "Tabsirat al-Muta'allimin fi Ahkam al-Din",
        author: "Allamah al-Hilli",
        description:
          "Concise foundational juristic handbook introducing seminary students to core legal chapters.",
      },
    },
  },
  {
    slug: "durus-fiqh-istidlali-irawani",
    title: "دروس تمهيدية في الفقه الاستدلالي",
    author: "الشيخ باقر الإيرواني",
    description:
      "مدخل حديث وواضح للفقه الاستدلالي على المذهب الجعفري في العبادات والعقود والإيقاعات والأحكام.",
    scienceSlug: "fiqh",
    isFeatured: true,
    translations: {
      fa: {
        title: "دروس تمهیدیة فی الفقه الاستدلالی",
        author: "شیخ باقر ایروانی",
        description: "درآمدی نوین و روشن به فقه استدلالی در سه جلد عبادات، عقود و احکام.",
      },
      en: {
        title: "Introductory Lessons in Analytical Jurisprudence",
        author: "Sheikh Baqir al-Irawani",
        description:
          "Modern three-volume textbook introducing analytical juristic reasoning across worship, contracts, and rulings.",
      },
    },
  },
  {
    slug: "al-urwa-al-wuthqa",
    title: "العروة الوثقى",
    author: "السيد محمد كاظم الطباطبائي اليزدي",
    description:
      "المتن الفقهي المحوري لبحوث الخارج في الحوزة العلمية المعاصرة في فروع العبادات والمعاملات.",
    scienceSlug: "fiqh",
    translations: {
      fa: {
        title: "العروة الوثقی",
        author: "سید محمدکاظم طباطبایی یزدی",
        description: "متن محوری درس خارج فقه در حوزه‌های علمیه معاصر.",
      },
      en: {
        title: "Al-Urwah al-Wuthqa",
        author: "Sayyid Muhammad Kazim al-Yazdi",
        description:
          "The central advanced juristic text upon which modern Bahth al-Kharij lectures are delivered.",
      },
    },
  },
  {
    slug: "maalim-al-din-usul",
    title: "معالم الدين وملاذ المجتهدين (المعالم)",
    author: "الشيخ حسن بن الشهيد الثاني",
    description:
      "المتن الأصولي التراثي الأول الذي تدرّج عليه أجيال طلبة الحوزة في علم أصول الفقه.",
    scienceSlug: "usul",
    translations: {
      fa: {
        title: "معالم الدین و ملاذ المجتهدین (معالم الاصول)",
        author: "شیخ حسن بن شهید ثانی",
        description: "متن کهن و پایه‌ای علم اصول فقه در نظام سنتی حوزه علمیه.",
      },
      en: {
        title: "Ma'alim al-Din wa Maladh al-Mujtahidin (Al-Ma'alim)",
        author: "Sheikh Hasan ibn al-Shahid al-Thani",
        description:
          "Classic traditional introductory textbook of Usul al-Fiqh studied for centuries in the Hawza.",
      },
    },
  },
  {
    slug: "al-mujaz-fi-usul-al-fiqh",
    title: "الموجز في أصول الفقه",
    author: "الشيخ جعفر السبحاني",
    description:
      "متن أصولي معاصر مختصر ومنظّم لمرحلة التمهيد والمقدمات في علم الأصول.",
    scienceSlug: "usul",
    translations: {
      fa: {
        title: "الموجز فی اصول الفقه",
        author: "آیت‌الله جعفر سبحانی",
        description: "متن معاصر، کوتاه و منظم برای آموزش مقدماتی علم اصول فقه.",
      },
      en: {
        title: "Al-Mujaz fi Usul al-Fiqh (Concise Principles of Jurisprudence)",
        author: "Ayatollah Ja'far Subhani",
        description:
          "Clear, structured modern primer in the principles of Islamic jurisprudence.",
      },
    },
  },
  {
    slug: "usul-al-fiqh-al-muzaffar",
    title: "أصول الفقه",
    author: "الشيخ محمد رضا المظفر",
    description:
      "الكتاب المنهجي الأبرز في السطوح الوسطى بأسلوب حديث متقن يغطي مباحث الألفاظ والملازمات العقلية والحجة والأصول العملية.",
    scienceSlug: "usul",
    isFeatured: true,
    translations: {
      fa: {
        title: "اصول الفقه (شیخ مظفر)",
        author: "شیخ محمدرضا مظفر",
        description: "کتاب درسی محوری سطوح میانی در مباحث الفاظ، ملازمات عقلیه، حجت و اصول عملیه.",
      },
      en: {
        title: "Usul al-Fiqh (Principles of Jurisprudence)",
        author: "Sheikh Muhammad Rida al-Muzaffar",
        description:
          "Premier intermediate seminary textbook covering verbal proofs, rational corollaries, authority, and procedural principles.",
      },
    },
  },
  {
    slug: "al-bab-al-hadi-ashar",
    title: "الباب الحادي عشر (مع شرح النافع يوم الحشر)",
    author: "العلامة الحلي / الفاضل المقداد السيوري",
    description:
      "أشهر متن كلامي موجز في أصول الدين مع شرحه المعتمد «النافع يوم الحشر».",
    scienceSlug: "aqaid",
    translations: {
      fa: {
        title: "الباب الحادی عشر (همراه با شرح النافع یوم الحشر)",
        author: "علامه حلی / فاضل مقداد سیوری",
        description: "مشهورترین متن کلامی موجز در اصول دین همراه با شرح معتبر آن.",
      },
      en: {
        title: "Al-Bab al-Hadi Ashar (with al-Nafi' Yawm al-Hashr)",
        author: "Allamah al-Hilli & al-Fadil al-Miqdad",
        description:
          "Classic concise Shi'i theological creed accompanied by its renowned seminary commentary.",
      },
    },
  },
  {
    slug: "kashf-al-murad",
    title: "كشف المراد في شرح تجريد الاعتقاد",
    author: "العلامة الحلي (على متن المحقق الطوسي)",
    description:
      "المرجع الكلامي الاستدلالي العالي في العقائد والفلسفة الكلامية للسطوح.",
    scienceSlug: "aqaid",
    translations: {
      fa: {
        title: "کشف المراد فی شرح تجرید الاعتقاد",
        author: "علامه حلی (بر متن خواجه نصیرالدین طوسی)",
        description: "مرجع استدلالی بلندپایه علم کلام در سطوح حوزوی.",
      },
      en: {
        title: "Kashf al-Murad fi Sharh Tajrid al-I'tiqad",
        author: "Allamah al-Hilli (on al-Tusi's Tajrid)",
        description:
          "Authoritative analytical theology commentary on Nasir al-Din al-Tusi's Tajrid al-I'tiqad.",
      },
    },
  },
  {
    slug: "nihayat-al-hikma",
    title: "نهاية الحكمة",
    author: "العلامة السيد محمد حسين الطباطبائي",
    description:
      "المستوى العالي في الفلسفة الإسلامية وفق الحكمة المتعالية بعد إتمام بداية الحكمة.",
    scienceSlug: "falsafa",
    translations: {
      fa: {
        title: "نهایة الحکمه",
        author: "علامه سید محمدحسین طباطبایی",
        description: "دوره پیشرفته فلسفه اسلامی بر پایه حکمت متعالیه پس از بدایة الحکمه.",
      },
      en: {
        title: "Nihayat al-Hikmah (The Ultimate in Islamic Metaphysics)",
        author: "Allamah Sayyid Muhammad Husayn Tabataba'i",
        description:
          "Advanced seminary manual of Transcendent Philosophy following Bidayat al-Hikmah.",
      },
    },
  },
  {
    slug: "al-tamhid-fi-ulum-al-quran",
    title: "التمهيد في علوم القرآن",
    author: "الشيخ محمد هادي معرفة",
    description:
      "كتاب منهجي شامل في علوم القرآن والوحي والجمع والنسخ والمحكم والمتشابه.",
    scienceSlug: "tafsir",
    translations: {
      fa: {
        title: "التمهید فی علوم القرآن",
        author: "آیت‌الله محمدهادی معرفت",
        description: "کتاب درسی جامع در علوم قرآن، وحی، جمع قرآن، نسخ و محکم و متشابه.",
      },
      en: {
        title: "Al-Tamhid fi Ulum al-Quran (Introduction to Quranic Sciences)",
        author: "Ayatollah Muhammad Hadi Ma'rifat",
        description:
          "Comprehensive seminary handbook on Quranic sciences, revelation, compilation, and hermeneutics.",
      },
    },
  },
  {
    slug: "qawaid-rijaliyya-irawani",
    title: "دروس تمهيدية في القواعد الرجالية",
    author: "الشيخ باقر الإيرواني",
    description:
      "متن منهجي حديث يبسّط قواعد علم الرجال وتوثيق الأسانيد ونقد الرواة لطلبة السطوح.",
    scienceSlug: "hadith-rijal",
    translations: {
      fa: {
        title: "دروس تمهیدیة فی القواعد الرجالیة",
        author: "شیخ باقر ایروانی",
        description: "متن آموزشی روان در قواعد علم رجال، توثیق اسناد و شناخت راویان.",
      },
      en: {
        title: "Introductory Lessons in Rijal Methodology",
        author: "Sheikh Baqir al-Irawani",
        description:
          "Structured contemporary textbook simplifying narrator criticism and authentication of hadith chains.",
      },
    },
  },
  {
    slug: "munyat-al-murid",
    title: "منية المريد في أدب المفيد والمستفيد",
    author: "الشهيد الثاني زين الدين العاملي",
    description:
      "أشهر كتاب حوزوي في آداب المعلم والمتعلم وفضيلة العلم وشروط التحصيل الروحي والمعرفي.",
    scienceSlug: "akhlaq",
    translations: {
      fa: {
        title: "منیة المرید فی ادب المفید و المستفید",
        author: "شهید ثانی زین‌الدین عاملی",
        description: "مشهورترین کتاب حوزوی در آداب استاد و شاگرد و شرایط معنوی طلب علم.",
      },
      en: {
        title: "Munyat al-Murid (Etiquette of Teaching and Learning)",
        author: "Al-Shahid al-Thani",
        description:
          "Classic Hawza treatise on the spiritual ethics and scholarly discipline of teachers and students.",
      },
    },
  },
  {
    slug: "jami-al-saadat",
    title: "جامع السعادات",
    author: "المولى محمد مهدي النراقي",
    description:
      "موسوعة حوزوية عريقة في علم الأخلاق العملي وتزكية النفس وعلاج الرذائل وتحصيل الفضائل.",
    scienceSlug: "akhlaq",
    translations: {
      fa: {
        title: "جامع السعادات",
        author: "ملا محمدمهدی نراقی",
        description: "دائرةالمعارف ارزشمند اخلاق عملی، تزکیه نفس و درمان رذایل اخلاقی.",
      },
      en: {
        title: "Jami' al-Sa'adat (The Collector of Felicities)",
        author: "Mulla Muhammad Mahdi al-Naraqi",
        description:
          "Classic comprehensive work of Islamic practical ethics, virtue theory, and spiritual refinement.",
      },
    },
  },
  {
    slug: "shadha-al-arf",
    title: "شذا العرف في فن الصرف",
    author: "الشيخ أحمد بن محمد الحملاوي",
    description: "متن تعليمي واضح في علم الصرف: الأبنية والميزان والاشتقاق والإعلال والإبدال، يُدرس في مرحلة المقدمات.",
    scienceSlug: "sarf",
    translations: {
      fa: {
        title: "شذا العرف فی فن الصرف",
        author: "شیخ احمد بن محمد حملاوی",
        description: "متن آموزشی روشن در علم صرف: ابنیه، میزان، اشتقاق، اعلال و ابدال؛ در دوره مقدمات تدریس می‌شود.",
      },
      en: {
        title: "Shadha al-'Arf fi Fann al-Sarf",
        author: "Sheikh Ahmad al-Hamlawi",
        description: "Clear teaching text on Arabic morphology: patterns, the scale, derivation and phonological change.",
      },
    },
  },
  {
    slug: "mabadi-al-arabiyya",
    title: "مبادئ العربية في الصرف والنحو",
    author: "المعلم رشيد الشرتوني",
    description: "سلسلة متدرجة في أربعة أجزاء تبني قواعد الصرف والنحو للمبتدئ خطوة خطوة مع التمارين.",
    scienceSlug: "nahw",
    translations: {
      fa: {
        title: "مبادئ العربیة فی الصرف والنحو",
        author: "رشید شرتونی",
        description: "مجموعه‌ای چهارجلدی و تدریجی که قواعد صرف و نحو را گام‌به‌گام همراه با تمرین آموزش می‌دهد.",
      },
      en: {
        title: "Mabadi' al-'Arabiyya (Principles of Arabic)",
        author: "Rashid al-Shartuni",
        description: "Graded four-part series building Arabic morphology and syntax step by step, with exercises.",
      },
    },
  },
  {
    slug: "al-hadaiq-al-nadiyya",
    title: "الحدائق الندية في شرح الفوائد الصمدية",
    author: "السيد علي خان المدني الشيرازي",
    description: "شرح موسّع على «الصمدية» في النحو للشيخ البهائي، من كتب النحو المعتمدة في حوزة قم.",
    scienceSlug: "nahw",
    translations: {
      fa: {
        title: "الحدائق الندیة فی شرح الفوائد الصمدیة",
        author: "سید علی‌خان مدنی شیرازی",
        description: "شرح مفصل «صمدیه» شیخ بهائی در نحو؛ از کتاب‌های نحوی رایج در حوزه قم.",
      },
      en: {
        title: "Al-Hada'iq al-Nadiyya (Commentary on al-Samadiyya)",
        author: "Sayyid Ali Khan al-Madani",
        description: "Extensive commentary on Shaykh Baha'i's al-Samadiyya in Arabic grammar, taught in the Qom seminary.",
      },
    },
  },
  {
    slug: "hashiyat-mulla-abdullah",
    title: "الحاشية على تهذيب المنطق (حاشية ملا عبد الله)",
    author: "المولى عبد الله اليزدي",
    description: "أشهر حواشي «تهذيب المنطق» للتفتازاني، كتاب المنطق الكلاسيكي في الحوزات.",
    scienceSlug: "mantiq",
    translations: {
      fa: {
        title: "حاشیه ملا عبدالله بر تهذیب المنطق",
        author: "ملا عبدالله یزدی",
        description: "مشهورترین حاشیه بر «تهذیب المنطق» تفتازانی؛ کتاب کلاسیک منطق در حوزه‌ها.",
      },
      en: {
        title: "Hashiyat Mulla 'Abd Allah (on Tahdhib al-Mantiq)",
        author: "Mulla Abd Allah al-Yazdi",
        description: "The best-known gloss on al-Taftazani's Tahdhib al-Mantiq, the classic seminary logic text.",
      },
    },
  },
  {
    slug: "minhaj-al-salihin-sistani",
    title: "منهاج الصالحين",
    author: "السيد علي الحسيني السيستاني",
    description: "الرسالة العملية الجامعة للعبادات والمعاملات، وأول كتاب فقهي يدرسه الطالب في حوزة النجف.",
    scienceSlug: "fiqh",
    translations: {
      fa: {
        title: "منهاج الصالحین",
        author: "سید علی حسینی سیستانی",
        description: "رساله عملیه جامع عبادات و معاملات؛ نخستین کتاب فقهی طلبه در حوزه نجف.",
      },
      en: {
        title: "Minhaj al-Salihin",
        author: "Sayyid Ali al-Husseini al-Sistani",
        description: "Comprehensive manual of rulings on worship and transactions; the first fiqh text in the Najaf seminary.",
      },
    },
  },
  {
    slug: "al-mukhtasar-al-nafi",
    title: "المختصر النافع في فقه الإمامية",
    author: "المحقق الحلي نجم الدين جعفر بن الحسن",
    description: "مختصر المحقق الحلي لكتابه «شرائع الإسلام»، متن فقهي مركّز في أبواب الفقه كلها.",
    scienceSlug: "fiqh",
    translations: {
      fa: {
        title: "المختصر النافع فی فقه الامامیة",
        author: "محقق حلی",
        description: "خلاصه محقق حلی از «شرائع الاسلام»؛ متن فقهی فشرده در همه ابواب فقه.",
      },
      en: {
        title: "Al-Mukhtasar al-Nafi'",
        author: "Al-Muhaqqiq al-Hilli",
        description: "Al-Muhaqqiq al-Hilli's own abridgement of Shara'i' al-Islam: a concise text across all chapters of fiqh.",
      },
    },
  },
  {
    slug: "mabadi-usul-al-fiqh-fadli",
    title: "مبادئ أصول الفقه",
    author: "الدكتور الشيخ عبد الهادي الفضلي",
    description: "مدخل مبسّط إلى علم أصول الفقه للمرحلة الدراسية الأولى، قبل الحلقات وأصول المظفر.",
    scienceSlug: "usul",
    translations: {
      fa: {
        title: "مبادئ اصول الفقه",
        author: "دکتر شیخ عبدالهادی فضلی",
        description: "درآمدی ساده به علم اصول فقه برای مرحله نخست، پیش از حلقات و اصول مظفر.",
      },
      en: {
        title: "Mabadi' Usul al-Fiqh",
        author: "Dr. Sheikh Abd al-Hadi al-Fadli",
        description: "Simple first-stage introduction to legal theory, before al-Sadr's Halaqat and al-Muzaffar's Usul.",
      },
    },
  },
  {
    slug: "bidayat-al-maarif-al-ilahiyya",
    title: "بداية المعارف الإلهية في شرح عقائد الإمامية",
    author: "السيد محسن الخرازي",
    description: "شرح استدلالي على «عقائد الإمامية» للشيخ المظفر في أصول الدين الخمسة، يُدرس في حوزة قم.",
    scienceSlug: "aqaid",
    translations: {
      fa: {
        title: "بدایة المعارف الالهیة فی شرح عقائد الامامیة",
        author: "سید محسن خرازی",
        description: "شرح استدلالی «عقائد الامامیه» مظفر در اصول دین؛ متن درسی حوزه قم.",
      },
      en: {
        title: "Bidayat al-Ma'arif al-Ilahiyya",
        author: "Sayyid Muhsin al-Kharrazi",
        description: "Reasoned commentary on al-Muzaffar's 'Aqa'id al-Imamiyya covering the five roots of religion.",
      },
    },
  },
  {
    slug: "ulum-al-quran-al-hakim",
    title: "علوم القرآن",
    author: "السيد محمد باقر الحكيم",
    description: "كتاب منهجي في علوم القرآن: الوحي والنزول والقراءات والإعجاز والنسخ والمحكم والمتشابه والتفسير.",
    scienceSlug: "tafsir",
    translations: {
      fa: {
        title: "علوم القرآن",
        author: "سید محمدباقر حکیم",
        description: "کتاب درسی علوم قرآن: وحی، نزول، قرائات، اعجاز، نسخ، محکم و متشابه و تفسیر.",
      },
      en: {
        title: "'Ulum al-Qur'an (Sciences of the Qur'an)",
        author: "Sayyid Muhammad Baqir al-Hakim",
        description: "Systematic textbook on Qur'anic sciences: revelation, readings, inimitability, abrogation and exegesis.",
      },
    },
  },
  {
    slug: "muhadarat-fi-al-ilahiyat",
    title: "محاضرات في الإلهيات",
    author: "الشيخ جعفر السبحاني (تلخيص الشيخ علي الرباني الگلپايگاني)",
    description: "متن كلامي استدلالي في التوحيد والعدل والنبوة والإمامة والمعاد، يُدرس في مرحلة السطوح.",
    scienceSlug: "aqaid",
    translations: {
      fa: {
        title: "محاضرات فی الالهیات",
        author: "شیخ جعفر سبحانی (تلخیص علی ربانی گلپایگانی)",
        description: "متن کلامی استدلالی در توحید، عدل، نبوت، امامت و معاد؛ در دوره سطح تدریس می‌شود.",
      },
      en: {
        title: "Muhadarat fi al-Ilahiyat (Lectures on Theology)",
        author: "Sheikh Ja'far Subhani (abridged by Ali Rabbani Golpayegani)",
        description: "Reasoned theology textbook on divine unity, justice, prophethood, imamate and resurrection.",
      },
    },
  },
  {
    slug: "kulliyat-fi-ilm-al-rijal",
    title: "كليات في علم الرجال",
    author: "الشيخ جعفر السبحاني",
    description: "القواعد العامة لعلم الرجال: مصادره، والتوثيقات العامة والخاصة، ومنهج تقييم رواة الحديث.",
    scienceSlug: "hadith-rijal",
    translations: {
      fa: {
        title: "کلیات فی علم الرجال",
        author: "شیخ جعفر سبحانی",
        description: "قواعد کلی علم رجال: منابع، توثیقات عام و خاص و روش ارزیابی راویان.",
      },
      en: {
        title: "Kulliyat fi 'Ilm al-Rijal",
        author: "Sheikh Ja'far Subhani",
        description: "General rules of narrator criticism: sources, general and specific authentications, and method.",
      },
    },
  },
  {
    slug: "sharh-al-bidaya-fi-ilm-al-diraya",
    title: "شرح البداية في علم الدراية",
    author: "الشهيد الثاني زين الدين العاملي (ضبط السيد محمد رضا الجلالي)",
    description: "شرح الشهيد الثاني على متنه «البداية» في مصطلح الحديث وأقسامه وطرق تحمّله، يُدرس في مرحلة السطوح.",
    scienceSlug: "hadith-rijal",
    translations: {
      fa: {
        title: "شرح البدایة فی علم الدرایة",
        author: "شهید ثانی",
        description: "شرح شهید ثانی بر متن «البدایه» در اصطلاحات حدیث، اقسام آن و راه‌های تحمل حدیث.",
      },
      en: {
        title: "Sharh al-Bidaya fi 'Ilm al-Diraya",
        author: "Al-Shahid al-Thani",
        description: "Al-Shahid al-Thani's commentary on his al-Bidaya: hadith terminology, categories and transmission.",
      },
    },
  },
  {
    slug: "sharh-al-manzuma-sabzawari",
    title: "شرح المنظومة",
    author: "الحكيم الملا هادي السبزواري",
    description: "منظومة السبزواري في المنطق والحكمة مع شرحها؛ من أهم متون الفلسفة الإسلامية في السطوح العالية.",
    scienceSlug: "falsafa",
    translations: {
      fa: {
        title: "شرح منظومه",
        author: "حاج ملاهادی سبزواری",
        description: "منظومه سبزواری در منطق و حکمت همراه با شرح آن؛ از مهم‌ترین متون فلسفه در سطوح عالی.",
      },
      en: {
        title: "Sharh al-Manzuma",
        author: "Mulla Hadi Sabzawari",
        description: "Sabzawari's didactic poem on logic and philosophy with his commentary; a key upper-level text.",
      },
    },
  },
  {
    slug: "al-mutawwal-taftazani",
    title: "المطوّل في شرح تلخيص المفتاح",
    author: "سعد الدين التفتازاني",
    description: "الشرح الموسّع على «تلخيص المفتاح» في المعاني والبيان والبديع، بعد «مختصر المعاني».",
    scienceSlug: "balagha",
    translations: {
      fa: {
        title: "المطول",
        author: "سعدالدین تفتازانی",
        description: "شرح مفصل «تلخیص المفتاح» در معانی، بیان و بدیع؛ پس از «مختصر المعانی».",
      },
      en: {
        title: "Al-Mutawwal",
        author: "Sa'd al-Din al-Taftazani",
        description: "The long commentary on Talkhis al-Miftah in rhetoric, studied after Mukhtasar al-Ma'ani.",
      },
    },
  },  {
    slug: "al-wajiz-fi-tarikh-al-islam",
    title: "الوجيز في تاريخ الإسلام",
    author: "الشيخ محمود السيف (تلخيص موسوعة السيد منذر الحكيم)",
    description:
      "كتاب دراسي من مركز المصطفى العالمي يلخّص موسوعة «تاريخ الإسلام» للسيد منذر الحكيم: من الجاهلية والبعثة إلى سيرة النبي ﷺ وأهل البيت عليهم السلام.",
    scienceSlug: "tarikh",
    translations: {
      fa: {
        title: "الوجیز فی تاریخ الاسلام",
        author: "شیخ محمود السیف (خلاصه دانشنامه سید منذر حکیم)",
        description: "کتاب درسی مرکز المصطفی که دانشنامه «تاریخ اسلام» سید منذر حکیم را خلاصه می‌کند.",
      },
      en: {
        title: "Al-Wajiz fi Tarikh al-Islam (Concise Islamic History)",
        author: "Sheikh Mahmud al-Sayf (abridging Sayyid Mundhir al-Hakim)",
        description: "Al-Mustafa textbook abridging Sayyid Mundhir al-Hakim's encyclopedia of Islamic history.",
      },
    },
  },  {
    slug: "mujaz-ahkam-al-ibadat",
    title: "موجز أحكام العبادات",
    author: "الشيخ أحمد عبد الرضا الصافي",
    description: "أحكام الطهارة والصلاة والصوم والحج والزكاة والخمس والأمر بالمعروف بأسلوب دراسي مختصر، على فتاوى السيد السيستاني، للمراحل التمهيدية في الحوزة.",
    scienceSlug: "fiqh",
    translations: {
      fa: { title: "موجز احکام العبادات", author: "شیخ احمد عبدالرضا صافی", description: "احکام طهارت، نماز، روزه، حج، زکات و خمس به شیوه درسی مختصر بر اساس فتاوای آیت‌الله سیستانی، برای مراحل مقدماتی حوزه." },
      en: { title: "Mujaz Ahkam al-'Ibadat (Concise Rulings of Worship)", author: "Sheikh Ahmad Abd al-Rida al-Safi", description: "Concise study text on purity, prayer, fasting, pilgrimage, zakat and khums per Sayyid al-Sistani's rulings, for the seminary's first stages." },
    },
  },
  {
    slug: "dawrat-al-tajwid",
    title: "دورة التجويد التفاعلية",
    author: "إعداد منصة رِواق",
    description: "دورة في أحكام التلاوة برواية حفص عن عاصم: شرح مبسّط مفصّل، ودروس صوتية، وأمثلة كثيرة من القرآن الكريم، واختبار بعد كل درس.",
    scienceSlug: "tafsir",
    translations: {
      fa: { title: "دوره تعاملی تجوید", author: "تهیه‌شده در رِواق", description: "دوره احکام تلاوت به روایت حفص از عاصم، با شرح مفصل، درس‌های صوتی، مثال‌های فراوان قرآنی و آزمون." },
      en: { title: "Interactive Tajwid Course", author: "Prepared by Riwaq", description: "Recitation rules in the narration of Hafs from Asim, with detailed explanation, audio lessons, many Quranic examples and quizzes." },
    },
  },
  {
    slug: "mujaz-ahkam-al-muamalat",
    title: "موجز أحكام المعاملات",
    author: "الشيخ أحمد عبد الرضا الصافي",
    description: "أحكام العقود والإيقاعات والمعاملات بأسلوب دراسي مختصر، على فتاوى السيد السيستاني، للمراحل التمهيدية في الحوزة.",
    scienceSlug: "fiqh",
    translations: {
      fa: { title: "موجز احکام المعاملات", author: "شیخ احمد عبدالرضا صافی", description: "احکام عقود، ایقاعات و معاملات به شیوه درسی مختصر بر اساس فتاوای آیت‌الله سیستانی، برای مراحل مقدماتی حوزه." },
      en: { title: "Mujaz Ahkam al-Mu'amalat (Concise Rulings of Transactions)", author: "Sheikh Ahmad Abd al-Rida al-Safi", description: "Concise study text on contracts, unilateral acts and transactions per Sayyid al-Sistani's rulings, for the seminary's first stages." },
    },
  },
  {
    slug: "durus-fi-ilm-al-mantiq",
    title: "دروس في علم المنطق",
    author: "الدكتور جعفر الباقري",
    description:
      "أربعون درساً مختصرة في علم المنطق لطلبة المقدمات: التصورات ثم التصديقات، من مباحث الألفاظ إلى القياس والاستقراء والتمثيل.",
    scienceSlug: "mantiq",
    translations: {
      fa: {
        title: "دروس في علم المنطق",
        author: "دکتر جعفر الباقری",
        description: "چهل درس کوتاه در علم منطق برای دوره مقدمات: از مباحث الفاظ و تعریف تا قیاس، استقرا و تمثیل.",
      },
      en: {
        title: "Durus fi Ilm al-Mantiq (Lessons in Logic)",
        author: "Dr. Jaafar al-Baqiri",
        description:
          "Forty short lessons in logic for introductory seminary students, from terms and definition to syllogism, induction and analogy.",
      },
    },
  },
];

// Additional Qom Payah nodes (Payah 4–10 + Bahth Kharij) to complete Qom's full 10-year system
const QOM_EXTRA_NODES: Array<{
  /** null: a new top-level branch (e.g. another seminary or university). */
  parentSlug: string | null;
  slug: string;
  name: string;
  nodeType: string;
  description: string;
  sortOrder: number;
  translations: NodeTranslationMap;
}> = [
  {
    parentSlug: "qom-sutuh-1",
    slug: "qom-paya-4",
    name: "الباية الرابعة",
    nodeType: "مرحلة",
    description: "بداية السطوح المتوسطة: البلاغة، الألفية، وأول شرح اللمعة.",
    sortOrder: 1,
    translations: {
      fa: { name: "پایه چهارم", nodeType: "پایه", description: "آغاز سطوح میانی: بلاغت، سیوطی/ابن عقیل و آغاز شرح لمعه." },
      en: { name: "Payah 4", nodeType: "Stage", description: "Entry to Intermediate Sutuh: Rhetoric, Alfiyyah, and initial al-Lum'ah." },
    },
  },
  {
    parentSlug: "qom-sutuh-1",
    slug: "qom-paya-5",
    name: "الباية الخامسة",
    nodeType: "مرحلة",
    description: "أصول الفقه للمظفر وشرح اللمعة الدمشقية ومغني اللبيب.",
    sortOrder: 2,
    translations: {
      fa: { name: "پایه پنجم", nodeType: "پایه", description: "اصول فقه مظفر، شرح لمعه و مغنی اللبیب." },
      en: { name: "Payah 5", nodeType: "Stage", description: "Usul al-Fiqh (al-Muzaffar), Sharh al-Lum'ah, and Mughni al-Labib." },
    },
  },
  {
    parentSlug: "qom-sutuh-1",
    slug: "qom-paya-6",
    name: "الباية السادسة",
    nodeType: "مرحلة",
    description: "إتمام شرح اللمعة، أصول الفقه، وبداية الحكمة.",
    sortOrder: 3,
    translations: {
      fa: { name: "پایه ششم", nodeType: "پایه", description: "اتمام شرح لمعه، اصول فقه و بدایة الحکمه." },
      en: { name: "Payah 6", nodeType: "Stage", description: "Completion of al-Lum'ah, Usul al-Fiqh, and Bidayat al-Hikmah." },
    },
  },
  {
    parentSlug: "qom-sutuh-2",
    slug: "qom-paya-7",
    name: "الباية السابعة",
    nodeType: "مرحلة",
    description: "بداية السطوح العالية: فرائد الأصول (الرسائل) والمكاسب المحرمة.",
    sortOrder: 1,
    translations: {
      fa: { name: "پایه هفتم", nodeType: "پایه", description: "آغاز سطوح عالی: فرائد الاصول (رسائل) و مکاسب محرمه." },
      en: { name: "Payah 7", nodeType: "Stage", description: "Entry to Higher Sutuh: Fara'id al-Usul and prohibited transactions in Makasib." },
    },
  },
  {
    parentSlug: "qom-sutuh-2",
    slug: "qom-paya-8",
    name: "الباية الثامنة",
    nodeType: "مرحلة",
    description: "إتمام الرسائل، كتاب البيع من المكاسب، ونهاية الحكمة.",
    sortOrder: 2,
    translations: {
      fa: { name: "پایه هشتم", nodeType: "پایه", description: "اتمام رسائل، کتاب البیع مکاسب و نهایة الحکمه." },
      en: { name: "Payah 8", nodeType: "Stage", description: "Completion of Rasa'il, Book of Sales in Makasib, and Nihayat al-Hikmah." },
    },
  },
  {
    parentSlug: "qom-sutuh-2",
    slug: "qom-paya-9",
    name: "الباية التاسعة",
    nodeType: "مرحلة",
    description: "كفاية الأصول (القسم الأول)، كتاب الخيارات من المكاسب، وعلم الرجال.",
    sortOrder: 3,
    translations: {
      fa: { name: "پایه نهم", nodeType: "پایه", description: "کفایة الاصول (بخش اول)، خیارات مکاسب و قواعد رجالی." },
      en: { name: "Payah 9", nodeType: "Stage", description: "Kifayat al-Usul (Part 1), Options in Makasib, and Rijal methodology." },
    },
  },
  {
    parentSlug: "qom-sutuh-2",
    slug: "qom-paya-10",
    name: "الباية العاشرة",
    nodeType: "مرحلة",
    description: "إتمام كفاية الأصول والمكاسب وعلوم القرآن والتفسير تمهيداً للبحث الخارج.",
    sortOrder: 4,
    translations: {
      fa: { name: "پایه دهم", nodeType: "پایه", description: "اتمام کفایة الاصول، مکاسب و علوم قرآن در آستانه درس خارج." },
      en: { name: "Payah 10", nodeType: "Stage", description: "Culmination of Higher Sutuh: Kifayat al-Usul, Makasib, and Quranic sciences." },
    },
  },
  {
    parentSlug: "hawza-qom",
    slug: "qom-bahth-kharij",
    name: "البحث الخارج",
    nodeType: "مستوى",
    description: "التحقيق الاجتهادي العالي في الفقه (العروة الوثقى) والأصول والتفسير.",
    sortOrder: 3,
    translations: {
      fa: { name: "درس خارج", nodeType: "سطح", description: "تحقیق اجتهادی پیشرفته در فقه (العروة الوثقی)، اصول و تفسیر." },
      en: { name: "Bahth al-Kharij", nodeType: "Level", description: "Independent scholarly research in Fiqh (al-Urwah al-Wuthqa), Usul, and Tafsir." },
    },
  },
  // Al-Mustafa International University (Qom): its own track with five stages.
  {
    parentSlug: null,
    slug: "jamiat-al-mustafa",
    name: "جامعة المصطفى العالمية",
    nodeType: "حوزة / منهج",
    description: "منهج جامعة المصطفى ﷺ العالمية للدراسات الإسلامية، في خمس مراحل دراسية.",
    sortOrder: 3,
    translations: {
      fa: { name: "جامعة المصطفی العالمیة", nodeType: "حوزه / برنامه درسی", description: "برنامه درسی جامعة المصطفی العالمیة برای علوم اسلامی، در پنج مرحله." },
      en: { name: "Al-Mustafa International University", nodeType: "Seminary Track", description: "Al-Mustafa International University's Islamic studies curriculum in five stages." },
    },
  },
  {
    parentSlug: "jamiat-al-mustafa",
    slug: "mustafa-stage-1",
    name: "المرحلة الأولى",
    nodeType: "مرحلة",
    description: "",
    sortOrder: 1,
    translations: {
      fa: { name: "مرحله اول", nodeType: "مرحله", description: "" },
      en: { name: "Stage 1", nodeType: "Stage", description: "" },
    },
  },
  {
    parentSlug: "jamiat-al-mustafa",
    slug: "mustafa-stage-2",
    name: "المرحلة الثانية",
    nodeType: "مرحلة",
    description: "",
    sortOrder: 2,
    translations: {
      fa: { name: "مرحله دوم", nodeType: "مرحله", description: "" },
      en: { name: "Stage 2", nodeType: "Stage", description: "" },
    },
  },
  {
    parentSlug: "jamiat-al-mustafa",
    slug: "mustafa-stage-3",
    name: "المرحلة الثالثة",
    nodeType: "مرحلة",
    description: "",
    sortOrder: 3,
    translations: {
      fa: { name: "مرحله سوم", nodeType: "مرحله", description: "" },
      en: { name: "Stage 3", nodeType: "Stage", description: "" },
    },
  },
  {
    parentSlug: "jamiat-al-mustafa",
    slug: "mustafa-stage-4",
    name: "المرحلة الرابعة",
    nodeType: "مرحلة",
    description: "",
    sortOrder: 4,
    translations: {
      fa: { name: "مرحله چهارم", nodeType: "مرحله", description: "" },
      en: { name: "Stage 4", nodeType: "Stage", description: "" },
    },
  },
  {
    parentSlug: "jamiat-al-mustafa",
    slug: "mustafa-stage-5",
    name: "المرحلة الخامسة",
    nodeType: "مرحلة",
    description: "",
    sortOrder: 5,
    translations: {
      fa: { name: "مرحله پنجم", nodeType: "مرحله", description: "" },
      en: { name: "Stage 5", nodeType: "Stage", description: "" },
    },
  },
];

// Additional book-to-node links across Najaf and Qom trees
const EXTRA_NODE_BOOK_LINKS: Array<{ nodeSlug: string; bookSlug: string; term?: string }> = [
  // Najaf Muqaddimat
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "al-hidaya-fi-al-nahw", term: "نحو" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "khulasat-al-mantiq", term: "منطق تمهيدي" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "durus-fi-ilm-al-mantiq", term: "منطق تمهيدي" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "tabsirat-al-mutaallimin", term: "فقه" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "munyat-al-murid", term: "أخلاق وآداب" },
  { nodeSlug: "najaf-muqaddimat-2", bookSlug: "al-balagha-al-wadiha", term: "بلاغة" },
  { nodeSlug: "najaf-muqaddimat-2", bookSlug: "al-bab-al-hadi-ashar", term: "عقائد" },
  { nodeSlug: "najaf-muqaddimat-2", bookSlug: "sharai-al-islam", term: "فقه" },
  { nodeSlug: "najaf-muqaddimat-3", bookSlug: "al-bahja-al-mardiyya", term: "نحو (السيوطي)" },
  { nodeSlug: "najaf-muqaddimat-3", bookSlug: "jawahir-al-balagha", term: "بلاغة" },
  { nodeSlug: "najaf-muqaddimat-3", bookSlug: "sharh-al-nizam", term: "صرف متقدم" },
  { nodeSlug: "najaf-muqaddimat-4", bookSlug: "maalim-al-din-usul", term: "أصول (المسار التقليدي)" },
  { nodeSlug: "najaf-muqaddimat-4", bookSlug: "al-mujaz-fi-usul-al-fiqh", term: "أصول" },
  // Najaf Sutuh Wusta
  { nodeSlug: "najaf-sutuh-wusta-1", bookSlug: "durus-fiqh-istidlali-irawani", term: "فقه استدلالي" },
  { nodeSlug: "najaf-sutuh-wusta-1", bookSlug: "usul-al-fiqh-al-muzaffar", term: "أصول المظفر" },
  { nodeSlug: "najaf-sutuh-wusta-1", bookSlug: "mughni-al-labib", term: "نحو متقدم" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "kashf-al-murad", term: "كلام وعقائد" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "al-tamhid-fi-ulum-al-quran", term: "علوم قرآن" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "qawaid-rijaliyya-irawani", term: "علم الرجال" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "jami-al-saadat", term: "أخلاق" },
  // Najaf Sutuh Ulya & Bahth Kharij
  { nodeSlug: "najaf-sutuh-ulya-2", bookSlug: "nihayat-al-hikma", term: "فلسفة" },
  { nodeSlug: "najaf-bahth-kharij", bookSlug: "al-urwa-al-wuthqa", term: "فقه خارج" },
  // Qom Payah 1-10 + Kharij
  { nodeSlug: "qom-paya-1", bookSlug: "al-tuhfa-al-saniyya", term: "نحو" },
  { nodeSlug: "qom-paya-1", bookSlug: "al-hidaya-fi-al-nahw", term: "نحو" },
  { nodeSlug: "qom-paya-1", bookSlug: "khulasat-al-mantiq", term: "منطق" },
  { nodeSlug: "qom-paya-1", bookSlug: "munyat-al-murid", term: "أخلاق" },
  { nodeSlug: "qom-paya-2", bookSlug: "tabsirat-al-mutaallimin", term: "فقه" },
  { nodeSlug: "qom-paya-2", bookSlug: "al-bab-al-hadi-ashar", term: "عقائد" },
  { nodeSlug: "qom-paya-3", bookSlug: "al-bahja-al-mardiyya", term: "نحو (السيوطي)" },
  { nodeSlug: "qom-paya-3", bookSlug: "al-balagha-al-wadiha", term: "بلاغة" },
  { nodeSlug: "qom-paya-3", bookSlug: "al-mujaz-fi-usul-al-fiqh", term: "أصول" },
  { nodeSlug: "qom-paya-4", bookSlug: "jawahir-al-balagha", term: "بلاغة" },
  { nodeSlug: "qom-paya-4", bookSlug: "mukhtasar-al-maani", term: "بلاغة" },
  { nodeSlug: "qom-paya-4", bookSlug: "al-rawda-al-bahiyya-al-lumaa", term: "شرح اللمعة" },
  { nodeSlug: "qom-paya-4", bookSlug: "durus-fiqh-istidlali-irawani", term: "فقه" },
  { nodeSlug: "qom-paya-5", bookSlug: "usul-al-fiqh-al-muzaffar", term: "أصول الفقه" },
  { nodeSlug: "qom-paya-5", bookSlug: "mughni-al-labib", term: "نحو" },
  { nodeSlug: "qom-paya-5", bookSlug: "sharai-al-islam", term: "فقه" },
  { nodeSlug: "qom-paya-6", bookSlug: "halaqa-2-al-sadr", term: "أصول" },
  { nodeSlug: "qom-paya-6", bookSlug: "bidayat-al-hikma", term: "فلسفة" },
  { nodeSlug: "qom-paya-6", bookSlug: "kashf-al-murad", term: "كلام" },
  { nodeSlug: "qom-paya-7", bookSlug: "faraid-al-usul-rasail", term: "الرسائل" },
  { nodeSlug: "qom-paya-7", bookSlug: "kitab-al-makasib", term: "المكاسب" },
  { nodeSlug: "qom-paya-7", bookSlug: "halaqa-3-al-sadr", term: "أصول" },
  { nodeSlug: "qom-paya-8", bookSlug: "nihayat-al-hikma", term: "فلسفة" },
  { nodeSlug: "qom-paya-8", bookSlug: "jami-al-saadat", term: "أخلاق" },
  { nodeSlug: "qom-paya-9", bookSlug: "kifayat-al-usul", term: "كفاية الأصول" },
  { nodeSlug: "qom-paya-9", bookSlug: "qawaid-rijaliyya-irawani", term: "علم الرجال" },
  { nodeSlug: "qom-paya-10", bookSlug: "al-tamhid-fi-ulum-al-quran", term: "علوم القرآن" },
  { nodeSlug: "qom-paya-10", bookSlug: "al-bayan-fi-tafsir-al-quran", term: "تفسير" },
  { nodeSlug: "qom-bahth-kharij", bookSlug: "al-urwa-al-wuthqa", term: "فقه خارج" },
  // Added Dec 2026: commonly studied books that were missing
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "mabadi-al-arabiyya", term: "نحو وصرف" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "minhaj-al-salihin-sistani", term: "فقه (الرسالة العملية)" },
  { nodeSlug: "najaf-muqaddimat-2", bookSlug: "shadha-al-arf", term: "صرف" },
  { nodeSlug: "najaf-muqaddimat-2", bookSlug: "hashiyat-mulla-abdullah", term: "منطق" },
  { nodeSlug: "najaf-muqaddimat-2", bookSlug: "al-mukhtasar-al-nafi", term: "فقه" },
  { nodeSlug: "najaf-muqaddimat-4", bookSlug: "mabadi-usul-al-fiqh-fadli", term: "أصول تمهيدي" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "ulum-al-quran-al-hakim", term: "علوم قرآن" },
  { nodeSlug: "qom-paya-1", bookSlug: "mabadi-al-arabiyya", term: "نحو وصرف" },
  { nodeSlug: "qom-paya-2", bookSlug: "al-hadaiq-al-nadiyya", term: "نحو (الصمدية)" },
  { nodeSlug: "qom-paya-2", bookSlug: "hashiyat-mulla-abdullah", term: "منطق" },
  { nodeSlug: "qom-paya-3", bookSlug: "bidayat-al-maarif-al-ilahiyya", term: "عقائد" },
  { nodeSlug: "qom-paya-3", bookSlug: "al-mukhtasar-al-nafi", term: "فقه" },
  { nodeSlug: "qom-paya-10", bookSlug: "ulum-al-quran-al-hakim", term: "علوم القرآن" },
  { nodeSlug: "najaf-sutuh-wusta-1", bookSlug: "muhadarat-fi-al-ilahiyat", term: "كلام" },
  { nodeSlug: "najaf-sutuh-wusta-1", bookSlug: "al-mutawwal-taftazani", term: "بلاغة متقدمة" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "kulliyat-fi-ilm-al-rijal", term: "علم الرجال" },
  { nodeSlug: "najaf-sutuh-wusta-2", bookSlug: "sharh-al-bidaya-fi-ilm-al-diraya", term: "دراية الحديث" },
  { nodeSlug: "najaf-sutuh-ulya-1", bookSlug: "sharh-al-manzuma-sabzawari", term: "فلسفة" },
  { nodeSlug: "qom-paya-5", bookSlug: "muhadarat-fi-al-ilahiyat", term: "كلام" },
  { nodeSlug: "qom-paya-6", bookSlug: "al-mutawwal-taftazani", term: "بلاغة" },
  { nodeSlug: "qom-paya-8", bookSlug: "sharh-al-manzuma-sabzawari", term: "فلسفة" },
  { nodeSlug: "qom-paya-8", bookSlug: "sharh-al-bidaya-fi-ilm-al-diraya", term: "دراية الحديث" },
  { nodeSlug: "qom-paya-9", bookSlug: "kulliyat-fi-ilm-al-rijal", term: "علم الرجال" },  // Al-Mustafa International University
  { nodeSlug: "mustafa-stage-1", bookSlug: "al-wajiz-fi-tarikh-al-islam", term: "تاريخ الإسلام" },  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "mujaz-ahkam-al-ibadat", term: "فقه (العبادات)" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "mujaz-ahkam-al-muamalat", term: "فقه (المعاملات)" },
  { nodeSlug: "najaf-muqaddimat-1", bookSlug: "dawrat-al-tajwid", term: "تجويد" },
];

async function syncCatalog() {
  // 1. Upsert extra sciences (e.g. akhlaq)
  for (const sc of EXTRA_SCIENCES) {
    await db
      .insert(sciences)
      .values(sc)
      .onConflictDoNothing({ target: sciences.slug });
  }
  const allSciences = await db.select().from(sciences);
  const scienceIdBySlug = new Map(allSciences.map((s) => [s.slug, s.id]));

  // 2. Insert all new canonical books idempotently
  let booksInserted = 0;
  for (const b of EXTRA_BOOKS) {
    const existing = await db
      .select({ id: books.id })
      .from(books)
      .where(eq(books.slug, b.slug))
      .limit(1);
    if (existing.length === 0) {
      await db.insert(books).values({
        slug: b.slug,
        title: b.title,
        author: b.author,
        investigator: b.investigator ?? null,
        description: b.description,
        scienceId: scienceIdBySlug.get(b.scienceSlug) ?? null,
        translations: b.translations,
        normalizedTitle: normalizeArabic(b.title),
        normalizedAuthor: normalizeArabic(b.author),
        isPublished: true,
        isFeatured: Boolean(b.isFeatured),
      });
      booksInserted++;
    }
  }

  // 3. Complete Qom Payah 4–10 & Bahth Kharij nodes idempotently
  const initialNodes = await db.select().from(curriculumNodes);
  const nodeIdBySlug = new Map(initialNodes.map((n) => [n.slug, n.id]));
  let nodesInserted = 0;
  for (const n of QOM_EXTRA_NODES) {
    if (nodeIdBySlug.has(n.slug)) continue;
    const parentId = n.parentSlug === null ? null : nodeIdBySlug.get(n.parentSlug);
    if (parentId === undefined) continue;
    const [inserted] = await db
      .insert(curriculumNodes)
      .values({
        parentId,
        slug: n.slug,
        name: n.name,
        nodeType: n.nodeType,
        description: n.description,
        translations: n.translations,
        sortOrder: n.sortOrder,
      })
      .returning({ id: curriculumNodes.id });
    nodeIdBySlug.set(n.slug, inserted.id);
    nodesInserted++;
  }

  // 4. Link books to their Najaf & Qom stages idempotently
  const allBooks = await db.select().from(books);
  const bookBySlug = new Map(allBooks.map((b) => [b.slug, b]));
  for (const lnk of EXTRA_NODE_BOOK_LINKS) {
    const nodeId = nodeIdBySlug.get(lnk.nodeSlug);
    const book = bookBySlug.get(lnk.bookSlug);
    if (!nodeId || !book) continue;
    await db
      .insert(nodeBooks)
      .values({
        nodeId,
        bookId: book.id,
        term: lnk.term ?? null,
        sortOrder: 50,
      })
      .onConflictDoNothing();
  }

  // 5. Sync real verified PDFs & covers from data/hawza-pdf-manifest.json
  const manifestPath = path.resolve(process.cwd(), "data/hawza-pdf-manifest.json");
  let manifest: Record<string, ManifestBookEntry> = {};
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  } catch {
    console.log("No hawza-pdf-manifest.json yet — skipping PDF volume sync.");
    return;
  }

  let coversUpdated = 0;
  let booksWithPdfsUpdated = 0;

  for (const [slug, entry] of Object.entries(manifest)) {
    if (slug === "al-tuhfa-al-saniyya") continue; // Preserve bundled Al-Tuhfa untouched
    const book = bookBySlug.get(slug);
    if (!book) continue;

    // Update cover if missing or not yet pointing to a real uploaded cover
    if (entry.coverUrl && !book.coverPath) {
      await db
        .update(books)
        .set({ coverPath: entry.coverUrl, updatedAt: new Date() })
        .where(eq(books.id, book.id));
      coversUpdated++;
    }

    // Check existing volumes: replace ONLY if none point to vercel-blob yet
    // (preserves any custom admin uploads while upgrading empty or sample placeholder volumes)
    const existingVols = await db
      .select()
      .from(bookVolumes)
      .where(eq(bookVolumes.bookId, book.id));

    const alreadyHasRealBlobPdfs = existingVols.some(
      (v) => v.storageProvider === "vercel-blob" && Boolean(v.pdfPath)
    );
    const hasCustomAdminUpload = existingVols.some(
      (v) =>
        Boolean(v.pdfPath) &&
        !v.pdfPath!.includes("/sample-") &&
        v.storageProvider !== "vercel-blob"
    );

    if (!alreadyHasRealBlobPdfs && !hasCustomAdminUpload && entry.volumes.length > 0) {
      await db.delete(bookVolumes).where(eq(bookVolumes.bookId, book.id));
      for (let i = 0; i < entry.volumes.length; i++) {
        const v = entry.volumes[i];
        await db.insert(bookVolumes).values({
          bookId: book.id,
          volumeNumber: v.volumeNumber,
          title: v.title,
          pdfPath: v.pdfUrl,
          pdfSizeBytes: v.pdfSizeBytes,
          pageCount: v.pageCount,
          storageProvider: "vercel-blob",
          sortOrder: i + 1,
        });
      }
      booksWithPdfsUpdated++;
    }
  }

  // 6. Repaired re-uploads ("…-r2.pdf", same pages with a rebuilt index so the reader can fetch
  // single pages): move volumes still on the original file over to the repaired one. Volumes an
  // admin replaced with another file are left alone.
  let volumesRepointed = 0;
  for (const entry of Object.values(manifest)) {
    for (const v of entry.volumes) {
      if (!v.pdfUrl.endsWith("-r2.pdf")) continue;
      const original = v.pdfUrl.replace(/-r2\.pdf$/, ".pdf");
      const updated = await db
        .update(bookVolumes)
        .set({ pdfPath: v.pdfUrl, pdfSizeBytes: v.pdfSizeBytes })
        .where(eq(bookVolumes.pdfPath, original))
        .returning({ id: bookVolumes.id });
      volumesRepointed += updated.length;
    }
  }
  if (volumesRepointed) console.log(`Repointed ${volumesRepointed} volumes to repaired PDFs.`);

  // Also ensure any existing volume pointing to sample placeholders is gone if updated
  const finalBooksCount = (await db.select({ id: books.id }).from(books)).length;
  console.log(
    `Catalog synced cleanly: +${booksInserted} new books (total ${finalBooksCount}), +${nodesInserted} Qom tree nodes, ${coversUpdated} covers, ${booksWithPdfsUpdated} books upgraded with verified Vercel Blob PDFs.`
  );
}

syncCatalog()
  .catch((err) => {
    console.error("Sync catalog error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
