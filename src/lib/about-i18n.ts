import type { Locale } from "./i18n";

const ar = {
  title: "من نحن",
  metaDescription: "رِواق منصة مجانية لمناهج الحوزة العلمية: شرح مفصّل، امتحانات، محاضرات، والكتب بصيغة PDF.",
  lead: "منصة مجانية لمناهج الحوزة العلمية",
  intro:
    "رِواق يجمع كتب الحوزة في مكان واحد، مرتّبة حسب الحوزة والمرحلة، حتى يجد الطالب كتب مرحلته بسهولة ويدرسها خطوة بخطوة.",
  goalTitle: "ماذا نقدّم",
  goals: [
    { title: "شرح مفصّل", body: "شرح الكتاب فقرة فقرة: النص، ثم معناه، ثم الأمثلة والإعراب والمصطلحات." },
    { title: "امتحانات", body: "أسئلة بعد كل درس وكل فصل، حتى يتأكد الطالب من فهمه." },
    { title: "محاضرات", body: "دروس صوتية ومرئية لأساتذة الحوزة، مربوطة بمواضيع الكتاب." },
    { title: "الكتاب PDF", body: "نسخة الكتاب داخل الموقع، تُقرأ وتُحفظ للقراءة بدون إنترنت." },
  ],
  reviewTitle: "المراجعة العلمية",
  reviewBody:
    "الشروح يراجعها أساتذة متخصصون، وتظهر علامة «تمت المراجعة» على ما راجعوه. وإذا وجدت خطأ، تستطيع الإبلاغ عنه من صفحة الدرس.",
  hawzasTitle: "الحوزات والمناهج المتوفرة",
  hawzasBody: "هذه الحوزات التي وصلنا إلى مناهجها حتى الآن:",
  booksCount: (n: number) => (n === 1 ? "كتاب واحد" : n === 2 ? "كتابان" : n <= 10 ? `${n} كتب` : `${n} كتاباً`),
  levelsLabel: "المستويات",
  addHawzaTitle: "حوزتك غير موجودة؟",
  addHawzaBody:
    "إذا كانت حوزتك أو مدرستك تدرّس منهجاً غير موجود هنا وتريد إضافته، تواصل معنا ونعمل على إضافته.",
  addHawzaMessage: "السلام عليكم، أريد إضافة حوزتنا إلى رِواق.\nاسم الحوزة: \nالمدينة: ",
  contactTitle: "تواصل معنا",
  contactBody: "لأي سؤال أو اقتراح أو تصحيح، أو إذا نسيت كلمة المرور.",
  whatsapp: "واتساب",
  call: "اتصال",
  telegram: "تلگرام",
  email: "البريد",
  contactSoon: "وسائل التواصل ستُضاف قريباً.",
  team: "فريق رِواق",
  free: "رِواق مجاني بالكامل، وسيبقى كذلك إن شاء الله.",
  browseHawza: "تصفّح",
  forgotWhatsapp: "راسلنا على واتساب",
  forgotMessage: (phone: string) => `السلام عليكم، نسيت كلمة المرور في رِواق.\nرقمي المسجّل: ${phone}`,
  aboutLink: "من نحن",
  contactLink: "تواصل معنا",
};

type AboutDict = typeof ar;

const fa: AboutDict = {
  title: "درباره ما",
  metaDescription: "رِواق سامانه‌ای رایگان برای متون درسی حوزه: شرح تفصیلی، آزمون، درس‌گفتار و کتاب PDF.",
  lead: "سامانه‌ای رایگان برای متون درسی حوزه علمیه",
  intro:
    "رِواق کتاب‌های حوزه را در یک جا، به ترتیب حوزه و مرحله گرد آورده تا طلبه کتاب‌های مرحله‌اش را آسان بیابد و گام‌به‌گام بخواند.",
  goalTitle: "چه ارائه می‌دهیم",
  goals: [
    { title: "شرح تفصیلی", body: "شرح بند به بند کتاب: متن، معنا، مثال‌ها، اعراب و اصطلاحات." },
    { title: "آزمون", body: "پرسش پس از هر درس و هر فصل برای اطمینان از فهم." },
    { title: "درس‌گفتار", body: "درس‌های صوتی و تصویری اساتید حوزه، مرتبط با موضوعات کتاب." },
    { title: "کتاب PDF", body: "نسخه کتاب درون سایت، قابل ذخیره برای خواندن بدون اینترنت." },
  ],
  reviewTitle: "بازبینی علمی",
  reviewBody:
    "شرح‌ها را اساتید متخصص بازبینی می‌کنند و نشان «بازبینی شد» روی آن‌ها می‌آید. اگر خطایی دیدید، از صفحه درس گزارش دهید.",
  hawzasTitle: "حوزه‌ها و برنامه‌های موجود",
  hawzasBody: "حوزه‌هایی که تاکنون به برنامه درسی‌شان رسیده‌ایم:",
  booksCount: (n: number) => `${n} کتاب`,
  levelsLabel: "سطوح",
  addHawzaTitle: "حوزه شما نیست؟",
  addHawzaBody: "اگر حوزه یا مدرسه شما برنامه‌ای دارد که اینجا نیست و می‌خواهید افزوده شود، با ما تماس بگیرید.",
  addHawzaMessage: "سلام علیکم، می‌خواهم حوزه ما به رِواق افزوده شود.\nنام حوزه: \nشهر: ",
  contactTitle: "تماس با ما",
  contactBody: "برای هر پرسش، پیشنهاد یا اصلاح، یا اگر رمز را فراموش کرده‌اید.",
  whatsapp: "واتساپ",
  call: "تماس",
  telegram: "تلگرام",
  email: "ایمیل",
  contactSoon: "راه‌های تماس به‌زودی افزوده می‌شود.",
  team: "گروه رِواق",
  free: "رِواق کاملاً رایگان است و ان‌شاءالله رایگان می‌ماند.",
  browseHawza: "مرور",
  forgotWhatsapp: "در واتساپ پیام دهید",
  forgotMessage: (phone: string) => `سلام علیکم، رمز رِواق را فراموش کرده‌ام.\nشماره ثبت‌شده: ${phone}`,
  aboutLink: "درباره ما",
  contactLink: "تماس با ما",
};

const en: AboutDict = {
  title: "About us",
  metaDescription: "Riwaq is a free platform for Hawza curricula: detailed explanations, quizzes, lectures and PDF books.",
  lead: "A free platform for Hawza curricula",
  intro:
    "Riwaq gathers the seminary's books in one place, organized by seminary and stage, so students can find their stage's books and study them step by step.",
  goalTitle: "What we offer",
  goals: [
    { title: "Detailed explanations", body: "Paragraph-by-paragraph: the text, its meaning, examples, grammatical analysis and terms." },
    { title: "Quizzes", body: "Questions after every lesson and chapter to check understanding." },
    { title: "Lectures", body: "Audio and video lessons by seminary teachers, linked to the book's topics." },
    { title: "PDF books", body: "The book inside the site, saveable for offline reading." },
  ],
  reviewTitle: "Scholarly review",
  reviewBody:
    "Explanations are reviewed by specialist teachers and marked “Reviewed”. If you find a mistake, report it from the lesson page.",
  hawzasTitle: "Seminaries and curricula",
  hawzasBody: "The seminaries whose curricula we have covered so far:",
  booksCount: (n: number) => (n === 1 ? "1 book" : `${n} books`),
  levelsLabel: "Levels",
  addHawzaTitle: "Your seminary isn't here?",
  addHawzaBody: "If your seminary or school teaches a curriculum that isn't here and you'd like it added, get in touch.",
  addHawzaMessage: "Hello, I'd like our seminary added to Riwaq.\nSeminary: \nCity: ",
  contactTitle: "Contact us",
  contactBody: "For questions, suggestions or corrections, or if you forgot your password.",
  whatsapp: "WhatsApp",
  call: "Call",
  telegram: "Telegram",
  email: "Email",
  contactSoon: "Contact details will be added soon.",
  team: "The Riwaq team",
  free: "Riwaq is completely free, and will stay that way.",
  browseHawza: "Browse",
  forgotWhatsapp: "Message us on WhatsApp",
  forgotMessage: (phone: string) => `Hello, I forgot my Riwaq password.\nMy registered number: ${phone}`,
  aboutLink: "About us",
  contactLink: "Contact us",
};

export const ABOUT_MESSAGES: Record<Locale, AboutDict> = { ar, fa, en };
