---
name: teach
description: Turns the corrections a person made during a session into Learned Rules in GrowthX, and reports what they became. Use after a run of edits where the person corrected the writing several times, or when they say "remember this for next time", "make this a rule", "teach GrowthX this", "stop writing it that way", "what did we teach GrowthX".
---

# Teach: corrections that should become rules

Read the `growthx` skill's rules first. Changing the Learned Rules is on the risk list: the corrections preview first, and only the person's yes in this conversation sends them.

## Ask which corrections should hold

After a run of edits, count the corrections the person made and sort them: the ones that should hold beyond this piece, and the ones specific to it. Ask once, listing only the first kind:

```
You made 6 corrections in this session. These look like they should hold beyond this article:
 1. Lead with the customer's mistake, not our product.
 2. "Pilot" not "trial" for paid evaluations.
 3. No rhetorical questions in intros.
The other 3 were specific to this piece. Teach these 3 to your workspace's Learned Rules?
```

The person may drop some ("Yes, skip 3").

## Send them

1. Call `submit_writing_corrections` with the workspace and one entry per correction the person kept: what the person wrote (`user_text`), what it replaced (`model_text`), and the rule it suggests (`proposed_rule`); add `genre` when the correction holds only for one kind of piece. It answers a preview.
2. With the person's yes already given for exactly these corrections, call it again with `confirm: true`. Keep the `event_key` it returns.
3. Rules appear within minutes. Call `list_writing_rule_changes` with `event_key` and read `teaching.state`:
   - `pending`, `dispatching`, `dispatched`: the rules aren't written yet. Say so and check once more a little later.
   - `applied`: report the changes the answer returned, each by its rule ("1 became a new rule ("Say pilot, not trial")"). Don't count corrections against changes: one correction can touch several rules or none. Say a correction is waiting for agreement only when the answer records that; otherwise say the rest changed no rule this time.
   - `failed`: say the teaching failed.

```
Sent 2 corrections. 1 became a new rule ("Say pilot, not trial").
The other was recorded; no rule changed from it yet.
```

The Voice Brief isn't taught this way: it's edited in GrowthX (`voice_brief_app_url`).
