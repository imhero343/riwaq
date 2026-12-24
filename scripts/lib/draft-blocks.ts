/** Parsing shared by the plain-text study drafts and supplements. */
type Obj = Record<string, unknown>;

export const list = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
export const pairs = (s: string, a: string, b: string) =>
  list(s).map((l) => {
    const [x, ...y] = l.split(" :: ");
    return { [a]: x.trim(), [b]: y.join(" :: ").trim() };
  });
export const answers = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);

let mcqCount = 0;
export function question(kind: string, arg: string, body: string, where: string): Obj {
  const lines = list(body);
  const last = lines[lines.length - 1];
  if (!last?.startsWith(". ")) throw new Error(`${where}: question has no ". explanation" line`);
  const explanation = lines.pop()!.slice(2);
  const ans = lines.filter((l) => /^[+\-=] /.test(l));
  const q = lines.filter((l) => !/^[+\-=] /.test(l)).join(" ");
  if (!q) throw new Error(`${where}: empty question`);
  if (kind === "tf") {
    if (arg !== "ص" && arg !== "خ") throw new Error(`${where}: :tf needs ص or خ`);
    return { type: "true_false", question: q, correct_answer: arg === "ص", explanation };
  }
  if (kind === "mcq") {
    const right = ans.filter((l) => l[0] === "+").map((l) => l.slice(2));
    const options = ans.filter((l) => l[0] === "-").map((l) => l.slice(2));
    if (right.length !== 1 || options.length < 2) throw new Error(`${where}: :mcq needs one "+" and two or more "-"`);
    // Spread the right answer over the positions, the same way on every build.
    const at = (mcqCount++ * 7 + 2) % (options.length + 1);
    options.splice(at, 0, right[0]);
    return { type: "mcq", question: q, options, correct_index: at, explanation };
  }
  const eq = ans.find((l) => l[0] === "=")?.slice(2);
  if (!eq) throw new Error(`${where}: missing "= answer"`);
  if (kind === "sa") return { type: "short_answer", question: q, accepted_answers: answers(eq), explanation };
  const blanks = eq.split("|").map(answers);
  if (q.split("___").length - 1 !== blanks.length) throw new Error(`${where}: blanks do not match answers`);
  return { type: "fill_blank", question: q, blanks, explanation };
}
