import { unstable_cache } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import { EMPTY_CONTACT, contactSchema, type ContactInfo } from "./contact";

export const SITE_SETTINGS_TAG = "site-settings";

/** Contact details, cached across requests and refreshed when the admin saves them. */
export const getContactInfo = unstable_cache(
  async (): Promise<ContactInfo> => {
    try {
      const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, "contact")).limit(1);
      const parsed = contactSchema.partial().safeParse(row?.value ?? {});
      return { ...EMPTY_CONTACT, ...(parsed.success ? parsed.data : {}) };
    } catch {
      return EMPTY_CONTACT;
    }
  },
  ["contact-info-v2"],
  // Saving in the dashboard refreshes at once; the hour is a safety net for direct DB edits.
  { tags: [SITE_SETTINGS_TAG], revalidate: 3600 }
);
