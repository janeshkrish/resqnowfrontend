"""Trains Thozhan's own understanding model and writes it as one small file for the phone.

    python thozhan-training/train.py <lessons folder> <out.bin> [--seed N]

First it trains five times, each time keeping back a different fifth of the lessons, and checks each version only on
wording it was never taught. That decides how sure the model must be before it answers. Then it trains once on
everything, and that version is written.
"""
import json, struct, sys, time
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
seed = int(sys.argv[sys.argv.index("--seed") + 1]) if "--seed" in sys.argv else 7
MEMBERS, DIM, HIDDEN, EPOCHS, BATCH, DROP, FOLDS = 3, 16, 48, 9, 1024, 0.4, 5
# Of the answers it gives on new wording, how many must be right. Below that it stays quiet and Thozhan asks again.
MUST_BE_RIGHT = {"service": 0.97, "family": 0.985}
REPLY_RIGHT = 0.97
# A wrong answer here sends a crane, or treats a high-voltage battery as a small one.
CAREFUL = {"winching.upright": 0.99, "battery.battery_scope": 0.99}
torch.manual_seed(seed)
dev = "cuda" if torch.cuda.is_available() else "cpu"

about = json.loads((folder / "heads.json").read_text("utf8"))
heads, contexts, buckets = about["heads"], about["contexts"], about["buckets"]
labels = np.fromfile(folder / "labels.i16", np.int16).reshape(-1, 5).astype(np.int64)
starts = np.fromfile(folder / "starts.u32", np.uint32).astype(np.int64)
feats = torch.from_numpy(np.fromfile(folder / "features.u16", np.uint16).astype(np.int64)).to(dev)
at, size = torch.from_numpy(starts[:-1]).to(dev), torch.from_numpy(np.diff(starts)).to(dev)
context, answers, lesson = (torch.from_numpy(a).to(dev) for a in (labels[:, 0], labels[:, 1:4], labels[:, 4]))
first = torch.tensor(np.cumsum([0] + [len(h["options"]) for h in heads]), device=dev)
outputs = int(first[-1])
# Which outputs belong to each question. Context 0 is the opening sentence; context n is head n + 1.
cols = torch.arange(outputs, device=dev)
belongs = torch.stack([(cols >= first[h]) & (cols < first[h + 1]) for h in range(len(heads))])


class Reader(torch.nn.Module):
    """Several small readers trained side by side. Their average is steadier than any one of them."""

    def __init__(self):
        super().__init__()
        # Pieces of words never seen in teaching stay exactly zero, so strange words add nothing.
        self.words = torch.nn.EmbeddingBag(buckets, MEMBERS * DIM, mode="sum")
        torch.nn.init.zeros_(self.words.weight)
        self.asked = torch.nn.Embedding(len(contexts), MEMBERS * DIM)
        torch.nn.init.normal_(self.asked.weight, std=0.1)
        start = lambda *shape: torch.nn.Parameter((torch.rand(MEMBERS, *shape) * 2 - 1) / shape[-1] ** 0.5)
        self.in_w, self.in_b = start(HIDDEN, DIM), torch.nn.Parameter(torch.zeros(MEMBERS, HIDDEN))
        self.out_w, self.out_b = start(outputs, HIDDEN), torch.nn.Parameter(torch.zeros(MEMBERS, outputs))

    def forward(self, rows, drop=0.0):
        n = size[rows]
        row = torch.repeat_interleave(torch.arange(len(rows), device=dev), n)
        begin = n.cumsum(0) - n
        f = feats[at[rows][row] + torch.arange(len(row), device=dev) - begin[row]]
        if drop:
            stay = torch.rand(len(f), device=dev) >= drop
            f, row = f[stay], row[stay]
            n = torch.bincount(row, minlength=len(rows)); begin = n.cumsum(0) - n
        x = self.words(f, begin) / n.clamp(min=1).sqrt().unsqueeze(1) + self.asked(context[rows])
        x = x.view(len(rows), MEMBERS, DIM)
        h = F.dropout(F.relu(torch.einsum("bmd,mhd->bmh", x, self.in_w) + self.in_b), 0.2, self.training)
        return torch.einsum("bmh,moh->bmo", h, self.out_w) + self.out_b   # one row of scores for each member


def one_question(logits, head):
    return logits.masked_fill(~belongs[head], -1e4)


def loss_of(logits, rows):
    rows = rows.repeat_interleave(MEMBERS)   # every member learns by itself
    logits = logits.flatten(0, 1)
    total = 0.0
    opening = context[rows] == 0
    for head in (0, 1):
        y = answers[rows, head]
        keep = opening & (y >= 0)
        each = F.cross_entropy(logits[:, first[head]:first[head + 1]], y.clamp(min=0), reduction="none", label_smoothing=0.03)
        total = total + (each * keep).mean()
    head = context[rows] + 1
    each = F.cross_entropy(one_question(logits, head), first[head] + answers[rows, 2].clamp(min=0), reduction="none")
    return (total + (each * ~opening).mean()) * MEMBERS


def train(rows):
    model = Reader().to(dev)
    steps = EPOCHS * (len(rows) // BATCH)
    opt = torch.optim.AdamW(model.parameters(), lr=8e-3, weight_decay=1e-4, fused=dev == "cuda")
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 9e-3, total_steps=steps + 1, pct_start=0.15)
    model.train()
    for _ in range(EPOCHS):
        order = rows[torch.randperm(len(rows), device=dev)]
        for b in range(len(order) // BATCH):
            part = order[b * BATCH:(b + 1) * BATCH]
            opt.zero_grad(); loss_of(model(part, DROP), part).backward(); opt.step(); sched.step()
    return model.eval()


t0 = time.time()
usable = size > 0
everything = torch.nonzero(usable).squeeze(1)
fold = torch.from_numpy(np.random.default_rng(1).permutation(int(lesson.max()) + 1) % FOLDS).to(dev)[lesson]
unseen = torch.zeros(len(size), outputs, device=dev)
for k in range(FOLDS):
    model = train(everything[fold[everything] != k])
    held = everything[fold[everything] == k]
    with torch.no_grad():
        for part in held.split(8192): unseen[part] = model(part).mean(1)
print(f"five rounds in {time.time() - t0:.0f}s on {dev}")

# Every lesson counts the same, however many ways it was written out. Trouble with a fridge or a phone counts a fifth:
# few people tell that to a breakdown app.
counts = torch.ones(int(lesson.max()) + 1, device=dev); counts[about["rare"]] = 0.2
def judge(head):
    if head < 2:
        r = everything[(context[everything] == 0) & (answers[everything, head] >= 0)]; y = first[head] + answers[r, head]
    else:
        r = everything[context[everything] == head - 1]; y = first[head] + answers[r, 2]
    weight = counts[lesson[r]] / torch.bincount(lesson[r], minlength=int(lesson.max()) + 1)[lesson[r]].float()
    return r, one_question(unseen[r], torch.full_like(r, head)), y, first[head], weight

sets = {h["name"]: judge(i) for i, h in enumerate(heads)}
heat = float(min(np.arange(0.6, 3.01, 0.1), key=lambda T: sum(((F.cross_entropy(l / T, y, reduction="none") * w).sum() / w.sum()).item() for _, l, y, _, w in sets.values())))
name = [f"{h['name']}={v or '(nothing)'}" for h in heads for v in h["options"]]
sure, mistakes, asked_total, gave, good = {}, [], 0.0, 0.0, 0.0
for kind, (r, l, y, none, w) in sets.items():
    p, guess = (l / heat).softmax(1).max(1)
    said, right = guess != none, guess == y
    total = lambda mask: float((w * mask).sum())
    want = MUST_BE_RIGHT.get(kind, CAREFUL.get(kind, REPLY_RIGHT))
    least = 2.0   # never sure enough: this question is left to the word rules
    for t in np.arange(0.50, 0.996, 0.005):
        answered = said & (p >= t)
        if total(answered) and total(right & answered) / total(answered) >= want: least = float(round(t, 3)); break
    answered = said & (p >= least)
    sure[kind] = least
    all_, given, ok_ = total(y != none), total(answered), total(right & answered)
    if kind not in ("service", "family"): asked_total += all_; gave += given; good += ok_
    print(f"{kind:28} sure at {least:.3f}: answers {100 * ok_ / all_:3.0f}% of new wording, {100 * ok_ / max(given, 1e-9):5.1f}% of its answers right")
    seen = {}
    for i in torch.nonzero((answered if least < 1 else said & (p >= 0.97)) & ~right).squeeze(1).cpu().tolist(): seen.setdefault((int(lesson[r[i]]), name[int(guess[i])], name[int(y[i])]), []).append(int(r[i]))
    mistakes += [(len(v), ("" if least < 1 else "[too unsure to use] ") + k[2], k[1], v[0]) for k, v in seen.items()]
print(f"{'all questions together':28}                 answers {100 * good / asked_total:3.0f}% of new wording, {100 * good / gave:5.1f}% of its answers right")
sentences = (folder / "sentences.txt").read_text("utf8").split("\n")
(folder / "mistakes.txt").write_text("\n".join(f"{n}\t{want}\t{got}\t{sentences[i].split(chr(9), 5)[5]}" for n, want, got, i in sorted(mistakes, reverse=True)), "utf8")

final = train(everything)
words = final.words.weight.detach().cpu().numpy()
scale = float(np.quantile(np.abs(words[np.abs(words) > 0]), 0.9995) / 127)
packed = np.clip(np.round(words / scale), -127, 127).astype(np.int8)
header = {"version": time.strftime("%Y-%m-%d"), "dim": MEMBERS * DIM, "hidden": MEMBERS * HIDDEN, "scale": scale, "heads": heads, "contexts": contexts, "heat": round(heat, 2), "sure": sure}
text = json.dumps(header, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
raw = lambda p: p.detach().cpu().numpy().astype("<f4").tobytes()
# The members side by side are one network whose parts never mix; its answer is their average.
in_w = torch.block_diag(*final.in_w)
out_w = final.out_w.permute(1, 0, 2).flatten(1) / MEMBERS
out.parent.mkdir(parents=True, exist_ok=True)
out.write_bytes(struct.pack("<II", 0x315A4854, len(text)) + text + raw(final.asked.weight) + raw(in_w) + raw(final.in_b.flatten()) + raw(out_w.contiguous()) + raw(final.out_b.mean(0)) + packed.tobytes())
print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB) after {time.time() - t0:.0f}s")
