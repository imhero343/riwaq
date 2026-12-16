import "dotenv/config";
import { pool } from "../src/db";

/**
 * First-time contact details from env (CONTACT_PHONE, CONTACT_WHATSAPP, …).
 * Only fills an empty setting: once the admin saves Site settings, the dashboard wins.
 */
async function main() {
  const value = {
    phone: process.env.CONTACT_PHONE?.trim() ?? "",
    whatsapp: process.env.CONTACT_WHATSAPP?.trim() ?? "",
    telegram: process.env.CONTACT_TELEGRAM?.trim() ?? "",
    email: process.env.CONTACT_EMAIL?.trim() ?? "",
    teamName: process.env.CONTACT_TEAM_NAME?.trim() ?? "",
  };
  if (!Object.values(value).some(Boolean)) {
    console.log("[seed-contact] no CONTACT_* env; skipping.");
    return;
  }
  try {
    const { rowCount } = await pool.query(
      `INSERT INTO site_settings (key, value) VALUES ('contact', $1) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(value)]
    );
    console.log(rowCount ? "[seed-contact] contact details set." : "[seed-contact] already set in the dashboard; left as is.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[seed-contact] failed:", err);
  process.exit(1);
});
