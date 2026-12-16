"use client";

import { useI18n } from "@/components/i18n-provider";
import { CLASSES_MESSAGES } from "@/lib/classes-i18n";

export function useClassesT() {
  const { locale } = useI18n();
  return { c: CLASSES_MESSAGES[locale], locale };
}
