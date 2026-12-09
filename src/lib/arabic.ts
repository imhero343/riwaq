/**
 * Arabic text utilities for search normalization, slugs, and display formatting.
 */

const TASHKEEL_REGEX = /[\u064B-\u065F\u0670\u0640]/g;

export function normalizeArabic(input: string): string {
  return input
    .trim()
    .replace(TASHKEEL_REGEX, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ةۀ]/g, "ه")
    .replace(/[ىی]/g, "ي")
    .replace(/ک/g, "ك")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function slugifyArabic(input: string): string {
  const cleaned = input
    .trim()
    .replace(TASHKEEL_REGEX, "")
    .replace(/[^\u0621-\u064A0-9a-zA-Z\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

  return cleaned || `item-${Date.now()}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  const units = ["بايت", "ك.ب", "م.ب", "ج.ب"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export const SUPPLEMENT_TYPE_META: Record<
  string,
  { label: string; description: string }
> = {
  tree: { label: "تشجير", description: "خريطة ذهنية ومخطط هيكلي لمسائل الكتاب" },
  summary: { label: "ملخص", description: "خلاصة مركزة وتقريب لمباحث المادة" },
  footnote: { label: "حاشية / تعليقة", description: "حواشٍ وتوضيحات للعبارات الدقيقة" },
  exam: { label: "أسئلة امتحانية", description: "نماذج اختبارات وأسئلة مراجعة" },
  other: { label: "ملحق مساعد", description: "مادة دراسية مرافقة للكتاب" },
};

export function getSupplementLabel(type: string): string {
  return SUPPLEMENT_TYPE_META[type]?.label ?? "ملحق";
}
