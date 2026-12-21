# cited-doc-qa demo

A real run on the fictional files in `assets/sample/`, copied into a `docs/` folder. Every output below was produced by the script as it ships; only the user's questions and the agent's drafted answers were written by hand.

## 1. Index the documents

```text
$ python3 docqa.py ingest docs/
indexed docs/handbook.md: 1 part(s), 1 chunk(s)
indexed docs/krishi-nirdeshika-bn.md: 1 part(s), 1 chunk(s)
indexed docs/launch-plan.pptx: 3 slide(s), 3 chunk(s)
indexed docs/travel-policy.docx: 1 part(s), 1 chunk(s)
indexed docs/vendor-agreement.pdf: 3 page(s), 3 chunk(s)
done: 5 file(s) indexed, 0 unchanged, 9 chunk(s) total -> .docqa/index.json
```

```text
$ python3 docqa.py list
docs/handbook.md	1 part(s)	1 chunk(s)
docs/krishi-nirdeshika-bn.md	1 part(s)	1 chunk(s)
docs/launch-plan.pptx	3 slide(s)	3 chunk(s)
docs/travel-policy.docx	1 part(s)	1 chunk(s)
docs/vendor-agreement.pdf	3 page(s)	3 chunk(s)
```

## 2. Search with two wordings at once

User: *"What happens if we pay the vendor late? Only use the contract."*

```text
$ python3 docqa.py search "late payment interest" "overdue invoice fee" -k 2
=== [C8] docs/vendor-agreement.pdf, page 2  (score 3.28, 2/3 query terms) ===
4. Payment terms.
Invoices are due within 30 days of receipt.
Overdue amounts carry interest of 1.5% per month.
The vendor may suspend service after two consecutive missed payments.
```

## 3. Draft the answer and verify it

`answer.md`, drafted by the agent:

```markdown
Here is what the vendor agreement says:

- Invoices are due "within 30 days of receipt" [C8].
- Overdue amounts carry interest of "1.5% per month" [C8].
- The vendor may suspend service after "two consecutive missed payments" [C8].
```

```text
$ python3 docqa.py verify answer.md
Sources:
- [C8] docs/vendor-agreement.pdf, page 2

PASSED: every claim is cited and every quote appears in its cited chunk.
```

Reply to the user:

> Invoices are due "within 30 days of receipt" [C8]. Overdue amounts carry interest of "1.5% per month" [C8], and the vendor may suspend service after "two consecutive missed payments" [C8].
>
> Sources:
> - [C8] docs/vendor-agreement.pdf, page 2

## 4. What verify catches

A draft with a wrong figure and a claim from outside the documents:

```markdown
Overdue amounts carry interest of "2% per month" [C8]. Late fees are capped by law at 10 percent.
```

```text
$ python3 docqa.py verify bad.md
Sources:
- [C8] docs/vendor-agreement.pdf, page 2

FAILED (2 problem(s)):
- quote not found in cited chunk(s) C8: "2% per month"
- uncited claim: Late fees are capped by law at 10 percent.
```

The agent fixes or deletes both sentences and runs `verify` again before replying.

## 5. Slides and Bangla

```text
$ python3 docqa.py search "when is the public launch" -k 1
=== [C4] docs/launch-plan.pptx, slide 2  (score 4.43, 2/2 query terms) ===
Timeline
Beta opens on 3 March.
Public launch is planned for 14 April.
```

```text
$ python3 docqa.py search "ইউরিয়া কত কেজি" -k 1
=== [C2] docs/krishi-nirdeshika-bn.md, lines 1-9  (score 2.62, 2/3 query terms) ===
# নমুনা কৃষি নির্দেশিকা (কাল্পনিক, পরীক্ষার জন্য)

## আমন ধান

আমন ধানের চারা রোপণের সময় জুলাইয়ের মাঝামাঝি থেকে আগস্টের মাঝামাঝি। প্রতি একরে ৩০ কেজি ইউরিয়া তিন কিস্তিতে দিতে হবে।

## সেচ

বোরো মৌসুমে জমিতে ২ থেকে ৩ ইঞ্চি পানি ধরে রাখতে হবে। ফুল আসার সময় জমি শুকাতে দেওয়া যাবে না।
```

A Bangla answer, checked the same way:

```markdown
আমন ধানে প্রতি একরে "৩০ কেজি ইউরিয়া তিন কিস্তিতে" দিতে হবে [C2]।
```

```text
$ python3 docqa.py verify bn.md
Sources:
- [C2] docs/krishi-nirdeshika-bn.md, lines 1-9

PASSED: every claim is cited and every quote appears in its cited chunk.
```

## 6. When the answer is not there

User: *"What are the parking garage fees?"*

```text
$ python3 docqa.py search "parking garage fees" -k 1
=== [C9] docs/vendor-agreement.pdf, page 3  (score 2.17, 1/3 query terms) ===
9. Termination.
Either party may terminate this agreement with 60 days written notice.
Fees paid for the current month are not refunded.

NOTE: weak match (few query words found). Check that these chunks really answer the question.
```

The only match shares the word "fees" and says nothing about parking, and the script flags it as a weak match. So the reply is:

> I could not find the answer to that in the provided documents.
