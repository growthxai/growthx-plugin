---
name: writing-teach-rules
description: Turns style preferences and corrections into Learned Rules in GrowthX. Use for "we don't like X", "always/never ...", "make this a rule", "what did we teach GrowthX", or after a run of edits.
---

# Teach rules: style preferences that should become Learned Rules

Read the `growthx` skill's rules first. Changing the Learned Rules is on the risk list: every change previews first, and only the person's yes in this conversation sends it. Risky means that yes, not a last resort: a Learned Rule is where a style preference belongs first.

Learned Rules are the workspace's writing system. Each is one sentence about what a draft must or must not do, grouped by section, scoped to where it applies, with a check that runs on every draft, rewrite, import and calibration sample. Every draft reads them, an editor fixes what slipped after drafting, and `writing-check-draft` checks against them. Every change is recorded, with what caused it, and can be undone.

## Rule, voice or this piece

Sort each correction before offering anything:
- Rule: something a draft must or must not do, that a check can catch. "Don't report what a search didn't find." "Link a source inline; don't name it in the sentence." Learned Rules hold these.
- Voice: how the writing sounds, with no line to check against. "Drier", "warmer", "less impressed with itself". That's the Voice Brief, which the person edits in GrowthX: give them `voice_brief_app_url` from `show_context_writing_guidelines`.
- This piece: a fix to this article's facts, argument or emphasis. Fix the draft and teach nothing.

## One preference, one rule

When the person states one clear preference ("don't name-drop sources; just link where it makes sense"), don't wait for a run of edits:

1. Fix `article.md` first. The rule is a separate offer, and a no to it keeps the fix. You edit the article directly; review notes (`create_page_brief_annotation`) are for a person reviewing in GrowthX, not for teaching from your edits.
2. Read `show_writing_rulebook`. When a rule already covers the preference, reword or rescope it with `update_writing_rule` instead of adding a near-duplicate. When the preference contradicts a rule, name that rule: the new one will apply and the old one pauses as a conflict until someone settles it.
3. Draft the rule:
   - `statement`: one sentence, as an instruction, true of every article in its scope. Name the behaviour, not this article's topic: "Don't report what a search didn't find", not "Don't say no pilot data was found".
   - `section`: intro, structure, evidence, formatting, voice, cta or lexicon.
   - Its scope, from the next section.
4. Call `write_writing_rule` without `confirm`. Show the person the rule, its section and where it applies, and ask:

   ```
   I fixed the draft. Make it a Learned Rule for every article?
   Evidence · "Don't report what a search didn't find."
   ```

5. Only their yes in this conversation sends it with `confirm: true`. Then say it applies from the next draft, and that its check derives in the background before `writing-check-draft` can catch it.

## Where the rule applies

Pick the broadest scope that holds:
1. Every article (no scope): what to leave out, how to attribute, formatting habits.
2. One kind of writing: `scope_genre`, one of explainer, how-to, comparison, list, story or opinion. "Name a winner in every comparison." A kind reaches every template that writes it, so prefer it to a single template. A brief follows the kind its template lends: `show_content_template` returns it as `writing_kind`. A custom template lends none, so a kind-scoped rule never reaches its briefs.
3. One template: `content_template_id`, for a rule that fits only that template's pieces. For a custom template it's the only scope short of every article that reaches its briefs. A template can't be deleted while it owns a rule.

Style in a template's outline or post-processing comes after these, for the rare case that belongs to that one article type. Changing a template is rare and usually about structure; the `growthx` skill says how.

## Change, undo and conflicts

- `update_writing_rule` rewords a rule or changes its kind; `retire_writing_rule` stops it without deleting it; `restore_writing_rule` brings it back.
- `list_writing_rule_changes` shows what changed, why and who made it; `undo_writing_rule_change` takes one change back.
- `list_writing_rule_conflicts` lists two instructions that disagree, with the older one paused. `settle_writing_rule_conflict` keeps one or answers both with a ruling, after the person chooses.

Each previews first and needs the person's yes.

## Ask which corrections should hold

After a run of edits, the corrections you inferred from what the person changed go to GrowthX together, so repeated ones reinforce one rule: an inferred correction becomes a rule once three agree. Count the corrections and sort them: the ones that should hold beyond this piece, and the ones specific to it. Ask once, listing only the first kind:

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
