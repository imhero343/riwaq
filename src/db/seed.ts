import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { eq, sql } from "drizzle-orm";
import { db, pool } from "./index";
import {
  users,
  curriculumNodes,
  sciences,
  books,
  nodeBooks,
  bookVolumes,
  supplements,
  studyChapters,
} from "./schema";
import { hashPassword, verifyPassword } from "../lib/auth";
import { normalizeArabic } from "../lib/arabic";
import {
  parseRiwaqStudyJson,
  SAMPLE_MANTIQ_STUDY_PACKAGE,
} from "../lib/study-schema";
import { importStudyPackageToBook } from "../lib/study-import";

function buildSamplePdfBuffer(titleAscii: string, subtitleAscii: string): Buffer {
  const esc = (s: string) => s.replace(/([()\\])/g, "\\$1");
  const contentStream = [
    "BT",
    "/F1 26 Tf",
    "72 720 Td",
    `(${esc("Riwaq Hawza Library - Sample PDF")}) Tj`,
    "0 -42 Td",
    "/F1 18 Tf",
    `(${esc(titleAscii)}) Tj`,
    "0 -28 Td",
    "/F1 13 Tf",
    `(${esc(subtitleAscii)}) Tj`,
    "0 -48 Td",
    `(${esc("This is a local preview PDF seeded by Riwaq.")}) Tj`,
    "0 -22 Td",
    `(${esc("Upload your real Arabic Hawza PDFs anytime from /admin/books.")}) Tj`,
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "utf8")} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

function buildSampleMindMapSvg(): Buffer {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 540" direction="rtl">
  <rect width="900" height="540" rx="28" fill="#F9F9F9"/>
  <rect x="24" y="24" width="852" height="492" rx="22" fill="#FFFFFF" stroke="#E5E5E5" stroke-width="2"/>
  <rect x="290" y="54" width="320" height="68" rx="18" fill="#0A1F3E"/>
  <text x="450" y="96" text-anchor="middle" fill="#FFFFFF" font-family="Tahoma, sans-serif" font-size="24" font-weight="bold">تشجير أقسام العلم الحضوري والحصولي</text>
  <line x1="450" y1="122" x2="450" y2="170" stroke="#B5A073" stroke-width="3"/>
  <line x1="220" y1="170" x2="680" y2="170" stroke="#B5A073" stroke-width="3"/>
  <line x1="220" y1="170" x2="220" y2="210" stroke="#B5A073" stroke-width="3"/>
  <line x1="680" y1="170" x2="680" y2="210" stroke="#B5A073" stroke-width="3"/>
  <rect x="90" y="210" width="260" height="62" rx="16" fill="#B5A073"/>
  <text x="220" y="248" text-anchor="middle" fill="#FFFFFF" font-family="Tahoma, sans-serif" font-size="21" font-weight="bold">العلم الحصولي (التصور والتصديق)</text>
  <rect x="550" y="210" width="260" height="62" rx="16" fill="#B5A073"/>
  <text x="680" y="248" text-anchor="middle" fill="#FFFFFF" font-family="Tahoma, sans-serif" font-size="21" font-weight="bold">العلم الحضوري (حضور المعلوم)</text>
  <line x1="220" y1="272" x2="220" y2="320" stroke="#B5A073" stroke-width="2.5"/>
  <line x1="120" y1="320" x2="320" y2="320" stroke="#B5A073" stroke-width="2.5"/>
  <line x1="120" y1="320" x2="120" y2="358" stroke="#B5A073" stroke-width="2.5"/>
  <line x1="320" y1="320" x2="320" y2="358" stroke="#B5A073" stroke-width="2.5"/>
  <rect x="48" y="358" width="144" height="84" rx="14" fill="#F5F1E6" stroke="#B5A073" stroke-width="2"/>
  <text x="120" y="395" text-anchor="middle" fill="#1F1F22" font-family="Tahoma, sans-serif" font-size="18" font-weight="bold">التصديق</text>
  <text x="120" y="424" text-anchor="middle" fill="#686870" font-family="Tahoma, sans-serif" font-size="14">إدراك مع حكم وإذعان</text>
  <rect x="248" y="358" width="144" height="84" rx="14" fill="#F5F1E6" stroke="#B5A073" stroke-width="2"/>
  <text x="320" y="395" text-anchor="middle" fill="#1F1F22" font-family="Tahoma, sans-serif" font-size="18" font-weight="bold">التصور</text>
  <text x="320" y="424" text-anchor="middle" fill="#686870" font-family="Tahoma, sans-serif" font-size="14">إدراك ساذج بلا حكم</text>
  <rect x="540" y="340" width="280" height="102" rx="14" fill="#F5F1E6" stroke="#B5A073" stroke-width="2"/>
  <text x="680" y="382" text-anchor="middle" fill="#1F1F22" font-family="Tahoma, sans-serif" font-size="17" font-weight="bold">أمثلة العلم الحضوري</text>
  <text x="680" y="416" text-anchor="middle" fill="#686870" font-family="Tahoma, sans-serif" font-size="14">علم النفس بذاتها ومشاعرها كالألم والجوع</text>
  <text x="450" y="492" text-anchor="middle" fill="#B5A073" font-family="Tahoma, sans-serif" font-size="14">منصة رواق — نموذج تشجير تعليمي لكتاب المنطق (الشيخ المظفر)</text>
</svg>`;
  return Buffer.from(svg, "utf8");
}

async function ensureSampleFiles() {
  const root = path.resolve(process.cwd(), "public/uploads");
  await fs.mkdir(path.join(root, "books"), { recursive: true });
  await fs.mkdir(path.join(root, "supplements"), { recursive: true });

  const sampleFiles: Array<{ rel: string; buf: Buffer }> = [
    {
      rel: "books/sample-mantiq-v1.pdf",
      buf: buildSamplePdfBuffer(
        "Al-Mantiq - Volume 1 (Sheikh al-Muzaffar)",
        "Muqaddimat | Logic | Riwaq Local Sample"
      ),
    },
    {
      rel: "books/sample-mantiq-v2.pdf",
      buf: buildSamplePdfBuffer(
        "Al-Mantiq - Volume 2 (Sheikh al-Muzaffar)",
        "Qadaya & Qiyas | Logic | Riwaq Local Sample"
      ),
    },
    {
      rel: "books/sample-halaqa-1.pdf",
      buf: buildSamplePdfBuffer(
        "Durus fi Ilm al-Usul - Al-Halaqa al-Ula",
        "Shaheed al-Sadr | Usul al-Fiqh | Riwaq Local Sample"
      ),
    },
    {
      rel: "books/sample-qatr-al-nada.pdf",
      buf: buildSamplePdfBuffer(
        "Sharh Qatr al-Nada wa Ball al-Sada",
        "Ibn Hisham al-Ansari | Arabic Grammar | Riwaq Local Sample"
      ),
    },
    {
      rel: "supplements/sample-mantiq-tree.svg",
      buf: buildSampleMindMapSvg(),
    },
  ];

  const sizes: Record<string, number> = {};
  for (const f of sampleFiles) {
    const abs = path.join(root, f.rel);
    try {
      const stat = await fs.stat(abs);
      sizes[f.rel] = stat.size;
    } catch {
      await fs.writeFile(abs, f.buf);
      sizes[f.rel] = f.buf.byteLength;
    }
  }
  return sizes;
}

interface TreeSeedNode {
  slug: string;
  name: string;
  nodeType: string;
  description?: string;
  books?: Array<{ slug: string; term?: string }>;
  children?: TreeSeedNode[];
}

async function seed() {
  console.log("Seeding Riwaq hierarchical tree & library...");
  const sampleSizes = await ensureSampleFiles();

  // 1. Admin User
  // ADMIN_EMAIL / ADMIN_PASSWORD are the source of truth: every deploy creates
  // the account or brings its password back in line with them. Same normalization
  // as the login form (trimmed, lowercase email).
  const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@riwaq.local").trim().toLowerCase();
  // Any deployed database (Vercel or our own server) must never fall back to the dev password.
  if (!process.env.ADMIN_PASSWORD && (process.env.VERCEL || process.env.NODE_ENV === "production")) {
    throw new Error("ADMIN_PASSWORD must be set before seeding a deployed database.");
  }
  const adminPassword = (process.env.ADMIN_PASSWORD ?? "riwaq-admin-2026").trim();
  const maskedEmail = adminEmail.replace(/^(.{2}).*(@.*)$/, "$1***$2");
  const [existingAdmin] = await db
    .select()
    .from(users)
    .where(sql`lower(trim(${users.email})) = ${adminEmail}`)
    .limit(1);

  if (!existingAdmin) {
    await db.insert(users).values({
      name: "مشرف منصة رواق",
      email: adminEmail,
      passwordHash: hashPassword(adminPassword),
      role: "admin",
    });
    console.log(`Admin account created: ${maskedEmail}`);
  } else if (
    !verifyPassword(adminPassword, existingAdmin.passwordHash) ||
    existingAdmin.email !== adminEmail ||
    existingAdmin.role !== "admin"
  ) {
    await db
      .update(users)
      .set({ email: adminEmail, role: "admin", passwordHash: hashPassword(adminPassword) })
      .where(eq(users.id, existingAdmin.id));
    console.log(`Admin account updated from ADMIN_EMAIL / ADMIN_PASSWORD: ${maskedEmail}`);
  } else {
    console.log(`Admin account up to date: ${maskedEmail}`);
  }
  // Lift any "too many attempts" lock so the admin can sign in right away.
  await db.execute(sql`delete from login_attempts where key = ${"email:" + adminEmail} or key like 'ip:%'`);

  // 2. Sciences
  const scienceSeed = [
    { slug: "nahw", name: "النحو", description: "قواعد الإعراب وبناء الجملة العربية لفهم النصوص الشرعية.", sortOrder: 1 },
    { slug: "sarf", name: "الصرف", description: "أبنية الكلمات والاشتقاق والإعلال والإبدال.", sortOrder: 2 },
    { slug: "balagha", name: "البلاغة", description: "علوم المعاني والبيان والبديع وتذوق أساليب القرآن والحديث.", sortOrder: 3 },
    { slug: "mantiq", name: "المنطق", description: "القواعد العصامية للتفكير الصحيح والبرهان والاستدلال.", sortOrder: 4 },
    { slug: "fiqh", name: "الفقه", description: "استنباط ودراسة الأحكام الشرعية الفرعية من أدلتها التفصيلية.", sortOrder: 5 },
    { slug: "usul", name: "أصول الفقه", description: "العناصر المشتركة والقواعد الممهّدة لاستنباط الحكم الشرعي.", sortOrder: 6 },
    { slug: "aqaid", name: "العقائد والكلام", description: "أصول الدين والبرهنة على المعارف الإلهية والإمامة والمعاد.", sortOrder: 7 },
    { slug: "falsafa", name: "الفلسفة", description: "الحكمة الإلهية وبحث الوجود والعلّية والمعرفة.", sortOrder: 8 },
    { slug: "tafsir", name: "التفسير وعلوم القرآن", description: "مناهج التفسير وعلوم الوحي وأسباب النزول.", sortOrder: 9 },
    { slug: "hadith-rijal", name: "الحديث والرجال", description: "علم الدراية والرجال وتوثيق الأسانيد ونقد المرويات.", sortOrder: 10 },
  ];

  for (const sc of scienceSeed) {
    await db.insert(sciences).values(sc).onConflictDoNothing({ target: sciences.slug });
  }
  const allSciences = await db.select().from(sciences);
  const scienceMap = new Map(allSciences.map((s) => [s.slug, s.id]));

  // 3. Books
  const bookSeed = [
    {
      slug: "al-tuhfa-al-saniyya",
      title: "التحفة السنية بشرح المقدمة الآجرومية",
      author: "محمد محيي الدين عبد الحميد",
      description: "أشهر وأيسر الشروح المنهجية للمقدمة الآجرومية في تأسيس علم النحو.",
      scienceSlug: "nahw",
      isFeatured: false,
      volumes: [{ volumeNumber: 1, title: "الكتاب كاملاً", pageCount: 224 }],
    },
    {
      slug: "jami-al-muqaddimat",
      title: "جامع المقدمات",
      author: "مجموعة من الأعلام",
      description: "مجموعة الرسائل الصرفية والنحوية الأساسية في بدايات الدراسة الحوزوية.",
      scienceSlug: "sarf",
      isFeatured: false,
      volumes: [
        { volumeNumber: 1, title: "الجزء الأول — الصرف", pageCount: 310 },
        { volumeNumber: 2, title: "الجزء الثاني — النحو والعوامل", pageCount: 285 },
      ],
    },
    {
      slug: "sharh-qatr-al-nada",
      title: "شرح قطر الندى وبل الصدى",
      author: "ابن هشام الأنصاري",
      description: "متن نحوي متوسط متين يربط بين التأسيس الأولي والمطوّلات النحوية.",
      scienceSlug: "nahw",
      isFeatured: true,
      telegramUrl: "https://t.me/riwaq_hawza",
      volumes: [
        {
          volumeNumber: 1,
          title: "الكتاب كاملاً (نسخة تجريبية)",
          pdfPath: "/uploads/books/sample-qatr-al-nada.pdf",
          pdfSizeBytes: sampleSizes["books/sample-qatr-al-nada.pdf"],
          pageCount: 368,
          telegramUrl: "https://t.me/riwaq_hawza",
        },
      ],
    },
    {
      slug: "al-mantiq-al-muzaffar",
      title: "المنطق",
      author: "الشيخ محمد رضا المظفر",
      investigator: "مؤسسة النشر الإسلامي",
      description: "العمدة المنهجية الحديثة في تدريس المنطق الحوزوي؛ يغطي مباحث الألفاظ والمعرّف والقضايا والقياس والصناعات الخمس.",
      scienceSlug: "mantiq",
      isFeatured: true,
      telegramUrl: "https://t.me/riwaq_hawza",
      volumes: [
        {
          volumeNumber: 1,
          title: "الجزء الأول — مباحث الألفاظ والمعرّف",
          pdfPath: "/uploads/books/sample-mantiq-v1.pdf",
          pdfSizeBytes: sampleSizes["books/sample-mantiq-v1.pdf"],
          pageCount: 162,
          telegramUrl: "https://t.me/riwaq_hawza",
        },
        {
          volumeNumber: 2,
          title: "الجزء الثاني — القضايا وأحكامها والقياس",
          pdfPath: "/uploads/books/sample-mantiq-v2.pdf",
          pdfSizeBytes: sampleSizes["books/sample-mantiq-v2.pdf"],
          pageCount: 214,
          telegramUrl: "https://t.me/riwaq_hawza",
        },
        { volumeNumber: 3, title: "الجزء الثالث — الصناعات الخمس", pageCount: 148 },
      ],
      supplements: [
        {
          title: "تشجير أقسام العلم الحضوري والحصولي",
          type: "tree",
          description: "مخطط بصري واضح لتقسيمات العلم والتصور والتصديق في مقدمات كتاب المنطق.",
          filePath: "/uploads/supplements/sample-mantiq-tree.svg",
          fileSizeBytes: sampleSizes["supplements/sample-mantiq-tree.svg"],
          mimeType: "image/svg+xml",
        },
      ],
    },
    {
      slug: "aqaid-al-imamiyya",
      title: "عقائد الإمامية",
      author: "الشيخ محمد رضا المظفر",
      description: "عرض منهجي واضح وموثق لأصول العقيدة عند الإمامية.",
      scienceSlug: "aqaid",
      isFeatured: false,
      volumes: [{ volumeNumber: 1, title: "الكتاب كاملاً", pageCount: 142 }],
    },
    {
      slug: "al-masail-al-muntakhaba",
      title: "المسائل المنتخبة",
      author: "السيد علي الحسيني السيستاني",
      description: "متن فقهي فتوائي ميسّر للعبادات والمعاملات لتهيئة الطالب للمصطلحات الفقهية.",
      scienceSlug: "fiqh",
      isFeatured: false,
      volumes: [{ volumeNumber: 1, title: "العبادات والمعاملات", pageCount: 412 }],
    },
    {
      slug: "sharh-ibn-aqil",
      title: "شرح ابن عقيل على ألفية ابن مالك",
      author: "بهاء الدين عبد الله بن عقيل",
      description: "المرحلة العليا في النحو الحوزوي، جامع لقواعد العربية مع شواهدها.",
      scienceSlug: "nahw",
      isFeatured: false,
      volumes: [
        { volumeNumber: 1, title: "الجزء الأول", pageCount: 480 },
        { volumeNumber: 2, title: "الجزء الثاني", pageCount: 495 },
      ],
    },
    {
      slug: "mukhtasar-al-maani",
      title: "مختصر المعاني",
      author: "سعد الدين التفتازاني",
      description: "الكتاب المنهجي الأبرز في علم البلاغة (المعاني والبيان والبديع).",
      scienceSlug: "balagha",
      isFeatured: false,
      volumes: [{ volumeNumber: 1, title: "الكتاب كاملاً", pageCount: 448 }],
    },
    {
      slug: "halaqa-1-al-sadr",
      title: "دروس في علم الأصول — الحلقة الأولى",
      author: "الشهيد السيد محمد باقر الصدر",
      description: "المدخل المنهجي الحديث إلى علم أصول الفقه؛ يقدّم خارطة شاملة للأدلة والأصول العملية.",
      scienceSlug: "usul",
      isFeatured: true,
      telegramUrl: "https://t.me/riwaq_hawza",
      volumes: [
        {
          volumeNumber: 1,
          title: "الحلقة الأولى كاملة (نسخة تجريبية)",
          pdfPath: "/uploads/books/sample-halaqa-1.pdf",
          pdfSizeBytes: sampleSizes["books/sample-halaqa-1.pdf"],
          pageCount: 205,
          telegramUrl: "https://t.me/riwaq_hawza",
        },
      ],
    },
    {
      slug: "halaqa-2-al-sadr",
      title: "دروس في علم الأصول — الحلقة الثانية",
      author: "الشهيد السيد محمد باقر الصدر",
      description: "المستوى المتوسط من سلسلة الدروس الأصولية في مباحث الألفاظ والحجج والأصول.",
      scienceSlug: "usul",
      isFeatured: true,
      volumes: [{ volumeNumber: 1, title: "الحلقة الثانية كاملة", pageCount: 416 }],
    },
    {
      slug: "halaqa-3-al-sadr",
      title: "دروس في علم الأصول — الحلقة الثالثة",
      author: "الشهيد السيد محمد باقر الصدر",
      description: "المستوى المعمّق من الحلقات المؤهل لبحوث السطوح العالية.",
      scienceSlug: "usul",
      isFeatured: false,
      volumes: [
        { volumeNumber: 1, title: "القسم الأول — الأدلة المحرزة", pageCount: 380 },
        { volumeNumber: 2, title: "القسم الثاني — الأصول العملية والتعارض", pageCount: 392 },
      ],
    },
    {
      slug: "al-rawda-al-bahiyya-al-lumaa",
      title: "الروضة البهية في شرح اللمعة الدمشقية",
      author: "الشهيد الثاني زين الدين العاملي",
      description: "المتن الأساسي في الفقه الاستدلالي للسطوح الوسطى في كافة أبواب الفقه.",
      scienceSlug: "fiqh",
      isFeatured: true,
      volumes: [
        { volumeNumber: 1, title: "الجزء الأول — الطهارة والصلاة", pageCount: 512 },
        { volumeNumber: 2, title: "الجزء الثاني — الزكاة والصوم والحج", pageCount: 488 },
        { volumeNumber: 3, title: "الجزء الثالث — المتاجر والمعاملات", pageCount: 540 },
      ],
    },
    {
      slug: "bidayat-al-hikma",
      title: "بداية الحكمة",
      author: "العلامة السيد محمد حسين الطباطبائي",
      description: "أهم كتاب منهجي معاصر في الفلسفة الإسلامية وفق الحكمة المتعالية.",
      scienceSlug: "falsafa",
      isFeatured: false,
      volumes: [{ volumeNumber: 1, title: "الكتاب كاملاً", pageCount: 296 }],
    },
    {
      slug: "faraid-al-usul-rasail",
      title: "فرائد الأصول (الرسائل)",
      author: "الشيخ مرتضى الأنصاري",
      description: "العمود الفقري للسطوح العالية في مباحث القطع والظن والأصول العملية.",
      scienceSlug: "usul",
      isFeatured: true,
      volumes: [
        { volumeNumber: 1, title: "الجزء الأول — القطع والظن", pageCount: 560 },
        { volumeNumber: 2, title: "الجزء الثاني — البراءة والاشتغال", pageCount: 498 },
        { volumeNumber: 3, title: "الجزء الثالث — الاستصحاب والتعادل والترجيح", pageCount: 520 },
      ],
    },
    {
      slug: "kitab-al-makasib",
      title: "كتاب المكاسب",
      author: "الشيخ مرتضى الأنصاري",
      description: "الموسوعة الفقهية الاستدلالية المقررة في السطوح العالية (المكاسب المحرمة والبيع والخيارات).",
      scienceSlug: "fiqh",
      isFeatured: true,
      volumes: [
        { volumeNumber: 1, title: "المكاسب المحرمة", pageCount: 510 },
        { volumeNumber: 2, title: "كتاب البيع", pageCount: 570 },
        { volumeNumber: 3, title: "كتاب الخيارات", pageCount: 495 },
      ],
    },
    {
      slug: "kifayat-al-usul",
      title: "كفاية الأصول",
      author: "الآخوند محمد كاظم الخراساني",
      description: "خاتمة السطوح العالية في أصول الفقه؛ يمتاز بإيجاز العبارة وعمق التحقيق الأصولي.",
      scienceSlug: "usul",
      isFeatured: true,
      volumes: [{ volumeNumber: 1, title: "الكتاب كاملاً (محققاً)", pageCount: 490 }],
    },
    {
      slug: "al-bayan-fi-tafsir-al-quran",
      title: "البيان في تفسير القرآن",
      author: "السيد أبو القاسم الخوئي",
      description: "مقدمة علمية استدلالية رفيعة في علوم القرآن ومنهج التفسير.",
      scienceSlug: "tafsir",
      isFeatured: false,
      volumes: [{ volumeNumber: 1, title: "الكتاب كاملاً", pageCount: 536 }],
    },
  ];

  for (const b of bookSeed) {
    const existing = await db.select().from(books).where(eq(books.slug, b.slug)).limit(1);
    if (existing.length === 0) {
      const [inserted] = await db
        .insert(books)
        .values({
          slug: b.slug,
          title: b.title,
          author: b.author,
          investigator: "investigator" in b ? (b.investigator ?? null) : null,
          description: b.description,
          scienceId: scienceMap.get(b.scienceSlug) ?? null,
          telegramUrl: "telegramUrl" in b ? (b.telegramUrl ?? null) : null,
          normalizedTitle: normalizeArabic(b.title),
          normalizedAuthor: normalizeArabic(b.author),
          isPublished: true,
          isFeatured: b.isFeatured,
        })
        .returning({ id: books.id });

      for (let i = 0; i < b.volumes.length; i++) {
        const v = b.volumes[i];
        await db.insert(bookVolumes).values({
          bookId: inserted.id,
          volumeNumber: v.volumeNumber,
          title: v.title,
          pdfPath: "pdfPath" in v ? (v.pdfPath ?? null) : null,
          pdfSizeBytes: "pdfSizeBytes" in v ? (v.pdfSizeBytes ?? null) : null,
          pageCount: v.pageCount ?? null,
          telegramUrl: "telegramUrl" in v ? (v.telegramUrl ?? null) : null,
          sortOrder: i + 1,
        });
      }

      if ("supplements" in b && b.supplements) {
        for (const sup of b.supplements) {
          await db.insert(supplements).values({
            bookId: inserted.id,
            title: sup.title,
            type: sup.type,
            description: sup.description,
            filePath: sup.filePath,
            fileSizeBytes: sup.fileSizeBytes,
            mimeType: sup.mimeType,
          });
        }
      }
    }
  }

  const allBooks = await db.select().from(books);
  const bookMap = new Map(allBooks.map((b) => [b.slug, b.id]));

  // 4. Flexible Multi-Level Tree Seed (Sample — 100% editable/deletable by Admin in /admin/tree)
  const existingNodes = await db.select({ id: curriculumNodes.id }).from(curriculumNodes).limit(1);
  if (existingNodes.length === 0) {
    const treeSeed: TreeSeedNode[] = [
      {
        slug: "hawza-najaf",
        name: "حوزة النجف الأشرف",
        nodeType: "حوزة / منهج",
        description: "نموذج شجري قابل للتعديل الكامل: مستويات الحوزة (المقدمات بمراحلها الأربع، السطوح الوسطى، السطوح العالية، البحث الخارج).",
        children: [
          {
            slug: "najaf-muqaddimat",
            name: "المقدمات",
            nodeType: "مستوى",
            description: "يضم 4 مراحل تأسيسية في علوم الآلة والفقه والعقائد والتمهيد للأصول.",
            children: [
              {
                slug: "najaf-muqaddimat-1",
                name: "المرحلة الأولى",
                nodeType: "مرحلة",
                description: "التأسيس النحوي والصرفي الأولي والفقه الفتوائي والعقائد.",
                books: [
                  { slug: "al-tuhfa-al-saniyya", term: "نحو" },
                  { slug: "jami-al-muqaddimat", term: "صرف" },
                  { slug: "al-masail-al-muntakhaba", term: "فقه" },
                  { slug: "aqaid-al-imamiyya", term: "عقائد" },
                ],
              },
              {
                slug: "najaf-muqaddimat-2",
                name: "المرحلة الثانية",
                nodeType: "مرحلة",
                description: "المنطق والنحو المتوسط (قطر الندى).",
                books: [
                  { slug: "sharh-qatr-al-nada", term: "نحو" },
                  { slug: "al-mantiq-al-muzaffar", term: "الجزء الأول والثاني" },
                ],
              },
              {
                slug: "najaf-muqaddimat-3",
                name: "المرحلة الثالثة",
                nodeType: "مرحلة",
                description: "ألفية ابن مالك (شرح ابن عقيل) والبلاغة وإتمام المنطق.",
                books: [
                  { slug: "sharh-ibn-aqil", term: "نحو" },
                  { slug: "mukhtasar-al-maani", term: "بلاغة" },
                ],
              },
              {
                slug: "najaf-muqaddimat-4",
                name: "المرحلة الرابعة",
                nodeType: "مرحلة",
                description: "التمهيد المنهجي لعلم أصول الفقه عبر الحلقة الأولى.",
                books: [{ slug: "halaqa-1-al-sadr", term: "أصول الفقه" }],
              },
            ],
          },
          {
            slug: "najaf-sutuh-wusta",
            name: "السطوح الوسطى",
            nodeType: "مستوى",
            description: "الفقه الاستدلالي (اللمعة) والحلقات الأصولية وبداية الحكمة.",
            children: [
              {
                slug: "najaf-sutuh-wusta-1",
                name: "المرحلة الأولى",
                nodeType: "مرحلة",
                books: [
                  { slug: "al-rawda-al-bahiyya-al-lumaa", term: "العبادات" },
                  { slug: "halaqa-2-al-sadr", term: "أصول" },
                ],
              },
              {
                slug: "najaf-sutuh-wusta-2",
                name: "المرحلة الثانية",
                nodeType: "مرحلة",
                books: [
                  { slug: "halaqa-3-al-sadr", term: "أصول" },
                  { slug: "bidayat-al-hikma", term: "فلسفة" },
                ],
              },
            ],
          },
          {
            slug: "najaf-sutuh-ulya",
            name: "السطوح العالية",
            nodeType: "مستوى",
            description: "المصادر العليا المؤهلة للبحث الخارج: الرسائل، المكاسب، الكفاية.",
            children: [
              {
                slug: "najaf-sutuh-ulya-1",
                name: "المرحلة الأولى",
                nodeType: "مرحلة",
                books: [
                  { slug: "faraid-al-usul-rasail", term: "أصول" },
                  { slug: "kitab-al-makasib", term: "المكاسب والبيع" },
                ],
              },
              {
                slug: "najaf-sutuh-ulya-2",
                name: "المرحلة الثانية",
                nodeType: "مرحلة",
                books: [
                  { slug: "kifayat-al-usul", term: "أصول" },
                  { slug: "kitab-al-makasib", term: "الخيارات" },
                ],
              },
            ],
          },
          {
            slug: "najaf-bahth-kharij",
            name: "البحث الخارج",
            nodeType: "مستوى",
            description: "التحقيق الاجتهادي العالي في الفقه والأصول والتفسير.",
            books: [{ slug: "al-bayan-fi-tafsir-al-quran", term: "تفسير" }],
          },
        ],
      },
      {
        slug: "hawza-qom",
        name: "حوزة قم المقدسة",
        nodeType: "حوزة / منهج",
        description: "نموذج ثانٍ يوضح اختلاف عدد المراحل والبايات لنفس الكتب المشتركة دون تكرارها.",
        children: [
          {
            slug: "qom-muqaddimat",
            name: "المقدمات (البايات 1–3)",
            nodeType: "مستوى",
            children: [
              {
                slug: "qom-paya-1",
                name: "الباية الأولى",
                nodeType: "مرحلة",
                books: [
                  { slug: "jami-al-muqaddimat" },
                  { slug: "aqaid-al-imamiyya" },
                ],
              },
              {
                slug: "qom-paya-2",
                name: "الباية الثانية",
                nodeType: "مرحلة",
                books: [
                  { slug: "al-mantiq-al-muzaffar" },
                  { slug: "sharh-qatr-al-nada" },
                ],
              },
              {
                slug: "qom-paya-3",
                name: "الباية الثالثة",
                nodeType: "مرحلة",
                books: [
                  { slug: "sharh-ibn-aqil" },
                  { slug: "mukhtasar-al-maani" },
                  { slug: "halaqa-1-al-sadr" },
                ],
              },
            ],
          },
          {
            slug: "qom-sutuh",
            name: "السطوح",
            nodeType: "مستوى",
            children: [
              {
                slug: "qom-sutuh-1",
                name: "السطوح المتوسطة",
                nodeType: "مرحلة",
                books: [
                  { slug: "al-rawda-al-bahiyya-al-lumaa" },
                  { slug: "halaqa-2-al-sadr" },
                  { slug: "bidayat-al-hikma" },
                ],
              },
              {
                slug: "qom-sutuh-2",
                name: "السطوح العالية",
                nodeType: "مرحلة",
                books: [
                  { slug: "faraid-al-usul-rasail" },
                  { slug: "kitab-al-makasib" },
                  { slug: "kifayat-al-usul" },
                ],
              },
            ],
          },
        ],
      },
    ];

    async function insertTreeRecursive(
      nodes: TreeSeedNode[],
      parentId: number | null
    ) {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const [inserted] = await db
          .insert(curriculumNodes)
          .values({
            parentId,
            slug: n.slug,
            name: n.name,
            nodeType: n.nodeType,
            description: n.description ?? null,
            sortOrder: i + 1,
          })
          .returning({ id: curriculumNodes.id });

        if (n.books) {
          for (let bi = 0; bi < n.books.length; bi++) {
            const bRef = n.books[bi];
            const bId = bookMap.get(bRef.slug);
            if (!bId) continue;
            await db
              .insert(nodeBooks)
              .values({
                nodeId: inserted.id,
                bookId: bId,
                term: bRef.term ?? null,
                sortOrder: bi + 1,
              })
              .onConflictDoNothing();
          }
        }

        if (n.children && n.children.length > 0) {
          await insertTreeRecursive(n.children, inserted.id);
        }
      }
    }

    await insertTreeRecursive(treeSeed, null);
  }

  // 5. Seed interactive Study Mode sample for Al-Mantiq (Sheikh al-Muzaffar)
  const mantiqId = bookMap.get("al-mantiq-al-muzaffar");
  if (mantiqId) {
    const existingChapters = await db
      .select({ id: studyChapters.id })
      .from(studyChapters)
      .where(eq(studyChapters.bookId, mantiqId))
      .limit(1);
    if (existingChapters.length === 0) {
      const parsed = parseRiwaqStudyJson(JSON.stringify(SAMPLE_MANTIQ_STUDY_PACKAGE));
      if (parsed.ok) {
        await importStudyPackageToBook(mantiqId, parsed.data, "replace");
        console.log("Seeded Study Mode chapters, topics & 4-type exams for Al-Mantiq!");
      }
    }
  }

  console.log("Riwaq hierarchical tree seeded successfully!");
}

seed()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
