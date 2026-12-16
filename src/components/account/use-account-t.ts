"use client";

import { useI18n } from "@/components/i18n-provider";
import { ACCOUNT_MESSAGES } from "@/lib/account-i18n";

export function useAccountT() {
  const { locale } = useI18n();
  return { a: ACCOUNT_MESSAGES[locale], locale };
}
