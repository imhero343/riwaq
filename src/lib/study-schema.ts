import { z } from "zod";
import { normalizeArabic } from "./arabic";
import { studyContentSchema } from "./study-content";
import type { QuizQuestionPayload } from "@/db/schema";

const difficultySchema = z.enum(["easy", "medium", "hard"]).default("medium");

const mcqQuestionInputSchema = z.object({
  type: z.literal("mcq"),
  difficulty: difficultySchema.optional(),
  question: z.string().min(3, "نص السؤال مطلوب"),
  options: z.array(z.string().min(1)).min(2, "يجب توفير خيارين على الأقل").max(6),
  correct_index: z.number().int().min(0),
  explanation: z.string().optional().nullable(),
});

const trueFalseQuestionInputSchema = z.object({
  type: z.literal("true_false"),
  difficulty: difficultySchema.optional(),
  question: z.string().min(3, "نص السؤال مطلوب"),
  correct_answer: z.boolean(),
  explanation: z.string().optional().nullable(),
});

// Accepts blanks as either ["كلمة1", "كلمة2"] OR [["كلمة1", "بديل"], ["كلمة2"]]
const fillBlankSlotSchema = z.union([
  z.string().min(1).transform((s) => [s.trim()]),
  z.array(z.string().min(1)).min(1).transform((arr) => arr.map((s) => s.trim())),
]);

const fillBlankQuestionInputSchema = z.object({
  type: z.literal("fill_blank"),
  difficulty: difficultySchema.optional(),
  question: z.string().min(3, "نص جملة الفراغات مطلوب"),
  blanks: z.array(fillBlankSlotSchema).min(1, "يجب تحديد إجابة فراغ واحد على الأقل"),
  explanation: z.string().optional().nullable(),
});

// Accepts accepted_answers: string[] OR fallback correct_answer: string
const shortAnswerQuestionInputSchema = z.object({
  type: z.literal("short_answer"),
  difficulty: difficultySchema.optional(),
  question: z.string().min(3, "نص السؤال مطلوب"),
  accepted_answers: z.array(z.string().min(1)).optional(),
  correct_answer: z.string().min(1).optional(),
  explanation: z.string().optional().nullable(),
});

export const studyQuestionInputSchema = z.discriminatedUnion("type", [
  mcqQuestionInputSchema,
  trueFalseQuestionInputSchema,
  fillBlankQuestionInputSchema,
  shortAnswerQuestionInputSchema,
]);

export type StudyQuestionInput = z.infer<typeof studyQuestionInputSchema>;

const termSchema = z.object({
  term: z.string().min(1),
  definition: z.string().min(1),
});

const keySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, "المفتاح يجب أن يكون حروفاً لاتينية أو أرقاماً")
  .optional();

const topicInputSchema = z.object({
  // Optional stable id; defaults to "<chapterKey>-t<n>"
  key: keySchema,
  order: z.number().int().optional(),
  title: z.string().min(2, "عنوان الموضوع مطلوب"),
  page_start: z.number().int().positive().optional().nullable(),
  page_end: z.number().int().positive().optional().nullable(),
  original_text: z.string().optional().nullable(),
  summary: z.string().optional().nullable(),
  // Empty for index-only books (chapters/topics to hang lectures on, no commentary yet).
  explanation: z.string().optional().default(""),
  key_points: z.array(z.string().min(1)).optional().default([]),
  terms: z.array(termSchema).optional().default([]),
  questions: z.array(studyQuestionInputSchema).optional().default([]),
  // Optional paragraph-by-paragraph content; the flat fields above stay as a fallback.
  content: studyContentSchema.optional().nullable(),
});

const chapterInputSchema = z.object({
  // Optional stable id; defaults to "c<n>"
  key: keySchema,
  order: z.number().int().optional(),
  volume_number: z.number().int().positive().optional().nullable(),
  title: z.string().min(2, "عنوان الفصل مطلوب"),
  summary: z.string().optional().nullable(),
  page_start: z.number().int().positive().optional().nullable(),
  topics: z.array(topicInputSchema).min(1, "يجب أن يحتوي كل فصل على موضوع واحد على الأقل"),
  exam_questions: z.array(studyQuestionInputSchema).optional().default([]),
});

export const riwaqStudyPackageSchema = z.object({
  schema_version: z.string().optional().default("riwaq-study-v1"),
  language: z.enum(["ar", "fa", "en"]).optional(),
  volume_number: z.number().int().positive().optional().nullable(),
  overview: z.string().optional().nullable(),
  chapters: z.array(chapterInputSchema).min(1, "يجب أن يحتوي الملف على فصل واحد على الأقل"),
  book_exam_questions: z.array(studyQuestionInputSchema).optional().default([]),
});

export type RiwaqStudyPackage = z.infer<typeof riwaqStudyPackageSchema>;

export interface NormalizedDbQuestion {
  type: "mcq" | "true_false" | "fill_blank" | "short_answer";
  difficulty: "easy" | "medium" | "hard";
  question: string;
  payload: QuizQuestionPayload;
  explanation: string | null;
}

export function normalizeQuestionForDb(q: StudyQuestionInput): NormalizedDbQuestion {
  const difficulty = q.difficulty ?? "medium";
  const explanation = q.explanation?.trim() || null;

  switch (q.type) {
    case "mcq": {
      const safeIndex =
        q.correct_index >= 0 && q.correct_index < q.options.length
          ? q.correct_index
          : 0;
      return {
        type: "mcq",
        difficulty,
        question: q.question.trim(),
        payload: {
          options: q.options.map((o) => o.trim()),
          correctIndex: safeIndex,
        },
        explanation,
      };
    }
    case "true_false":
      return {
        type: "true_false",
        difficulty,
        question: q.question.trim(),
        payload: { correctAnswer: q.correct_answer },
        explanation,
      };
    case "fill_blank":
      return {
        type: "fill_blank",
        difficulty,
        question: q.question.trim(),
        payload: { blanks: q.blanks },
        explanation,
      };
    case "short_answer": {
      const list =
        q.accepted_answers && q.accepted_answers.length > 0
          ? q.accepted_answers.map((s) => s.trim()).filter(Boolean)
          : q.correct_answer
          ? [q.correct_answer.trim()]
          : [];
      return {
        type: "short_answer",
        difficulty,
        question: q.question.trim(),
        payload: { acceptedAnswers: list },
        explanation,
      };
    }
  }
}

export interface StudyPackageSummary {
  chaptersCount: number;
  topicsCount: number;
  questionsCount: number;
  byType: Record<"mcq" | "true_false" | "fill_blank" | "short_answer", number>;
}

/**
 * Cleans markdown code fences (```json ... ```) often included by AI chats,
 * parses JSON, validates with Zod, and verifies blank-slot consistency.
 */
export function parseRiwaqStudyJson(rawInput: string):
  | { ok: true; data: RiwaqStudyPackage; summary: StudyPackageSummary }
  | { ok: false; error: string } {
  let cleaned = rawInput.trim();
  // Strip optional UTF-8 BOM
  cleaned = cleaned.replace(/^\uFEFF/, "");
  // Strip wrapping markdown code fence if pasted directly from ChatGPT / Gemini
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(cleaned);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return {
      ok: false,
      error: `صيغة JSON غير صالحة — تأكد من عدم وجود فاصلة زائدة أو نص خارج الأقواس (${msg})`,
    };
  }

  const result = riwaqStudyPackageSchema.safeParse(parsedRaw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const pathStr = issue?.path?.length ? ` (${issue.path.join(" → ")})` : "";
    return {
      ok: false,
      error: `خطأ في هيكل الملف${pathStr}: ${issue?.message ?? "بيانات غير مكتملة"}`,
    };
  }

  const data = result.data;
  const byType: StudyPackageSummary["byType"] = {
    mcq: 0,
    true_false: 0,
    fill_blank: 0,
    short_answer: 0,
  };
  let topicsCount = 0;
  let questionsCount = 0;

  const inspectQuestion = (q: StudyQuestionInput, loc: string): string | null => {
    if (q.type === "mcq" && q.correct_index >= q.options.length) {
      return `${loc}: قيمة correct_index (${q.correct_index}) خارج نطاق الخيارات (${q.options.length})`;
    }
    if (q.type === "fill_blank") {
      const blanksInText = (q.question.match(/_{3,}/g) ?? []).length;
      if (blanksInText === 0) {
        return `${loc}: سؤال الفراغات يجب أن يحتوي على رمز ___ مكان الفراغ`;
      }
      if (blanksInText !== q.blanks.length) {
        return `${loc}: عدد الفراغات في الجملة (${blanksInText}) لا يطابق عدد إجابات blanks (${q.blanks.length})`;
      }
    }
    if (q.type === "short_answer") {
      const hasAnswers =
        (q.accepted_answers && q.accepted_answers.some((s) => s.trim().length > 0)) ||
        Boolean(q.correct_answer?.trim());
      if (!hasAnswers) {
        return `${loc}: يجب تحديد الإجابة النموذجية في accepted_answers`;
      }
    }
    byType[q.type]++;
    questionsCount++;
    return null;
  };

  for (let ci = 0; ci < data.chapters.length; ci++) {
    const ch = data.chapters[ci];
    for (let ti = 0; ti < ch.topics.length; ti++) {
      const tp = ch.topics[ti];
      topicsCount++;
      for (let qi = 0; qi < tp.questions.length; qi++) {
        const err = inspectQuestion(
          tp.questions[qi],
          `الفصل ${ci + 1} ← الموضوع ${ti + 1} ← السؤال ${qi + 1}`
        );
        if (err) return { ok: false, error: err };
      }
    }
    for (let qi = 0; qi < ch.exam_questions.length; qi++) {
      const err = inspectQuestion(
        ch.exam_questions[qi],
        `امتحان الفصل ${ci + 1} ← السؤال ${qi + 1}`
      );
      if (err) return { ok: false, error: err };
    }
  }

  for (let qi = 0; qi < data.book_exam_questions.length; qi++) {
    const err = inspectQuestion(
      data.book_exam_questions[qi],
      `امتحان الكتاب الشامل ← السؤال ${qi + 1}`
    );
    if (err) return { ok: false, error: err };
  }

  return {
    ok: true,
    data,
    summary: {
      chaptersCount: data.chapters.length,
      topicsCount,
      questionsCount,
      byType,
    },
  };
}

/**
 * Exact Arabic word/phrase matching for fill_blank & short_answer:
 * strips punctuation, tashkeel, tatweel, normalizes hamza/teh-marbuta/alef-maksura
 * and whitespace while strictly requiring full word match with one of acceptedAnswers.
 */
export function normalizeForExactGrade(text: string): string {
  return normalizeArabic(
    text
      .replace(/[.,،؛:؟?!«»"'()[\]{}\-–—]/g, " ")
      .replace(/\s+/g, " ")
  );
}

export function isArabicAnswerMatch(
  userInput: string,
  acceptedAnswers: string[]
): boolean {
  const normUser = normalizeForExactGrade(userInput);
  if (!normUser) return false;
  return acceptedAnswers.some((ans) => normalizeForExactGrade(ans) === normUser);
}

export const QUESTION_TYPE_LABELS: Record<
  "mcq" | "true_false" | "fill_blank" | "short_answer",
  string
> = {
  mcq: "اختيار من متعدد",
  true_false: "صح أو خطأ",
  fill_blank: "أكمل الفراغ",
  short_answer: "إجابة دقيقة",
};

export const RIWAQ_AI_STUDY_PROMPT = `اقرأ ملف الـ PDF الحوزوي المرفق (أو الفصل المحدد منه)، وأنشئ لي ملف JSON صالحاً 100% ومطابقاً تماماً للمخطط التالي بدون أي نص إضافي خارجه:

{
  "schema_version": "riwaq-study-v1",
  "volume_number": 1,
  "overview": "نبذة منهجية عن الكتاب أو هذا الجزء",
  "chapters": [
    {
      "order": 1,
      "title": "عنوان الفصل",
      "summary": "ملخص مختصر للفصل",
      "page_start": 1,
      "topics": [
        {
          "order": 1,
          "title": "عنوان الموضوع في الفهرست",
          "page_start": 1,
          "page_end": 5,
          "original_text": "عبارة قصيرة مهمة من المتن الأصلي إن وجدت",
          "summary": "خلاصة مركزة بسطرين",
          "explanation": "شرح تعليمي وافٍ وواضح بلغة حوزوية رصينة مع عناوين فرعية وأمثلة بصيغة Markdown",
          "key_points": ["نقطة رئيسية 1", "نقطة رئيسية 2"],
          "terms": [{ "term": "المصطلح", "definition": "التعريف الدقيق" }],
          "questions": [
            {
              "type": "mcq",
              "difficulty": "easy",
              "question": "نص سؤال الاختيار من متعدد؟",
              "options": ["خيار 1", "خيار 2", "خيار 3", "خيار 4"],
              "correct_index": 0,
              "explanation": "تعليل الإجابة الصحيحة"
            },
            {
              "type": "true_false",
              "difficulty": "easy",
              "question": "عبارة صح أو خطأ",
              "correct_answer": true,
              "explanation": "تعليل الإجابة"
            },
            {
              "type": "fill_blank",
              "difficulty": "medium",
              "question": "جملة تحتوي ___ و ___ في موضع الفراغ.",
              "blanks": [["إجابة الفراغ الأول"], ["إجابة الفراغ الثاني"]],
              "explanation": "تعليل الإجابة"
            },
            {
              "type": "short_answer",
              "difficulty": "medium",
              "question": "سؤال تكون إجابته كلمة أو عبارة محددة مطابقة للنموذج؟",
              "accepted_answers": ["الجواب النموذجي", "صيغة بديلة مقبولة إن وجدت"],
              "explanation": "تعليل الإجابة"
            }
          ]
        }
      ],
      "exam_questions": []
    }
  ],
  "book_exam_questions": []
}

قواعد إلزامية:
1. التزم بدقة بفهرس ومباحث الكتاب الحوزوي ولا تخترع مواضيع غير موجودة فيه.
2. نوّع الأسئلة في كل موضوع بين الأنواع الأربعة (mcq, true_false, fill_blank, short_answer) بمعدل 4-6 أسئلة لكل موضوع، مع تعليل دقيق لكل سؤال.
3. في fill_blank استخدم ___ (ثلاث شرطات سفلية) مكان كل فراغ، واجعل عدد عناصر blanks مساوياً تماماً لعدد ___ في الجملة.
4. في short_answer أضف الإجابة النموذجية الدقيقة في accepted_answers مع الصيغ الشائعة المطابقة كوجود «ال» أو عدمها.
5. في mcq اجعل options أربعة خيارات دائماً وcorrect_index من 0 إلى 3.
6. أخرج كود JSON صالح فقط جاهزاً للحفظ كملف .json.`;

export function getRiwaqAiStudyPrompt(lang: "ar" | "fa" | "en"): string {
  if (lang === "ar") return RIWAQ_AI_STUDY_PROMPT;

  if (lang === "fa") {
    return `فایل PDF کتاب حوزوی پیوست‌شده (یا فصل مشخص‌شده از آن) را مطالعه کن و یک فایل JSON کاملاً معتبر و ۱۰۰٪ منطبق با ساختار زیر به زبان فارسی روان و علمی حوزوی تولید کن (بدون هیچ متن اضافه‌ای خارج از JSON):

{
  "schema_version": "riwaq-study-v1",
  "language": "fa",
  "volume_number": 1,
  "overview": "معرفی کوتاه و روشمند درباره این کتاب یا جلد به فارسی",
  "chapters": [
    {
      "order": 1,
      "title": "عنوان فصل به فارسی",
      "summary": "خلاصه کوتاه فصل",
      "page_start": 1,
      "topics": [
        {
          "order": 1,
          "title": "عنوان مبحث مطابق فهرست کتاب",
          "page_start": 1,
          "page_end": 5,
          "original_text": "عبارت کوتاه و مهم از متن اصلی عربی کتاب (در صورت وجود)",
          "summary": "چکیده دوخطی مبحث به فارسی",
          "explanation": "شرح آموزشی کامل و دقیق به فارسی با تیترهای فرعی (###) و مثال‌ها در قالب Markdown",
          "key_points": ["نکته کلیدی ۱", "نکته کلیدی ۲"],
          "terms": [{ "term": "اصطلاح", "definition": "تعریف دقیق به فارسی" }],
          "questions": [
            {
              "type": "mcq",
              "difficulty": "easy",
              "question": "متن سؤال چهارگزینه‌ای؟",
              "options": ["گزینه ۱", "گزینه ۲", "گزینه ۳", "گزینه ۴"],
              "correct_index": 0,
              "explanation": "توضیح پاسخ صحیح"
            },
            {
              "type": "true_false",
              "difficulty": "easy",
              "question": "عبارت صحیح یا غلط",
              "correct_answer": true,
              "explanation": "توضیح پاسخ"
            },
            {
              "type": "fill_blank",
              "difficulty": "medium",
              "question": "جمله‌ای شامل ___ و ___ در جای خالی.",
              "blanks": [["پاسخ جای خالی اول"], ["پاسخ جای خالی دوم"]],
              "explanation": "توضیح پاسخ"
            },
            {
              "type": "short_answer",
              "difficulty": "medium",
              "question": "سؤالی که پاسخ آن یک واژه یا عبارت دقیق است؟",
              "accepted_answers": ["پاسخ نمونه", "صورت جایگزین مجاز"],
              "explanation": "توضیح پاسخ"
            }
          ]
        }
      ],
      "exam_questions": []
    }
  ],
  "book_exam_questions": []
}

قوانین الزامی:
1. دقیقاً به فهرست و مباحث کتاب پایبند باش و مبحث جدید نساز.
2. در هر مبحث ۴ تا ۶ سؤال متنوع از هر چهار نوع (mcq, true_false, fill_blank, short_answer) با توضیح دقیق طراحی کن.
3. در fill_blank از ___ (سه زیرخط) استفاده کن و تعداد عناصر blanks دقیقاً برابر با تعداد ___ باشد.
4. در mcq همیشه ۴ گزینه قرار بده و correct_index از 0 تا 3 باشد.
5. فقط کد JSON معتبر و آماده ذخیره خروجی بده.`;
  }

  return `Read the attached Hawza textbook PDF (or specified chapter) and generate a 100% valid JSON file strictly following this schema in clear scholarly English (with no extra text outside the JSON):

{
  "schema_version": "riwaq-study-v1",
  "language": "en",
  "volume_number": 1,
  "overview": "Concise methodological overview of this book or volume in English",
  "chapters": [
    {
      "order": 1,
      "title": "Chapter title in English",
      "summary": "Brief chapter summary",
      "page_start": 1,
      "topics": [
        {
          "order": 1,
          "title": "Topic title matching the book index",
          "page_start": 1,
          "page_end": 5,
          "original_text": "Key classical Arabic excerpt from the primary text if applicable",
          "summary": "Two-line topic summary",
          "explanation": "Thorough, clear instructional explanation in Markdown with ### subheadings and examples",
          "key_points": ["Key takeaway 1", "Key takeaway 2"],
          "terms": [{ "term": "Technical term", "definition": "Precise scholarly definition" }],
          "questions": [
            {
              "type": "mcq",
              "difficulty": "easy",
              "question": "Multiple-choice question text?",
              "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
              "correct_index": 0,
              "explanation": "Explanation of the correct answer"
            },
            {
              "type": "true_false",
              "difficulty": "easy",
              "question": "True or false statement.",
              "correct_answer": true,
              "explanation": "Reason why it is true or false"
            },
            {
              "type": "fill_blank",
              "difficulty": "medium",
              "question": "A sentence containing ___ and ___ as blanks.",
              "blanks": [["First answer", "Alternate answer"], ["Second answer"]],
              "explanation": "Explanation of the blanks"
            },
            {
              "type": "short_answer",
              "difficulty": "medium",
              "question": "Question requiring a concise exact term or phrase?",
              "accepted_answers": ["Model answer", "Accepted variant"],
              "explanation": "Explanation of the answer"
            }
          ]
        }
      ],
      "exam_questions": []
    }
  ],
  "book_exam_questions": []
}

Mandatory rules:
1. Strictly follow the actual table of contents and discussions of the textbook.
2. Include 4–6 balanced questions per topic spanning all four types (mcq, true_false, fill_blank, short_answer) with clear explanations.
3. For fill_blank use ___ (three underscores) for each blank and ensure blanks.length equals the number of ___ markers.
4. For mcq always provide 4 options with correct_index from 0 to 3.
5. Output ONLY valid JSON ready to save as a .json file.`;
}

export const SAMPLE_MANTIQ_STUDY_PACKAGE = {
  schema_version: "riwaq-study-v1",
  volume_number: 1,
  overview:
    "يضع الجزء الأول من كتاب المنطق للشيخ محمد رضا المظفر الأسس المعرفية لعلم المنطق: الحاجة إليه، أقسام العلم والتصور والتصديق، ثم مباحث الألفاظ والدلالة والكلي والجزئي تمهيداً لباب المعرّف.",
  chapters: [
    {
      order: 1,
      title: "المدخل: الحاجة إلى المنطق وأقسام العلم",
      summary:
        "توضيح ماهية التفكير الإنساني والحاجة إلى علم المنطق كآلة قانونية، ثم تقسيم العلم الحصولي إلى تصور وتصديق وبيان الجهل وأقسامه.",
      page_start: 11,
      topics: [
        {
          order: 1,
          title: "الحاجة إلى المنطق وتعريفه",
          page_start: 11,
          page_end: 16,
          original_text:
            "المنطق: آلة قانونية تعصم مراعاتها الذهن عن الخطأ في الفكر.",
          summary:
            "المنطق علم آلي يضبط قواعد التفكير السليم، وتتحقق العصمة من الخطأ عند مراعاة قواعده وتطبيقها عملياً لا بمجرد حفظها.",
          explanation:
            "### لماذا نحتاج إلى علم المنطق؟\nخلق الله الإنسان مفطوراً على التفكير، لكن الفطرة وحدها لا تضمن سلامة الفكر من الخطأ والمغالطات عند معالجة المسائل العلمية المعقدة؛ تماماً كما ينطق الإنسان بالفطرة لكنه يحتاج إلى علم النحو لصيانة لسانه عن اللحن.\n\n### تحليل قيود التعريف\n- **آلة:** المنطق ليس علماً مقصوداً لذاته فحسب، بل هو وسيلة وأداة تضبط سائر العلوم كالفقه والأصول والفلسفة.\n- **قانونية:** قواعده كلية عامة تنطبق على جميع مجالات التفكير الاستدلالي.\n- **مراعاتها:** لم يقل المصنف «تعصم الذهن» مطلقاً، بل قيّدها بـ «مراعاتها»؛ لأن كثيراً من دارسي المنطق يخطئون حين يغفلون عن تطبيق قواعده أثناء البحث.",
          key_points: [
            "المنطق من علوم الآلة التي تُدرس لضبط العلوم الأخرى.",
            "العصمة عن الخطأ الفكري مشروطة بمراعاة القواعد وتطبيقها عملياً.",
            "نسبة علم المنطق إلى الفكر كنسبة علم النحو إلى اللسان.",
          ],
          terms: [
            {
              term: "علم الآلة",
              definition:
                "العلم الذي يُطلب ليكون أداة ووسيلة لضبط علوم أخرى مثل المنطق والنحو وأصول الفقه.",
            },
            {
              term: "الفكر",
              definition:
                "إجراء عملية عقلية في المعلومات الحاضرة لأجل الوصول إلى كشف المجهول.",
            },
          ],
          questions: [
            {
              type: "mcq" as const,
              difficulty: "easy" as const,
              question: "ما المقصود بقيد «مراعاتها» في تعريف علم المنطق؟",
              options: [
                "حفظ متن كتاب المنطق دون فهم",
                "تطبيق القواعد المنطقية وملاحظتها عملياً عند التفكير",
                "دراسة المنطق في مرحلة السطوح العالية",
                "الاقتصار على مباحث الألفاظ فقط",
              ],
              correct_index: 1,
              explanation:
                "لأن مجرد تعلم القواعد لا يمنع الخطأ تلقائياً ما لم يراعِها المفكر ويطبّقها عند الاستدلال.",
            },
            {
              type: "true_false" as const,
              difficulty: "easy" as const,
              question:
                "يُعدّ علم المنطق من العلوم المقاصدية التي لا علاقة لها بضبط العلوم الأخرى.",
              correct_answer: false,
              explanation:
                "خطأ؛ بل المنطق من أبرز علوم الآلة التي تضبط سائر العلوم الاستدلالية.",
            },
            {
              type: "fill_blank" as const,
              difficulty: "medium" as const,
              question: "المنطق هو ___ تعصم مراعاتها ___ عن الخطأ في الفكر.",
              blanks: [
                ["آلة قانونية", "الة قانونية"],
                ["الذهن", "العقل"],
              ],
              explanation:
                "التعريف المشهور للمنطق: «آلة قانونية تعصم مراعاتها الذهن عن الخطأ في الفكر».",
            },
            {
              type: "short_answer" as const,
              difficulty: "medium" as const,
              question:
                "بأي علم لغوي شبّه الشيخ المظفر نسبة علم المنطق إلى الفكر؟",
              accepted_answers: ["النحو", "علم النحو"],
              explanation:
                "شبّهه بعلم النحو؛ فالنحو يعصم اللسان عن الخطأ في المقال والمنطق يعصم الذهن عن الخطأ في الفكر.",
            },
          ],
        },
        {
          order: 2,
          title: "العلم وأقسامه: التصور والتصديق",
          page_start: 17,
          page_end: 24,
          original_text:
            "العلم: انطباع صورة الشيء في الذهن، وهو إما تصور ساذج أو تصديق مقرون بالحكم.",
          summary:
            "ينقسم العلم الحصولي إلى تصور (إدراك مجرد بلا حكم) وتصديق (إدراك مقترن بحكم وإذعان بالثبوت أو النفي).",
          explanation:
            "### حقيقة العلم الحصولي\nإذا قابلت مرآة صافيةً شجرةً انطبعت صورة الشجرة فيها؛ كذلك الذهن البشري تنطبع فيه صور الأشياء ومعانيها، وهذا الحضور الذهني للصورة هو **العلم الحصولي**.\n\n### قسما العلم الحصولي\n1. **التصور:** إدراك الشيء من دون حكم عليه بنفي أو إثبات؛ ويدخل فيه تصور المفردات مثل «إنسان» وتصور الجمل الإنشائية وحتى الجمل الخبرية التي يشك الإنسان في صدقها.\n2. **التصديق:** إدراك يتضمن حكماً وإذعاناً بوقوع النسبة الخبرية أو عدم وقوعها؛ مثل الجزم بأن «الكل أعظم من الجزء» أو «الشمس طالعة».\n\n### ضابط التمييز العملي\nاسأل نفسك: هل في ذهني حكم وإذعان؟ إن وجد الإذعان فهو **تصديق**، وإن انعدم (ولو كان المفهوم مركباً) فهو **تصور**.",
          key_points: [
            "العلم الحضوري هو حضور نفس المعلوم لدى العالم كعلم النفس بذاتها وألمها.",
            "التصور إدراك ساذج خالٍ من الحكم والإذعان.",
            "القضية المشكوكة تبقى في دائرة التصور ولا تصير تصديقاً إلا عند الإذعان.",
          ],
          terms: [
            {
              term: "التصور",
              definition: "إدراك الشيء مجرداً من دون حكم عليه بنفي أو إثبات.",
            },
            {
              term: "التصديق",
              definition:
                "إدراك يتضمن حكماً وإذعاناً بوقوع النسبة أو لا وقوعها.",
            },
          ],
          questions: [
            {
              type: "mcq" as const,
              difficulty: "medium" as const,
              question:
                "إذا سمعت جملة «في كوكب المريخ ماء جارٍ» وتردّدت في صدقها، فإدراكك لها يُسمّى:",
              options: [
                "تصديقاً يقينياً",
                "تصوراً لا تصديقاً",
                "علماً حضورياً",
                "قياساً برهانياً",
              ],
              correct_index: 1,
              explanation:
                "لأن التردد والشك ينفيان الحكم والإذعان، فيبقى الإدراك في مرتبة التصور.",
            },
            {
              type: "fill_blank" as const,
              difficulty: "easy" as const,
              question:
                "ينقسم العلم الحصولي إلى قسمين هما ___ و ___.",
              blanks: [
                ["التصور", "تصور"],
                ["التصديق", "تصديق"],
              ],
              explanation:
                "قسما العلم الحصولي في المنطق هما التصور والتصديق.",
            },
            {
              type: "short_answer" as const,
              difficulty: "medium" as const,
              question:
                "ماذا يُسمى إدراك الإنسان لنفسه أو لألمه وجوعه دون واسطة صورة ذهنية؟",
              accepted_answers: ["العلم الحضوري", "الحضوري", "علم حضوري"],
              explanation:
                "لأن نفس المعلوم (الألم أو الجوع) حاضر بذاته لدى النفس العالمة دون توسط صورة.",
            },
          ],
        },
      ],
      exam_questions: [
        {
          type: "mcq" as const,
          difficulty: "hard" as const,
          question:
            "كيف يرتبط انقسام العلم إلى تصور وتصديق بأبواب علم المنطق الرئيسية؟",
          options: [
            "المنطق يبحث في التصورات فقط دون التصديقات",
            "المعرّف يوصل إلى التصور المجهول والحجة توصل إلى التصديق المجهول",
            "الحجة توصل إلى التصور والمعرّف يوصل إلى التصديق",
            "لا علاقة بين انقسام العلم وأبواب المنطق",
          ],
          correct_index: 1,
          explanation:
            "المقصدان الأساسيان في المنطق هما: باب المعرّف (لكشف المجهول التصوري) وباب الحجة والقياس (لكشف المجهول التصديقي).",
        },
      ],
    },
    {
      order: 2,
      title: "الباب الأول: مباحث الألفاظ والدلالة",
      summary:
        "بيان سبب بحث المناطقة في الألفاظ، وحقيقة الدلالة وأقسامها (العقلية والطبعية والوضعية)، والدلالة اللفظية الوضعية الثلاث.",
      page_start: 27,
      topics: [
        {
          order: 1,
          title: "الدلالة وأقسامها الثلاثة",
          page_start: 27,
          page_end: 33,
          original_text:
            "الدلالة: كون الشيء بحالة إذا علمت بوجوده انتقل ذهنك إلى وجود شيء آخر.",
          summary:
            "الدلالة انتقال الذهن من العلم بالشيء (الدال) إلى العلم بآخر (المدلول)، وتنقسم حسب منشأ الملازمة إلى عقلية وطبعية ووضعية.",
          explanation:
            "### تعريف الدلالة\nكلما كانت هناك ملازمة بين أمرين بحيث إذا علمت بوجود الأول انتقل ذهنك إلى الثاني، سُمّي الأول **دالاً** والثاني **مدلولاً** وهذه الحالة **دلالة**.\n\n### أقسام الدلالة بحسب منشأ الملازمة\n1. **الدلالة العقلية:** منشؤها ملازمة ذاتية حقيقية بين الدال والمدلول (كدلالة الدخان على النار، ودلالة الأثر على المؤثر).\n2. **الدلالة الطبعية:** منشؤها طبع الإنسان ومزاجه (كدلالة «آخ» عند التألم، أو احمرار الوجه عند الخجل).\n3. **الدلالة الوضعية:** منشؤها التواضع والاصطلاح والتعيين (كدلالة الألفاظ على معانيها، وإشارات المرور على الوقوف والانطلاق).",
          key_points: [
            "الدلالة العقلية تقوم على ملازمة واقعية ذاتية كالعلية.",
            "الدلالة الطبعية قد تختلف باختلاف طباع الأفراد وعاداتهم.",
            "الدلالة الوضعية هي المقصودة أساساً في مباحث الألفاظ المنطقية.",
          ],
          terms: [
            {
              term: "الدال",
              definition: "الشيء المعلوم أولاً الذي ينقل الذهن إلى غيره.",
            },
            {
              term: "المدلول",
              definition: "الشيء الذي ينتقل إليه الذهن بسبب العلم بالدال.",
            },
          ],
          questions: [
            {
              type: "mcq" as const,
              difficulty: "easy" as const,
              question: "دلالة وجود الدخان على وجود النار تُعدّ مثالاً على الدلالة:",
              options: ["الوضعية", "الطبعية", "العقلية", "الالتزامية فقط"],
              correct_index: 2,
              explanation:
                "لأن الملازمة بين النار والدخان ملازمة واقعية ذاتية يدركها العقل (العلة والمعلول).",
            },
            {
              type: "true_false" as const,
              difficulty: "easy" as const,
              question:
                "دلالة إشارات المرور الضوئية على الوقوف والسير تُعدّ من الدلالة الطبعية.",
              correct_answer: false,
              explanation:
                "خطأ؛ بل هي دلالة وضعية غير لفظية نشأت من الاصطلاح والتواضع.",
            },
            {
              type: "short_answer" as const,
              difficulty: "medium" as const,
              question:
                "ما نوع الدلالة التي يكون منشؤها الاصطلاح والتعيين كدلالة الألفاظ على معانيها؟",
              accepted_answers: [
                "الدلالة الوضعية",
                "الوضعية",
                "دلالة وضعية",
                "الدلالة اللفظية الوضعية",
              ],
              explanation:
                "تسمى الدلالة الوضعية لأنها ناشئة عن وضع الواضع وتخصيصه اللفظ للمعنى.",
            },
          ],
        },
        {
          order: 2,
          title: "أقسام الدلالة اللفظية الوضعية: المطابقية والتضمنية والالتزامية",
          page_start: 34,
          page_end: 39,
          summary:
            "تنقسم الدلالة اللفظية الوضعية إلى مطابقية (تمام المعنى) وتضمنية (جزء المعنى) والتزامية (لازم خارج عن المعنى).",
          explanation:
            "### الأقسام الثلاثة للدلالة اللفظية الوضعية\nإذا وُضع لفظ «البيت» مثلاً لمعنى مركب يضم الغرف والسقف والجدران، فإن دلالته تأتي على ثلاث صور:\n1. **الدلالة المطابقية:** دلالة اللفظ على **تمام المعنى** الموضوع له (دلالة لفظ «البيت» على تمام البيت).\n2. **الدلالة التضمنية:** دلالة اللفظ على **جزء المعنى** الموضوع له في ضمن الكل (دلالة «البيت» على السقف وحده أو الجدران).\n3. **الدلالة الالتزامية:** دلالة اللفظ على معنى **خارج عن المعنى الموضوع له لكنه لازم له** لزوماً بيّناً بالمعنى الأخص (كدلالة «حاتم» على الكرم، أو «العمى» على البصر).",
          key_points: [
            "الدلالة المطابقية هي الأصل، وتتبعها التضمنية والالتزامية.",
            "يشترط في الالتزامية وجود لزوم ذهني بيّن بالمعنى الأخص.",
            "المعنى البسيط غير المركب لا تجري فيه الدلالة التضمنية.",
          ],
          terms: [
            {
              term: "الدلالة التضمنية",
              definition:
                "دلالة اللفظ على جزء معناه الموضوع له لتضمّن الكل ذلك الجزء.",
            },
            {
              term: "الدلالة الالتزامية",
              definition:
                "دلالة اللفظ على معنى خارج عن الموضوع له لكنه لازم له ذهناً.",
            },
          ],
          questions: [
            {
              type: "fill_blank" as const,
              difficulty: "medium" as const,
              question:
                "دلالة اللفظ على تمام المعنى تُسمى ___ ودلالته على جزء المعنى تُسمى ___.",
              blanks: [
                ["المطابقية", "الدلالة المطابقية", "مطابقية"],
                ["التضمنية", "الدلالة التضمنية", "تضمنية"],
              ],
              explanation:
                "المطابقية لتطابق اللفظ مع تمام المعنى، والتضمنية لدلالته على جزء في ضمن الكل.",
            },
            {
              type: "mcq" as const,
              difficulty: "medium" as const,
              question:
                "دلالة لفظ «الدواة» على «القلم» أو لفظ «الزوجية» على «الاثنين» مثال على الدلالة:",
              options: ["المطابقية", "التضمنية", "الالتزامية", "الطبعية"],
              correct_index: 2,
              explanation:
                "لأن اللازم خارج عن تمام المعنى الموضوع له ولكنه مرتبط به ارتباطاً ذهنياً لازماً.",
            },
            {
              type: "true_false" as const,
              difficulty: "hard" as const,
              question:
                "يمكن تحقق الدلالة التضمنية في الألفاظ الموضوعة لمعانٍ بسيطة غير مركبة من أجزاء.",
              correct_answer: false,
              explanation:
                "خطأ؛ فالدلالة التضمنية تفترض أن للمعنى أجزاءً يدل اللفظ على أحدها في ضمن الكل.",
            },
          ],
        },
      ],
      exam_questions: [
        {
          type: "short_answer" as const,
          difficulty: "hard" as const,
          question:
            "أي نوع من الدلالات اللفظية الوضعية يُعدّ الأصل الذي تتبعه الدلالتان الأخريان؟",
          accepted_answers: ["المطابقية", "الدلالة المطابقية", "مطابقية"],
          explanation:
            "الدلالة المطابقية هي الأصل، والتضمنية والالتزامية متفرعتان عنها.",
        },
      ],
    },
  ],
  book_exam_questions: [
    {
      type: "fill_blank" as const,
      difficulty: "hard" as const,
      question:
        "يوصل باب ___ إلى التصور المجهول، بينما يوصل باب ___ إلى التصديق المجهول.",
      blanks: [
        ["المعرف", "المعرّف", "التعريف"],
        ["الحجة", "القياس", "الاستدلال"],
      ],
      explanation:
        "المقصدان الأساسيان في المنطق هما المعرّف للمجهولات التصورية والحجة للمجهولات التصديقية.",
    },
  ],
};
