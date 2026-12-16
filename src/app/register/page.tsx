import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { safeNext } from "@/lib/student";
import { RegisterForm } from "@/components/account/auth-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "إنشاء حساب", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next));
  return <RegisterForm next={next} />;
}
