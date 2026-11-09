---
name: writing-teach-rules
description: Turns style preferences and corrections into Learned Rules in GrowthX. Use for "we don't like X", "always/never ...", "make this a rule", "what did we teach GrowthX", or after a run of edits.
---

# Teach rules: send the corrections, let GrowthX decide

Read the `growthx` skill's rules first.

The person edits and reviews at the same time: they read the draft, tell you what to change, and you change `article.md`. Some of those changes say how the workspace writes. Send them to GrowthX as corrections, and GrowthX decides what each one teaches. Review notes (`create_page_brief_annotation`) are for a person reviewing in GrowthX, not for teaching from your edits.

## What GrowthX decides

You send evidence; GrowthX turns it into Learned Rules, one correction at a time:
- Whether it's a rule (something a draft can break), the voice (how the writing sounds: it waits for the person in the Voice Brief), or neither (a length target, a source policy, a process step, a remark about one article). Neither is logged with its reason and changes nothing.
- The rule's wording, with where it applies, when breaking it is fine and why; its section; and whether it holds for one kind of writing or every article. It reads the kind from the person's words, never from the piece it was made on.
- How it meets the rules already there: a correction that says what a rule says reinforces it, one that contradicts a person's rule opens a conflict for someone to settle, and one that contradicts a rule GrowthX inferred replaces it.
- When it becomes law: a preference stated by someone who manages the workspace's writing applies from the next draft; a correction inferred from what they changed waits until three sightings agree.

So don't draft the rule, pick its scope or check the Learned Rules for duplicates. Teaching comes before a template edit: the `growthx` skill says when style belongs in a template.

## What you decide

For each change the person asked for, one call: does it hold beyond this piece? "Don't report what a search didn't find" does. "Cut the second paragraph" and "the 2024 figure is wrong" don't. Only standing corrections teach anything; GrowthX declines the rest.

Keep a list as you edit. For each standing correction note:
- `ref`: your id for it, unique in this editing session (`c1`, `c2`).
- `user_text`: what the person said, in their words. This is the teaching; never paraphrase it.
- `model_text`: the text they corrected, and `replacement`: what it became.
- `instruction`: true when they said it ("stop name-dropping sources"), false when you inferred it from what they changed without saying why.
- `proposed_rule`: optional, your reading of it in one sentence. GrowthX treats it as advice.

## When to send

Send when a stretch of editing settles: the person moves to another part of the piece, asks for a check or to publish, or wraps up. Send every standing correction from that stretch in one call, so repeated ones reinforce one rule instead of minting near-duplicates. Don't send after each edit, and don't hold them past the session.

1. Call `submit_writing_corrections` with the workspace, a `session_ref` for this editing session (the same across sends), `genre` when the piece has a kind (the brief's template gives it as `writing_kind` in `show_content_template`; GrowthX reads it as context, not as the rule's scope), and the corrections. It answers a preview. Changing the Learned Rules is on the risk list, so show it and ask once:

   ```
   3 of your edits look like how you write, not just this piece:
    1. "Don't report things that weren't found. Just don't mention them."
    2. "Don't name-drop sources so much; just link where it makes sense."
    3. "For this kind of article it's research aggregation, not my opinion."
   Send them to your Learned Rules? GrowthX decides what each one becomes.
   ```

2. Only after the person's yes in this conversation, call it again with the same corrections and `confirm: true`. Keep the `event_key`. A ref already sent is declined as already taught, so a later send can carry only the new ones.
3. Rules appear within minutes. Call `list_writing_rule_changes` with `event_key` and read `teaching.state`:
   - `pending`, `dispatching`, `dispatched`: not written yet. Say so and check once more a little later.
   - `applied`: report what changed, each by its rule ("1 became a new rule ("Link a source inline; don't name it in the sentence")"), and what went to the voice or was set aside, with GrowthX's reason. One correction can change several rules or none; don't count one against the other.
   - `failed`: say the teaching failed.

```
Sent 3 corrections. 2 became new rules; 1 reinforced "Write as a synthesis of the sources, not a personal opinion".
```

## A rule stated outright

When the person dictates a rule to add as it stands ("add a rule: never use the word leverage"), call `write_writing_rule` with their sentence, preview it and send it on their yes. It applies from the next draft. Pass `scope_genre` or `content_template_id` only when they named the kind of writing or the template.

## Reading and changing the Learned Rules

- `show_writing_rulebook` lists the rules; `list_writing_rule_changes` shows what changed, why and who made it, and `undo_writing_rule_change` takes a change back.
- `update_writing_rule` rewords a rule or changes its kind; `retire_writing_rule` stops it without deleting it; `restore_writing_rule` brings it back.
- `list_writing_rule_conflicts` lists two instructions that disagree; `settle_writing_rule_conflict` keeps one or answers both with a ruling, after the person chooses.

Each change previews first and needs the person's yes. The Voice Brief itself is edited in GrowthX: give the person `voice_brief_app_url` from `show_context_writing_guidelines`.
