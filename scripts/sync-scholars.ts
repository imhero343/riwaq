import "dotenv/config";
import { eq, isNull } from "drizzle-orm";
import { db, pool } from "../src/db";
import { books, bookTeachers, scholars } from "../src/db/schema";
import { normalizeArabic } from "../src/lib/arabic";

interface ScholarSeed {
  slug: string;
  name: string;
  role: "author" | "teacher" | "both";
  title: string;
  era: string;
  hawza: string;
  bio: string;
  isFeatured?: boolean;
  sortOrder: number;
  matchBookAuthors: string[];
}

const HAWZA_SCHOLARS: ScholarSeed[] = [
  {
    slug: "al-shaheed-al-sadr",
    name: "الشهيد السيد محمد باقر الصدر",
    role: "both",
    title: "مرجع ومفكّر إسلامي ومجدد علم الأصول",
    era: "1353 – 1400 هـ",
    hawza: "النجف الأشرف",
    bio: "من أبرز مجددي الفكر الإسلامي وعلم أصول الفقه في العصر الحديث؛ وضع سلسلة «دروس في علم الأصول» (الحلقات الثلاث) التي أصبحت المنهج الأصولي المعتمد في معظم الحوزات العلمية، إضافةً إلى «فلسفتنا» و«اقتصادنا».",
    isFeatured: true,
    sortOrder: 1,
    matchBookAuthors: ["الشهيد السيد محمد باقر الصدر"],
  },
  {
    slug: "al-shaykh-al-muzaffar",
    name: "الشيخ محمد رضا المظفر",
    role: "both",
    title: "مؤسس كلية الفقه ومصلح المناهج الحوزوية",
    era: "1322 – 1383 هـ",
    hawza: "النجف الأشرف",
    bio: "فقيه وأصولي ومصلح تعليمي كبير من أعلام النجف الأشرف؛ أسس جمعية منتدى النشر وكلية الفقه، وألّف الثلاثية المنهجية الشهيرة المعتمدة في الحوزات: «المنطق»، و«أصول الفقه»، و«عقائد الإمامية».",
    isFeatured: true,
    sortOrder: 2,
    matchBookAuthors: ["الشيخ محمد رضا المظفر"],
  },
  {
    slug: "al-allama-al-tabatabai",
    name: "العلامة السيد محمد حسين الطباطبائي",
    role: "both",
    title: "فيلسوف ومفسر ومجدد الحكمة المتعالية",
    era: "1321 – 1402 هـ",
    hawza: "قم المقدسة",
    bio: "صاحب تفسير «الميزان في تفسير القرآن» ومحيي تدريس الفلسفة الإسلامية في الحوزة العلمية بقم؛ ألّف المتنين الدراسيين المعتمدين «بداية الحكمة» و«نهاية الحكمة» لتقريب الحكمة المتعالية لطلبة العلوم الدينية.",
    isFeatured: true,
    sortOrder: 3,
    matchBookAuthors: ["العلامة السيد محمد حسين الطباطبائي"],
  },
  {
    slug: "al-shaykh-al-ansari",
    name: "الشيخ مرتضى الأنصاري",
    role: "author",
    title: "خاتم الفقهاء والمجتهدين ومؤسس المدرسة الأصولية الحديثة",
    era: "1214 – 1281 هـ",
    hawza: "النجف الأشرف",
    bio: "شيخ الطائفة وزعيم الحوزة العلمية في النجف الأشرف؛ أحدث تحولاً علمياً عميقاً في الفقه الاستدلالي وأصول الفقه العملي، وكتاباه «فرائد الأصول (الرسائل)» و«المكاسب» هما قطبا مرحلة السطوح العليا.",
    isFeatured: true,
    sortOrder: 4,
    matchBookAuthors: ["الشيخ مرتضى الأنصاري"],
  },
  {
    slug: "al-allama-al-hilli",
    name: "العلامة الحسن بن يوسف الحلي",
    role: "author",
    title: "آية الله على الإطلاق وكبير فقهاء ومتكلمي الإمامية",
    era: "648 – 726 هـ",
    hawza: "الحلّة",
    bio: "من أعظم فقهاء ومتكلمي وأصوليي الإمامية؛ تتلمذ على المحقق الحلي والخواجة نصير الدين الطوسي، وخلّف آثاراً خالدة تُدرّس حتى اليوم منها «تبصرة المتعلمين»، و«كشف المراد في شرح تجريد الاعتقاد»، و«الباب الحادي عشر».",
    isFeatured: true,
    sortOrder: 5,
    matchBookAuthors: [
      "العلامة الحسن بن يوسف الحلي",
      "العلامة الحلي (على متن المحقق الطوسي)",
      "العلامة الحلي / الفاضل المقداد السيوري",
    ],
  },
  {
    slug: "al-shaheed-al-thani",
    name: "الشهيد الثاني زين الدين العاملي",
    role: "author",
    title: "فقيه ومؤلف أول كتاب مستقل في الدراية وآداب التعليم",
    era: "911 – 965 هـ",
    hawza: "جبل عامل",
    bio: "الشيخ زين الدين بن علي الجبعي العاملي، من أفذاذ فقهاء الإمامية؛ شرح «اللمعة الدمشقية» في كتابه الشهير «الروضة البهية» الذي لا يزال عمدة السطوح الفقهية، وألّف «منية المريد في أدب المفيد والمستفيد».",
    isFeatured: true,
    sortOrder: 6,
    matchBookAuthors: ["الشهيد الثاني زين الدين العاملي"],
  },
  {
    slug: "al-akhund-al-khurasani",
    name: "الآخوند محمد كاظم الخراساني",
    role: "author",
    title: "زعيم الحوزة النجفية وصاحب كفاية الأصول",
    era: "1255 – 1329 هـ",
    hawza: "النجف الأشرف",
    bio: "من أكابر أساطين الأصول والفقه في النجف الأشرف؛ تخرّج على يديه المئات من المراجع والفقهاء، وكتابه «كفاية الأصول» هو المتن الأصولي الأعلى الذي يُختم به مسار السطوح العليا.",
    isFeatured: true,
    sortOrder: 7,
    matchBookAuthors: ["الآخوند محمد كاظم الخراساني"],
  },
  {
    slug: "al-sayyid-al-khoei",
    name: "السيد أبو القاسم الخوئي",
    role: "both",
    title: "زعيم الحوزة العلمية وأستاذ الفقهاء والمجتهدين",
    era: "1317 – 1413 هـ",
    hawza: "النجف الأشرف",
    bio: "المرجع الديني الأعلى في النجف الأشرف وأحد أبرز أساتذة الفقه والأصول والرجال والتفسير في القرن الرابع عشر الهجري؛ من آثاره المنهجية «البيان في تفسير القرآن» وموسوعة «معجم رجال الحديث».",
    isFeatured: true,
    sortOrder: 8,
    matchBookAuthors: ["السيد أبو القاسم الخوئي"],
  },
  {
    slug: "al-sayyid-al-sistani",
    name: "السيد علي الحسيني السيستاني",
    role: "author",
    title: "المرجع الديني الأعلى في النجف الأشرف",
    era: "معاصر",
    hawza: "النجف الأشرف",
    bio: "المرجع الديني الأعلى للحوزة العلمية في النجف الأشرف؛ من أبرز تلامذة السيد الخوئي، وتُدرّس رسالته العملية «المسائل المنتخبة» و«منهاج الصالحين» في مقدمات الحوزة العلمية.",
    isFeatured: true,
    sortOrder: 9,
    matchBookAuthors: ["السيد علي الحسيني السيستاني"],
  },
  {
    slug: "al-shaykh-baqir-al-irawani",
    name: "الشيخ باقر الإيرواني",
    role: "both",
    title: "أستاذ السطوح العليا والبحث الخارج ومؤلف الدروس التمهيدية",
    era: "معاصر",
    hawza: "النجف الأشرف",
    bio: "من أبرز أساتذة الحوزة العلمية المعاصرين في الفقه الاستدلالي والأصول والرجال؛ تُدرّس كتبه المنهجية الميسّرة «دروس تمهيدية في الفقه الاستدلالي» و«دروس تمهيدية في القواعد الرجالية» مع شروحه الواسعة على الحلقات والكفاية والمكاسب.",
    isFeatured: true,
    sortOrder: 10,
    matchBookAuthors: ["الشيخ باقر الإيرواني"],
  },
  {
    slug: "al-muhaqqiq-al-hilli",
    name: "المحقق نجم الدين جعفر الحلي",
    role: "author",
    title: "زعيم مدرسة الحلة وصاحب شرائع الإسلام",
    era: "602 – 676 هـ",
    hawza: "الحلّة",
    bio: "أبو القاسم نجم الدين جعفر بن الحسن الهذلي، المعروف بالمحقق الحلي؛ أستاذ العلامة الحلي وصاحب «شرائع الإسلام في مسائل الحلال والحرام» الذي ظل محور الشروح والحواشي الفقهية لقرون.",
    sortOrder: 11,
    matchBookAuthors: ["المحقق نجم الدين جعفر الحلي"],
  },
  {
    slug: "al-sayyid-al-yazdi",
    name: "السيد محمد كاظم الطباطبائي اليزدي",
    role: "author",
    title: "مرجع الطائفة وصاحب العروة الوثقى",
    era: "1247 – 1337 هـ",
    hawza: "النجف الأشرف",
    bio: "من كبار مراجع النجف الأشرف في القرن الرابع عشر الهجري؛ ألّف كتابه الفقهي الجامع «العروة الوثقى» الذي أصبح المحور الأساس لدروس البحث الخارج وحواشي الفقهاء المعاصرين.",
    sortOrder: 12,
    matchBookAuthors: ["السيد محمد كاظم الطباطبائي اليزدي"],
  },
  {
    slug: "al-shaykh-hasan-al-amili",
    name: "الشيخ حسن بن الشهيد الثاني",
    role: "author",
    title: "صاحب معالم الدين وملاذ المجتهدين",
    era: "959 – 1011 هـ",
    hawza: "جبل عامل",
    bio: "أبو منصور جمال الدين الحسن بن زين الدين العاملي؛ فقيه وأصولي ومحدث كبير، وكتابه «معالم الدين (معالم الأصول)» من أشهر المتون الأصولية المعتمدة في الحوزة العلمية لقرون.",
    sortOrder: 13,
    matchBookAuthors: ["الشيخ حسن بن الشهيد الثاني"],
  },
  {
    slug: "ibn-hisham-al-ansari",
    name: "ابن هشام الأنصاري",
    role: "author",
    title: "إمام النحاة ومصنّف مغني اللبيب وقطر الندى",
    era: "708 – 761 هـ",
    hawza: "القاهرة",
    bio: "جمال الدين أبو محمد عبد الله بن يوسف بن هشام الأنصاري؛ من أعظم أئمة النحو العربي، وتُعتمد مصنفاته «شرح قطر الندى وبل الصدى» و«مغني اللبيب عن كتب الأعاريب» في مقدمات وسطوح النحو الحوزوي.",
    isFeatured: true,
    sortOrder: 14,
    matchBookAuthors: ["ابن هشام الأنصاري"],
  },
  {
    slug: "al-taftazani",
    name: "سعد الدين التفتازاني",
    role: "author",
    title: "إمام البلاغة والمنطق والكلام وصاحب مختصر المعاني",
    era: "722 – 792 هـ",
    hawza: "سمرقند وهراة",
    bio: "مسعود بن عمر التفتازاني؛ من أعلام البلاغة والمنطق وعلم الكلام، ويُعدّ شرحه «مختصر المعاني» على تلخيص المفتاح العمدةَ المقررة في تدريس علوم البلاغة الثلاثة بالحوزات العلمية.",
    sortOrder: 15,
    matchBookAuthors: ["سعد الدين التفتازاني"],
  },
  {
    slug: "al-mawla-al-naraqi",
    name: "المولى محمد مهدي النراقي",
    role: "author",
    title: "فيلسوف وفقيه ومؤلف جامع السعادات في الأخلاق",
    era: "1128 – 1209 هـ",
    hawza: "كاشان والنجف الأشرف",
    bio: "المحقق المولى محمد مهدي بن أبي ذر النراقي؛ جامع المعقول والمنقول، وموسوعته الأخلاقية «جامع السعادات» من أهم مراجع علم الأخلاق الفلسفي والعملي في الحوزات العلمية.",
    sortOrder: 16,
    matchBookAuthors: ["المولى محمد مهدي النراقي"],
  },
  {
    slug: "al-shaykh-jafar-al-subhani",
    name: "الشيخ جعفر السبحاني",
    role: "both",
    title: "مرجع ومؤرخ وعالم كلام وأصول معاصر",
    era: "معاصر",
    hawza: "قم المقدسة",
    bio: "من كبار فقهاء ومتكلمي الحوزة العلمية بقم ومؤسس مؤسسة الإمام الصادق (ع)؛ له مصنفات واسعة في الأصول والكلام والرجال، منها الكتاب الدراسي المعتمد «الموجز في أصول الفقه».",
    sortOrder: 17,
    matchBookAuthors: ["الشيخ جعفر السبحاني"],
  },
  {
    slug: "al-shaykh-al-fadli",
    name: "الشيخ عبد الهادي الفضلي",
    role: "both",
    title: "أكاديمي وعالم حوزوي ومجدد في التأليف المنهجي",
    era: "1354 – 1434 هـ",
    hawza: "النجف الأشرف والأحساء",
    bio: "علامة حوزوي وأستاذ جامعي أسهم بقوة في تحديث المقررات الحوزوية بأسلوب عصري واضح؛ من أشهر مقرراته المعتمدة «خلاصة المنطق» و«مختصر الصرف» و«أصول الحديث».",
    sortOrder: 18,
    matchBookAuthors: ["الشيخ عبد الهادي الفضلي"],
  },
  {
    slug: "al-shaykh-marifa",
    name: "الشيخ محمد هادي معرفة",
    role: "author",
    title: "باحث ومفسّر وأستاذ علوم القرآن",
    era: "1349 – 1427 هـ",
    hawza: "النجف الأشرف وقم المقدسة",
    bio: "من أبرز متخصصي علوم القرآن والتفسير في العصر الحديث؛ ألّف موسوعة «التمهيد في علوم القرآن» واختصرها لطلبة الحوزات والجامعات في مقرر «التمهيد في علوم القرآن».",
    sortOrder: 19,
    matchBookAuthors: ["الشيخ محمد هادي معرفة"],
  },
  {
    slug: "al-suyuti",
    name: "جلال الدين السيوطي",
    role: "author",
    title: "حافظ وموسوعي وشارح ألفية ابن مالك",
    era: "849 – 911 هـ",
    hawza: "القاهرة",
    bio: "عبد الرحمن بن أبي بكر السيوطي؛ من أغزر علماء الإسلام تصنيفاً في علوم اللغة والقرآن والحديث، ويُعدّ كتابه «البهجة المرضية في شرح الألفية (شرح السيوطي)» من أشهر مقررات النحو الحوزوي.",
    sortOrder: 20,
    matchBookAuthors: ["جلال الدين السيوطي"],
  },
  {
    slug: "ibn-aqil",
    name: "بهاء الدين عبد الله بن عقيل",
    role: "author",
    title: "قاضي القضاة وأشهر شراح ألفية ابن مالك",
    era: "698 – 769 هـ",
    hawza: "القاهرة",
    bio: "قاضي القضاة بهاء الدين عبد الله بن عبد الرحمن العقيلي؛ اشتُهر بشرحه الميسّر المحكم «شرح ابن عقيل على ألفية ابن مالك» الذي يُدرّس في الحوزات والجامعات منذ قرون.",
    sortOrder: 21,
    matchBookAuthors: ["بهاء الدين عبد الله بن عقيل"],
  },
  {
    slug: "muhammad-muhyi-al-din",
    name: "محمد محيي الدين عبد الحميد",
    role: "author",
    title: "محقق التراث النحوي ومؤلف التحفة السنية",
    era: "1318 – 1392 هـ",
    hawza: "الأزهر الشريف",
    bio: "من كبار علماء العربية والمحققين في القرن العشرين؛ حقق أمهات كتب النحو كمغني اللبيب وشرح ابن عقيل، وألّف «التحفة السنية بشرح المقدمة الآجرومية» المعتمد في أولى مراحل النحو.",
    sortOrder: 22,
    matchBookAuthors: ["محمد محيي الدين عبد الحميد"],
  },
  {
    slug: "al-nizam-al-nisaburi",
    name: "نظام الدين الحسن النيسابوري",
    role: "author",
    title: "مفسّر ولغوي وشارح الشافية في علم الصرف",
    era: "توفي نحو 728 هـ",
    hawza: "نيسابور",
    bio: "الحسن بن محمد القمي النيسابوري المعروف بالنظام الأعرج؛ عالم بالتفسير والرياضيات والعربية، وكتابه «شرح النظام على شافية ابن الحاجب» هو المقرر العمدة في علم الصرف الحوزوي.",
    sortOrder: 23,
    matchBookAuthors: ["نظام الدين الحسن النيسابوري"],
  },
  {
    slug: "al-sayyid-ahmad-al-hashimi",
    name: "السيد أحمد الهاشمي",
    role: "author",
    title: "أديب وبلاغي ومؤلف جواهر البلاغة",
    era: "1295 – 1362 هـ",
    hawza: "القاهرة",
    bio: "أديب ولغوي مصري بارز؛ ألّف كتاب «جواهر البلاغة في المعاني والبيان والبديع» الذي يجمع بين دقة التبويب وكثرة الشواهد والتطبيقات، ويُدرّس ضمن مقررات البلاغة الحوزوية.",
    sortOrder: 24,
    matchBookAuthors: ["السيد أحمد الهاشمي"],
  },
  {
    slug: "ali-al-jarim-wa-mustafa-amin",
    name: "علي الجارم ومصطفى أمين",
    role: "author",
    title: "رائدا تيسير النحو والبلاغة التعليمية",
    era: "القرن الرابع عشر الهجري",
    hawza: "القاهرة",
    bio: "عالمان وتربويان بارزان اشتهرا بتأليف «البلاغة الواضحة» و«النحو الواضح» بأسلوب تعليمي سلس متدرج يُعتمد كمدخل لعلوم البلاغة في المقدمات الحوزوية.",
    sortOrder: 25,
    matchBookAuthors: ["علي الجارم ومصطفى أمين"],
  },
  {
    slug: "siraj-al-din-al-ushi",
    name: "سراج الدين الأوشي",
    role: "author",
    title: "نحوي ومصنّف الهداية في النحو",
    era: "توفي نحو 575 هـ",
    hawza: "فرغانة",
    bio: "نُسب إليه مقرر «الهداية في النحو» المختصر المتداول في المقدمات الحوزوية لتدريب الطالب على أبواب النحو الأساسية والعوامل.",
    sortOrder: 26,
    matchBookAuthors: ["سراج الدين الأوشي"],
  },
];

async function syncScholars() {
  let created = 0;
  let updated = 0;
  const slugToId = new Map<string, number>();

  for (const s of HAWZA_SCHOLARS) {
    const [existing] = await db
      .select({ id: scholars.id })
      .from(scholars)
      .where(eq(scholars.slug, s.slug))
      .limit(1);

    if (existing) {
      slugToId.set(s.slug, existing.id);
      updated++;
      continue;
    }

    const [inserted] = await db
      .insert(scholars)
      .values({
        slug: s.slug,
        name: s.name,
        role: s.role,
        title: s.title,
        era: s.era,
        hawza: s.hawza,
        bio: s.bio,
        normalizedName: normalizeArabic(s.name),
        isFeatured: s.isFeatured ?? false,
        sortOrder: s.sortOrder,
      })
      .returning({ id: scholars.id });

    if (inserted) {
      slugToId.set(s.slug, inserted.id);
      created++;
    }
  }

  // Link unlinked books cleanly by matching book.author
  const authorToScholarId = new Map<string, number>();
  for (const s of HAWZA_SCHOLARS) {
    const sid = slugToId.get(s.slug);
    if (!sid) continue;
    for (const alias of s.matchBookAuthors) {
      authorToScholarId.set(normalizeArabic(alias), sid);
    }
  }

  const unlinkedBooks = await db
    .select({ id: books.id, author: books.author })
    .from(books)
    .where(isNull(books.authorScholarId));

  let booksLinked = 0;
  for (const b of unlinkedBooks) {
    const sid = authorToScholarId.get(normalizeArabic(b.author));
    if (sid) {
      await db
        .update(books)
        .set({ authorScholarId: sid })
        .where(eq(books.id, b.id));
      booksLinked++;
    }
  }

  // Link any unlinked book_teachers whose normalized name matches an existing scholar
  const allScholars = await db
    .select({ id: scholars.id, normalizedName: scholars.normalizedName, role: scholars.role })
    .from(scholars);
  const normToScholar = new Map(allScholars.map((sc) => [sc.normalizedName, sc]));

  const unlinkedTeachers = await db
    .select({ id: bookTeachers.id, name: bookTeachers.name })
    .from(bookTeachers)
    .where(isNull(bookTeachers.scholarId));

  let teachersLinked = 0;
  for (const bt of unlinkedTeachers) {
    const match = normToScholar.get(normalizeArabic(bt.name));
    if (match) {
      await db
        .update(bookTeachers)
        .set({ scholarId: match.id })
        .where(eq(bookTeachers.id, bt.id));
      if (match.role === "author") {
        await db
          .update(scholars)
          .set({ role: "both", updatedAt: new Date() })
          .where(eq(scholars.id, match.id));
      }
      teachersLinked++;
    }
  }

  console.log(
    `Scholars synced cleanly: ${created} added, ${updated} existing, ${booksLinked} books linked, ${teachersLinked} teachers linked.`
  );
}

syncScholars()
  .catch((err) => {
    console.error("Sync scholars error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
