// Sits the fixed exam (exam.json): today's word rules alone, then the rules with our own model filling the gaps.
//   node thozhan-training/exam.mjs [--misses] [model.bin]
import { readFileSync, existsSync } from "node:fs";
import { withApp } from "./load.mjs";

const args = process.argv.slice(2);
const misses = args.includes("--misses");
const modelPath = args.find((a) => a.endsWith(".bin"));
const exam = JSON.parse(readFileSync(new URL("./exam.json", import.meta.url), "utf8"));
const same = (a, b) => JSON.stringify([a ?? null].flat().sort()) === JSON.stringify([b ?? null].flat().sort());

await withApp(async (load) => {
  const engine = await load("/src/lib/voice/engine.ts");
  const own = existsSync(new URL("../src/lib/voice/understanding.ts", import.meta.url)) ? await load("/src/lib/voice/understanding.ts") : null;
  const model = own && modelPath ? own.parseModel(new Uint8Array(readFileSync(modelPath)).buffer) : null;
  const report = (name, rows) => {
    const right = rows.filter((r) => same(r.got, r.want)).length;
    const wrong = rows.filter((r) => r.got != null && !same(r.got, r.want));
    const quiet = rows.filter((r) => r.got == null && r.want != null);
    console.log(`${name.padEnd(28)} right ${String(right).padStart(3)}/${rows.length} (${Math.round(100 * right / rows.length)}%)  asks again ${quiet.length}  wrong ${wrong.length}`);
    if (misses) for (const r of [...wrong, ...quiet]) console.log(`   ${r.got == null ? "asks " : "WRONG"} ${r.said}  →  ${JSON.stringify(r.got)} (should be ${JSON.stringify(r.want)})`);
  };
  for (const [label, reader] of [["word rules", null], ...(model ? [["rules + our model", model]] : [])]) {
    const service = [], family = [], reply = [];
    for (const [said, wantService, wantFamily] of exam.open) {
      const heard = engine.hear(said, engine.emptyDraft(), []);
      let { draft } = engine.mergeHeard(engine.emptyDraft(), heard, "typed");
      if (reader && !heard.danger) draft = engine.mergeAiWithFeedback(draft, own.readOpening(reader, said, draft), [], heard.deniedServices, heard.ambiguousFamily).draft;
      service.push({ said, got: draft.service, want: wantService });
      family.push({ said, got: draft.family, want: wantFamily });
    }
    for (const [svc, fam, id, said, want] of exam.reply) {
      const draft = { ...engine.emptyDraft(), service: svc, family: fam };
      let got = engine.understandReply({ kind: "question", id }, draft, said, [])?.value ?? null;
      if (got == null && reader) got = own.readReply(reader, said, draft, id, engine.hear(said, draft, []).service);
      reply.push({ said: `[${id}] ${said}`, got, want });
    }
    console.log(`\n== ${label}`);
    report("what happened", service); report("which vehicle", family); report("answers to questions", reply);
  }
});
