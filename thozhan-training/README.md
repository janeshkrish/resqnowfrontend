# Thozhan's own understanding model: how it is made

`src/lib/voice/understanding.bin` (0.9 MB) reads the sentences the word rules can't: what happened, which vehicle, and
the answer to the question Thozhan just asked. It is ResQNow's own, made from nothing with the scripts in this folder.
It runs on the customer's phone in about 2 ms. No words are sent anywhere for it, and nothing here is a paid service.

## The order of things in a conversation

1. **Safety rules** (`safety.ts`): fire, injury, wrong fuel. Always first. The model is not even asked then.
2. **Word rules** (`engine.ts`, `lexicon.ts`): if they understand, that counts.
3. **The model** (`understanding.ts`): only for what is still missing, and only when it is sure enough.
4. Otherwise Thozhan **asks again**, with buttons.

The model has no say in "is anyone hurt?" and "is someone inside?". If it sees even a hint of an injury it does not pick
another service. For "did it fall over?" and "which EV battery?" it is not reliable enough yet, so it stays quiet there.

## Results (model of 2026-12-23)

The exam (`exam.json`: 121 opening sentences, 109 answers) was written and locked before the first lesson. `teach.mjs`
leaves out every lesson that is nearly an exam sentence.

| | Word rules alone | With the model |
|---|---|---|
| What happened | 61 of 121 (50%) | 101 of 121 (83%) |
| Which vehicle | 118 of 121 (98%) | 118 of 121 (98%) |
| Answers to questions | 28 of 109 (26%) | 83 of 109 (76%) |

Of the 10 wrong readings that are left, 9 come from the word rules. The tenth is "oru pathu adi irukum" (about ten feet),
which the model reads as under 5 metres. That is right; the exam's answer is wrong, but a locked exam stays as it is.

On lessons it was never taught (five rounds, each keeping back a fifth), it answers about 62% and is right in 97–98% of
its answers.

**What these numbers can't tell:** the lessons and the exam were written by the same author, not by customers. Real people will say things nobody
here thought of. Only their sentences ("Help Thozhan learn") can show how good it really is.

## Making a new one

Needs Node, Python with `torch` and `numpy`; a graphics card makes it about 40 seconds. `W` is a folder outside the project.

```
node thozhan-training/teach.mjs W/lessons                       # lessons → 90,000 sentences
python thozhan-training/train.py W/lessons W/new.bin            # five checking rounds, then the model
node thozhan-training/exam.mjs --misses W/new.bin               # the locked exam
```

`W/lessons/mistakes.txt` lists what it got wrong on wording it was not taught. Teach from that list, **never from the
exam's misses**: then the exam would stop meaning anything.

It goes live only if it beats the one in use: copy it over `src/lib/voice/understanding.bin` and run
`npx vitest run src/lib/voice/understanding.test.ts`. That test holds the lowest scores allowed. Raise them when a better
model goes in; never lower them. To go back, put the old file back from git.

`featuresOf` in `understanding.ts` is used by both training and the phone. If it changes, train again.

## With customers' own sentences

```
npm run voice:lessons -- W/real.jsonl                           # in resqnowbackend, with the live database settings
node thozhan-training/teach.mjs W/lessons 40 --real W/real.jsonl
```

- A sentence Thozhan missed, or where the customer sent something else in the end, has `"ready": false`. Look at each
  one, correct `answer` if needed, and set it to `true`. The rest are used as they are.
- Names, numbers and places were taken out before saving. That can miss some: take out any you see.
- **Delete `W/real.jsonl` and `W/lessons` when the model is trained.** Customers are promised that turning the switch off
  deletes what was saved. Never commit these files.
- Once there are a few hundred, keep some aside, untouched, as a second exam made of real sentences.
