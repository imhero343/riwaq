# منصة رِواق — المناهج الحوزوية (Riwaq)

منصة دراسية ومكتبة رقمية للمناهج والكتب الحوزوية، مبنية بـ **Next.js (App Router) + TypeScript + Tailwind CSS + PostgreSQL + Drizzle ORM**، ومصممة للعمل بسهولة محلياً أو على **سيرفر VPS واحد عبر Docker Compose**.

## التشغيل المحلي (Local Development)

1. تأكد من تشغيل PostgreSQL محلياً ووجود قاعدة البيانات `riwaq` (إعدادات الاتصال في `.env`).
2. دفع الجداول وتعبئة البيانات الأولية:
   ```bash
   npm run db:push
   npm run db:seed
   ```
3. تشغيل السيرفر المحلي:
   ```bash
   npm run dev
   ```
4. افتح المتصفح على: `http://localhost:3000`

### بيانات لوحة التحكم الافتراضية (للتجربة المحلية)
* الرابط: `http://localhost:3000/admin`
* البريد الإلكتروني: `admin@riwaq.local`
* كلمة المرور: `riwaq-admin-2026`
*(يمكن تغييرها في ملف `.env` قبل النشر)*

## النشر المجاني المؤقت (Vercel + Neon PostgreSQL)

1. ارفع المشروع إلى مستودع على **GitHub**.
2. من [vercel.com](https://vercel.com) اختر **Add New Project** واستورد المستودع.
3. من تبويب **Storage** في Vercel أنشئ قاعدة بيانات **Neon (Serverless Postgres)** مجانية (يُضاف `DATABASE_URL` تلقائياً)، واختيارياً أنشئ **Vercel Blob** مجاني لتفعيل رفع ملفات PDF جديدة من لوحة التحكم.
4. أضف متغيرات البيئة التالية في إعدادات مشروع Vercel:
   * `SESSION_SECRET`: نص عشوائي طويل
   * `ADMIN_EMAIL`: بريد المشرف
   * `ADMIN_PASSWORD`: كلمة مرور قوية للمشرف
5. لتهيئة قاعدة البيانات السحابية ورفع كامل الكتب و«التحفة السنية» بضغطة واحدة من جهازك:
   ```bash
   DATABASE_URL="رابط_قاعدة_Neon" ADMIN_EMAIL="بريدك" ADMIN_PASSWORD="كلمة_مرورك" npm run db:bootstrap
   ```

## النشر على سيرفر VPS واحد (Docker Compose)

1. انسخ `.env.example` إلى `.env` وعدّل كلمات المرور والدومين (`DOMAIN` و `APP_URL`).
2. شغّل المنظومة كاملة (التطبيق + PostgreSQL + Caddy مع SSL تلقائي):
   ```bash
   docker compose up -d --build
   ```
3. نفّذ دفع قاعدة البيانات والبيانات الأولية داخل الحاوية لأول مرة:
   ```bash
   docker compose exec app npx drizzle-kit push
   docker compose exec app npm run db:seed
   ```
