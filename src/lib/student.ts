import { z } from "zod";

/**
 * Student accounts: shared (client + server) helpers.
 * Students sign in with a phone number + password; a forgotten password is reset by the admin.
 */

export interface Country {
  code: string; // ISO 3166-1 alpha-2
  dial: string; // "+964"
  ar: string;
  fa: string;
  en: string;
}

/** Countries students most often come from first, then the rest alphabetically (Arabic). */
export const COUNTRIES: Country[] = [
  { code: "IQ", dial: "+964", ar: "العراق", fa: "عراق", en: "Iraq" },
  { code: "IR", dial: "+98", ar: "إيران", fa: "ایران", en: "Iran" },
  { code: "LB", dial: "+961", ar: "لبنان", fa: "لبنان", en: "Lebanon" },
  { code: "SY", dial: "+963", ar: "سوريا", fa: "سوریه", en: "Syria" },
  { code: "BH", dial: "+973", ar: "البحرين", fa: "بحرین", en: "Bahrain" },
  { code: "KW", dial: "+965", ar: "الكويت", fa: "کویت", en: "Kuwait" },
  { code: "SA", dial: "+966", ar: "السعودية", fa: "عربستان", en: "Saudi Arabia" },
  { code: "PK", dial: "+92", ar: "باكستان", fa: "پاکستان", en: "Pakistan" },
  { code: "IN", dial: "+91", ar: "الهند", fa: "هند", en: "India" },
  { code: "AF", dial: "+93", ar: "أفغانستان", fa: "افغانستان", en: "Afghanistan" },
  { code: "AZ", dial: "+994", ar: "أذربيجان", fa: "آذربایجان", en: "Azerbaijan" },
  { code: "JO", dial: "+962", ar: "الأردن", fa: "اردن", en: "Jordan" },
  { code: "AE", dial: "+971", ar: "الإمارات", fa: "امارات", en: "UAE" },
  { code: "OM", dial: "+968", ar: "عُمان", fa: "عمان", en: "Oman" },
  { code: "QA", dial: "+974", ar: "قطر", fa: "قطر", en: "Qatar" },
  { code: "YE", dial: "+967", ar: "اليمن", fa: "یمن", en: "Yemen" },
  { code: "EG", dial: "+20", ar: "مصر", fa: "مصر", en: "Egypt" },
  { code: "TR", dial: "+90", ar: "تركيا", fa: "ترکیه", en: "Türkiye" },
  { code: "TZ", dial: "+255", ar: "تنزانيا", fa: "تانزانیا", en: "Tanzania" },
  { code: "KE", dial: "+254", ar: "كينيا", fa: "کنیا", en: "Kenya" },
  { code: "NG", dial: "+234", ar: "نيجيريا", fa: "نیجریه", en: "Nigeria" },
  { code: "BD", dial: "+880", ar: "بنغلاديش", fa: "بنگلادش", en: "Bangladesh" },
  { code: "TJ", dial: "+992", ar: "طاجيكستان", fa: "تاجیکستان", en: "Tajikistan" },
  { code: "MY", dial: "+60", ar: "ماليزيا", fa: "مالزی", en: "Malaysia" },
  { code: "ID", dial: "+62", ar: "إندونيسيا", fa: "اندونزی", en: "Indonesia" },
  { code: "GB", dial: "+44", ar: "بريطانيا", fa: "بریتانیا", en: "United Kingdom" },
  { code: "DE", dial: "+49", ar: "ألمانيا", fa: "آلمان", en: "Germany" },
  { code: "SE", dial: "+46", ar: "السويد", fa: "سوئد", en: "Sweden" },
  { code: "NL", dial: "+31", ar: "هولندا", fa: "هلند", en: "Netherlands" },
  { code: "FR", dial: "+33", ar: "فرنسا", fa: "فرانسه", en: "France" },
  { code: "US", dial: "+1", ar: "الولايات المتحدة", fa: "آمریکا", en: "United States" },
  { code: "CA", dial: "+1", ar: "كندا", fa: "کانادا", en: "Canada" },
  { code: "AU", dial: "+61", ar: "أستراليا", fa: "استرالیا", en: "Australia" },
];

export const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

/** Display name for a stored country value (ISO code or a written name). */
export function countryName(value: string | null | undefined, locale: "ar" | "fa" | "en" = "ar"): string {
  if (!value) return "";
  const c = COUNTRY_BY_CODE.get(value);
  return c ? c[locale] : value;
}

/** City suggestions while typing (the student may still write any city). */
export const CITY_SUGGESTIONS: Record<string, string[]> = {
  IQ: ["النجف الأشرف", "كربلاء المقدسة", "بغداد", "الكاظمية", "البصرة", "الحلة", "الكوفة", "الديوانية", "العمارة", "الناصرية", "الكوت", "السماوة", "سامراء", "بعقوبة", "الموصل", "كركوك", "أربيل"],
  IR: ["قم", "مشهد", "طهران", "أصفهان", "شيراز", "تبريز", "الأهواز"],
  LB: ["بيروت", "صور", "النبطية", "بعلبك", "صيدا"],
  SY: ["دمشق", "السيدة زينب", "حمص", "حلب"],
  BH: ["المنامة", "سترة", "جدحفص"],
  KW: ["الكويت"],
  SA: ["القطيف", "الأحساء", "الدمام", "المدينة المنورة"],
  PK: ["كراتشي", "لاهور", "إسلام آباد", "سكردو"],
  IN: ["لكهنو", "حيدر آباد", "مومباي", "كشمير"],
  AF: ["كابل", "هرات", "مزار شريف"],
};

const DIGIT_MAP: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/**
 * Normalizes a phone number to "+<country><number>".
 * `dial` is the selected country code ("+964"); a number typed with "+" or "00" keeps its own code.
 * Returns null when it does not look like a phone number.
 */
export function normalizePhone(raw: string, dial: string): string | null {
  let s = raw.replace(/[٠-٩۰-۹]/g, (d) => DIGIT_MAP[d] ?? d).replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) {
    const code = dial.replace(/[^\d]/g, "");
    if (!code) return null;
    s = "+" + code + s.replace(/^0+/, "");
  }
  return /^\+\d{8,15}$/.test(s) ? s : null;
}

export const GENDERS = ["male", "female"] as const;
export type Gender = (typeof GENDERS)[number];

const phoneFields = {
  phone: z.string().trim().min(4, "رقم الهاتف مطلوب").max(32),
  dial: z.string().trim().regex(/^\+\d{1,4}$/, "رمز الدولة غير صالح"),
};

export const registerSchema = z.object({
  name: z.string().trim().min(2, "اكتب اسمك").max(80),
  ...phoneFields,
  password: z.string().min(4, "كلمة المرور 4 أحرف على الأقل").max(200),
  gender: z.enum(GENDERS, { message: "اختر الجنس" }),
  country: z.string().trim().min(2, "اختر الدولة").max(60),
  city: z.string().trim().min(2, "اكتب المدينة").max(60),
});

export const studentLoginSchema = z.object({
  ...phoneFields,
  password: z.string().min(1, "كلمة المرور مطلوبة").max(200),
});

/** Profile edits from the account page (every field optional). */
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  gender: z.enum(GENDERS).optional(),
  country: z.string().trim().min(2).max(60).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  hawzaNodeId: z.number().int().positive().nullable().optional(),
  hawzaOther: z.string().trim().max(120).nullable().optional(),
  stageNodeId: z.number().int().positive().nullable().optional(),
  studyBookIds: z.array(z.number().int().positive()).max(40).optional(),
  requestTeacher: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  current: z.string().min(1, "اكتب كلمة المرور الحالية"),
  next: z.string().min(4, "كلمة المرور الجديدة 4 أحرف على الأقل").max(200),
});

/** The profile is "complete" once the seminary is set (stage and books stay optional). */
export function isProfileComplete(u: { hawzaNodeId: number | null; hawzaOther: string | null }): boolean {
  return Boolean(u.hawzaNodeId || u.hawzaOther?.trim());
}

/** Only same-site paths are allowed as a post-login destination. */
export function safeNext(next: string | null | undefined, fallback = "/account"): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}
