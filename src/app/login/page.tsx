import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { safeNext } from "@/lib/student";
import { getContactInfo } from "@/lib/site-settings";
import { LoginForm } from "@/components/account/auth-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تسجيل الدخول", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next));
  const c = await getContactInfo();
  return <LoginForm next={next} contact={{ whatsapp: c.whatsapp, phone: c.phone }} />;
}
