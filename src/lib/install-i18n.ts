import type { Locale } from "./i18n";

/** How this browser installs the site when it has no one-tap prompt. */
export type InstallGuide = "ios" | "macSafari" | "firefoxDesktop" | "inApp" | "menu";

interface InstallMessages {
  desc: string;
  button: string;
  alreadyInstalled: string;
  steps: Record<InstallGuide, string[]>;
}

export const INSTALL_MESSAGES: Record<Locale, InstallMessages> = {
  ar: {
    desc: "افتحه من أيقونة على جهازك كأي تطبيق، واحفظ الكتب للدراسة بدون إنترنت.",
    button: "تثبيت التطبيق",
    alreadyInstalled: "مثبّت عندي",
    steps: {
      ios: [
        "اضغط زر المشاركة (المربّع والسهم ↑)، وقد تجده داخل زر النقاط ⋯.",
        "اختر «إضافة إلى الشاشة الرئيسية».",
        "اضغط «إضافة».",
      ],
      macSafari: ["افتح قائمة «ملف» (File) في أعلى الشاشة.", "اختر «إضافة إلى Dock»."],
      firefoxDesktop: ["افتح هذا الموقع في متصفح Chrome أو Edge.", "اضغط زر التثبيت الذي يظهر لك هناك."],
      inApp: [
        "افتح قائمة هذه الصفحة (⋮ أو ⋯).",
        "اختر «الفتح في المتصفح».",
        "اضغط زر التثبيت الذي يظهر لك هناك.",
      ],
      menu: ["افتح قائمة المتصفح (⋮ أو ☰).", "اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»."],
    },
  },
  fa: {
    desc: "آن را مثل هر برنامه‌ای از روی دستگاه خود باز کنید و کتاب‌ها را برای مطالعه آفلاین ذخیره کنید.",
    button: "نصب اپلیکیشن",
    alreadyInstalled: "نصب کرده‌ام",
    steps: {
      ios: [
        "دکمه اشتراک‌گذاری (مربع با فلش ↑) را بزنید؛ شاید داخل دکمه ⋯ باشد.",
        "«Add to Home Screen» را انتخاب کنید.",
        "«Add» را بزنید.",
      ],
      macSafari: ["منوی File را در بالای صفحه باز کنید.", "«Add to Dock» را انتخاب کنید."],
      firefoxDesktop: ["این سایت را در Chrome یا Edge باز کنید.", "دکمه نصب را که آنجا ظاهر می‌شود بزنید."],
      inApp: [
        "منوی این صفحه (⋮ یا ⋯) را باز کنید.",
        "«باز کردن در مرورگر» را انتخاب کنید.",
        "دکمه نصب را که آنجا ظاهر می‌شود بزنید.",
      ],
      menu: ["منوی مرورگر (⋮ یا ☰) را باز کنید.", "«نصب برنامه» یا «افزودن به صفحه اصلی» را بزنید."],
    },
  },
  en: {
    desc: "Open it from an icon like any other app, and save books to study offline.",
    button: "Install the app",
    alreadyInstalled: "Already installed",
    steps: {
      ios: [
        "Tap Share (the square with the ↑ arrow). It may be inside the ⋯ button.",
        "Choose “Add to Home Screen”.",
        "Tap “Add”.",
      ],
      macSafari: ["Open the File menu at the top of the screen.", "Choose “Add to Dock”."],
      firefoxDesktop: ["Open this site in Chrome or Edge.", "Press the install button that appears there."],
      inApp: [
        "Open this page's menu (⋮ or ⋯).",
        "Choose “Open in browser”.",
        "Press the install button that appears there.",
      ],
      menu: ["Open the browser menu (⋮ or ☰).", "Choose “Install app” or “Add to Home screen”."],
    },
  },
};
