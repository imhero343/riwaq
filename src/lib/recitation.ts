import { fileHostUrl } from "./hosted-files";
import type { Locale } from "./i18n";

/** Reciters offered for the verses quoted in a lesson. One file per verse, copied from everyayah.com. */
export const RECITERS = [
  { id: "Husary_Muallim_128kbps", name: { ar: "محمود خليل الحصري (المصحف المعلّم)", fa: "محمود خلیل الحصری (آموزشی)", en: "Mahmoud al-Husary (teaching)" } },
  { id: "Ayman_Sowaid_64kbps", name: { ar: "أيمن سويد (تعليمي)", fa: "ایمن سوید (آموزشی)", en: "Ayman Suwayd (teaching)" } },
  { id: "Parhizgar_48kbps", name: { ar: "شهريار برهيزكار", fa: "شهریار پرهیزگار", en: "Shahriar Parhizgar" } },
  { id: "Karim_Mansoori_40kbps", name: { ar: "كريم منصوري", fa: "کریم منصوری", en: "Karim Mansouri" } },
  { id: "Minshawy_Murattal_128kbps", name: { ar: "محمد صدّيق المنشاوي (مرتّل)", fa: "محمد صدیق المنشاوی (ترتیل)", en: "Muhammad Siddiq al-Minshawi (murattal)" } },
  { id: "Abdul_Basit_Murattal_64kbps", name: { ar: "عبد الباسط عبد الصمد (مرتّل)", fa: "عبدالباسط عبدالصمد (ترتیل)", en: "Abdul Basit Abdus-Samad (murattal)" } },
] as const satisfies ReadonlyArray<{ id: string; name: Record<Locale, string> }>;

const SURAHS =
  "الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس"
    .split(" ")
    .map((s) => s.replace("_", " "));

export interface Ayah {
  /** The quoted words, without colour marks. */
  text: string;
  /** "البقرة: 22" */
  label: string;
  /** File name shared by all reciters, e.g. "002022". */
  key: string;
}

export type AyahPart = { ayah: Ayah; raw: string } | { plain: string };

/** Splits text around citations written as ﴿…﴾ (سورة: رقم). */
export function splitAyat(text: string): AyahPart[] {
  const parts: AyahPart[] = [];
  let at = 0;
  for (const m of text.matchAll(/﴿([^﴾]*)﴾ ?\(([^():]+): ?(\d{1,3})\)/g)) {
    const surah = SURAHS.indexOf(m[2].trim()) + 1;
    if (!surah) continue;
    if (m.index > at) parts.push({ plain: text.slice(at, m.index) });
    parts.push({
      raw: m[0],
      ayah: {
        text: m[1].replace(/[{}]/g, ""),
        label: `${m[2].trim()}: ${m[3]}`,
        key: String(surah).padStart(3, "0") + m[3].padStart(3, "0"),
      },
    });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ plain: text.slice(at) });
  return parts;
}

/** Where to play a verse from: our copy first, then the source, for verses not copied yet. */
export const recitationUrls = (reciter: string, key: string) => [
  fileHostUrl(`recitation/${reciter}/${key}.mp3`),
  `https://everyayah.com/data/${reciter}/${key}.mp3`,
];

interface RecitationMessages {
  listenTo: string;
  reciter: string;
  play: string;
  stop: string;
  slow: string;
  record: string;
  stopRecording: string;
  mine: string;
  compare: string;
  you: string;
  seconds: string;
  hint: string;
  wholeAyah: string;
  privacy: string;
  close: string;
  tapHint: string;
  source: string;
  errAudio: string;
  errMic: string;
  errNoMic: string;
}

export const RECITATION_MESSAGES: Record<Locale, RecitationMessages> = {
  ar: {
    listenTo: "استمع إلى الآية",
    reciter: "القارئ",
    play: "القارئ",
    stop: "إيقاف",
    slow: "أبطأ",
    record: "سجّل قراءتك",
    stopRecording: "أنهِ التسجيل",
    mine: "تسجيلي",
    compare: "قارن",
    you: "أنت",
    seconds: "ث",
    hint: "الشكلان على مقياس زمني واحد: قارن طول الغنّة والمدّ. الحكم على صحة القراءة لأستاذك.",
    wholeAyah: "يُقرأ لك نص الآية كاملاً.",
    privacy: "تسجيلك يبقى على جهازك، ولا يُرفع إلى الموقع، ويُحذف عند الإغلاق.",
    close: "إغلاق",
    tapHint: "اضغط على أي آية لتسمعها، ثم سجّل قراءتك وقارن.",
    source: "التلاوات من everyayah.com، ونص المصحف من tanzil.net",
    errAudio: "تعذّر تشغيل التلاوة. تأكد من الإنترنت أو جرّب قارئاً آخر.",
    errMic: "لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح لهذا الموقع.",
    errNoMic: "هذا المتصفح لا يدعم التسجيل. افتح الموقع في Chrome أو Safari.",
  },
  fa: {
    listenTo: "به آیه گوش دهید",
    reciter: "قاری",
    play: "قاری",
    stop: "توقف",
    slow: "آهسته‌تر",
    record: "قرائت خود را ضبط کنید",
    stopRecording: "پایان ضبط",
    mine: "ضبط من",
    compare: "مقایسه",
    you: "شما",
    seconds: "ث",
    hint: "هر دو شکل در یک مقیاس زمانی‌اند: طول غنّه و مدّ را مقایسه کنید. تشخیص درستی قرائت با استاد شماست.",
    wholeAyah: "آیه به‌طور کامل خوانده می‌شود.",
    privacy: "صدای شما در دستگاه خودتان می‌ماند، به سایت فرستاده نمی‌شود و با بستن پاک می‌شود.",
    close: "بستن",
    tapHint: "برای شنیدن هر آیه روی آن بزنید، سپس قرائت خود را ضبط و مقایسه کنید.",
    source: "تلاوت‌ها از everyayah.com و متن قرآن از tanzil.net",
    errAudio: "پخش تلاوت ممکن نشد. اینترنت را بررسی کنید یا قاری دیگری را انتخاب کنید.",
    errMic: "اجازه استفاده از میکروفون داده نشد. آن را در تنظیمات مرورگر فعال کنید.",
    errNoMic: "این مرورگر ضبط صدا ندارد. سایت را در Chrome یا Safari باز کنید.",
  },
  en: {
    listenTo: "Listen to the verse",
    reciter: "Reciter",
    play: "Reciter",
    stop: "Stop",
    slow: "Slower",
    record: "Record yourself",
    stopRecording: "Stop recording",
    mine: "My recording",
    compare: "Compare",
    you: "You",
    seconds: "s",
    hint: "Both shapes share one time scale: compare the length of ghunna and madd. Your teacher judges correctness.",
    wholeAyah: "The whole verse is recited.",
    privacy: "Your recording stays on this device, is never uploaded, and is deleted when you close this.",
    close: "Close",
    tapHint: "Tap any verse to hear it, then record yourself and compare.",
    source: "Recitations from everyayah.com, Quran text from tanzil.net",
    errAudio: "The recitation could not be played. Check your connection or try another reciter.",
    errMic: "Microphone access was not allowed. Allow it for this site in your browser settings.",
    errNoMic: "This browser cannot record. Open the site in Chrome or Safari.",
  },
};
