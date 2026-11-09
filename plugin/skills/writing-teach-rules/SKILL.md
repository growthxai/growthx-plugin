---
name: writing-teach-rules
description: Turns style preferences and corrections into Learned Rules in GrowthX. Use for "we don't like X", "always/never ...", "make this a rule", "what did we teach GrowthX", or after a run of edits.
---

# Teach rules: corrections that should become rules

Read the `growthx` skill's rules first. Changing the Learned Rules is on the risk list: the corrections preview first, and only the person's yes in this conversation sends them.

## One preference, one rule

When the person states one clear preference ("don't name-drop sources; just link where it makes sense"), don't wait for a run of edits. Fix the draft, then offer it as a rule with `write_writing_rule`: one sentence, as an instruction. It answers a preview; only the person's yes in this conversation sends it with `confirm: true`.

Scope it to the broadest place it holds, in this order:
- Everywhere: what to leave out, how to attribute, formatting habits. "Don't report what wasn't found" holds for every article.
- One kind of writing: `scope_genre` (explainer, how-to, comparison, list, story or opinion). Prefer a genre to a template: it carries the rule to every template that writes that kind of piece. "Research aggregation, not the author's opinion" can hold for explainers.
- One template: `content_template_id`, when the rule makes sense only for that template's pieces.

Writing style into a template's outline or post-processing comes after these, for the rare case that belongs to that one article type.

## Ask which corrections should hold

After a run of edits, count the corrections the person made and sort them: the ones that should hold beyond this piece, and the ones specific to it. Ask once, listing only the first kind:

```
You made 6 corrections in this session. These look like they should hold beyond this article:
 1. Lead with the customer's mistake, not our product.
 2. "Pilot" not "trial" for paid evaluations.
 3. No rhetorical questions in intros.
The other 3 were specific to this piece. Preview what these 3 would teach your workspace's Learned Rules?
```

The person may drop some ("Yes, skip 3"). That answer prepares the preview; it applies nothing.

## Send them

1. Call `submit_writing_corrections` with the workspace, a `session_ref` for this editing session (the same one if you send the list again), and one entry per correction the person kept. Each entry needs `ref` (your id for it, unique in the session), `user_text` (what the person said or wrote: the teaching), `standing` (true when it should hold beyond this piece; a fix for this piece only isn't sent) and `instruction` (true when the person stated the preference, false when you inferred it from their edits). Add `model_text` (what they corrected), `replacement` and `proposed_rule` when you have them, and `genre` when the correction holds only for one kind of piece. It answers a preview: show it to the person as it came back and ask whether to teach it.
2. Only after the person says yes to that preview, in this conversation, call it again with the same corrections and `confirm: true`. Keep the `event_key` it returns. A no, or a change to the list, applies nothing; a changed list previews again.
3. Rules appear within minutes. Call `list_writing_rule_changes` with `event_key` and read `teaching.state`:
   - `pending`, `dispatching`, `dispatched`: the rules aren't written yet. Say so and check once more a little later.
   - `applied`: report the changes the answer returned, each by its rule ("1 became a new rule ("Say pilot, not trial")"). Don't count corrections against changes: one correction can touch several rules or none. Say a correction is waiting for agreement only when the answer records that; otherwise say the rest changed no rule this time.
   - `failed`: say the teaching failed.

```
Sent 2 corrections. 1 became a new rule ("Say pilot, not trial").
The other was recorded; no rule changed from it yet.
```

The Voice Brief isn't taught this way: it's edited in GrowthX (`voice_brief_app_url`).
