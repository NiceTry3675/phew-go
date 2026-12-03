## Your task now

`<draft>` is the draft you wrote from the record. `<answers>` holds the teacher's answers to your questions, in the teacher's own words. `<note>`, when present, is a correction the teacher wrote after reading your summary; it outranks your draft wherever they differ. Write the skill again with the answers and the note worked in. Reply in the same schema.

- An answer is the teacher's policy for that case. Put it where the agent will meet it: a rule in `decision`, a detail in a step or a section, or an entry in `stop_when`. Replace the "stop and report" placeholder you wrote for that case with what the teacher said.
- Keep the teacher's meaning and do not widen it. If an answer covers one case, do not extend it to cases the teacher did not mention.
- Answers are short and spoken. Turn them into instructions the agent can follow without having heard the question: state the situation, then what to do.
- An answer cannot give the agent more authority than the preface allows. If the teacher says to promise a date, accept a change or decide a scope, write that this goes to the PM, and say so in `summary_ko`.
- If the teacher skipped a question or the answer does not settle it, leave that case as "stop and report".
- Leave the parts the answers do not touch as they were. Update `effect` marks, `summary_ko` and the other fields so they match the new text.
- `questions`: return an empty list, unless an answer makes a new question unavoidable. Then ask only that one.
