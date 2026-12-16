import { Mail, MessageCircle, Phone, Send } from "lucide-react";
import { formatPhone, telHref, telegramHref, whatsappHref, type ContactInfo } from "@/lib/contact";

interface Labels {
  whatsapp: string;
  call: string;
  telegram: string;
  email: string;
}

/** Contact buttons; each one only shows when its detail is set in the dashboard. */
export function ContactButtons({
  contact,
  labels,
  whatsappText,
  compact = false,
}: {
  contact: ContactInfo;
  labels: Labels;
  whatsappText?: string;
  compact?: boolean;
}) {
  const base = compact
    ? "h-10 px-4 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 transition"
    : "h-12 px-5 rounded-2xl text-sm font-bold inline-flex items-center gap-2 transition";
  return (
    <div className="flex flex-wrap gap-2">
      {contact.whatsapp && (
        <a
          href={whatsappHref(contact.whatsapp, whatsappText)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${base} bg-[#1FA855] text-white hover:opacity-90`}
        >
          <MessageCircle className="w-4 h-4" aria-hidden />
          {labels.whatsapp}
        </a>
      )}
      {contact.phone && (
        <a href={telHref(contact.phone)} className={`${base} riwaq-pill hover:border-[var(--gold)]`}>
          <Phone className="w-4 h-4 text-[var(--gold-dark)]" aria-hidden />
          <span>{labels.call}</span>
          {!compact && (
            <bdi dir="ltr" className="font-normal text-[var(--text-muted)]">
              {formatPhone(contact.phone)}
            </bdi>
          )}
        </a>
      )}
      {contact.telegram && (
        <a
          href={telegramHref(contact.telegram)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${base} riwaq-pill hover:border-[var(--gold)]`}
        >
          <Send className="w-4 h-4 text-[#2AABEE]" aria-hidden />
          {labels.telegram}
        </a>
      )}
      {contact.email && (
        <a href={`mailto:${contact.email}`} className={`${base} riwaq-pill hover:border-[var(--gold)]`}>
          <Mail className="w-4 h-4 text-[var(--gold-dark)]" aria-hidden />
          {labels.email}
        </a>
      )}
    </div>
  );
}
