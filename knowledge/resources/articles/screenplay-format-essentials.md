---
title: Screenplay Format Essentials
category: Screenwriting
summary: The page layout, scene elements and formatting conventions readers expect in a spec screenplay, with examples of each element and a plain-text Fountain cheat sheet.
tags: screenplay, format, slugline, dialogue, fountain, spec script
updated: 2026-12-16
source: Fountain — plain-text screenplay syntax | https://fountain.io/syntax/
---

Screenplay format looks fussy, but it exists for one practical reason: **a correctly formatted page runs about one minute of screen time.** Producers and line producers rely on that rule of thumb to estimate running time, schedules and budgets. Readers also use format as a quick signal of professionalism — a script that ignores conventions often doesn't make it past page three.

## The page

- **Font:** 12-point Courier (or a Courier equivalent such as Courier Prime).
- **Margins:** roughly 1.5" on the left (for binding), about 1" on the right, top and bottom.
- **Page numbers:** top right, starting on page 2.
- **Length:** most feature specs land between roughly 90 and 120 pages; comedies and horror tend to run shorter, dramas longer. One-hour TV pilots commonly run 50–65 pages; half-hour pilots around 25–35.
- **Title page:** title, "Written by", your name, and contact details at the bottom left. No dates, draft numbers or registration numbers on a spec.

Use screenwriting software (or Fountain, below) so you never set margins by hand.

## The six core elements

### Scene heading (slugline)

Tells us where and when we are. All caps.

```
INT. LIGHTHOUSE KEEPER'S COTTAGE - NIGHT
EXT. HARBOR WALL - CONTINUOUS
```

`INT.` = interior, `EXT.` = exterior. Keep times of day simple: DAY, NIGHT, and occasionally DAWN, DUSK, CONTINUOUS or LATER.

### Action

Present tense, describing only what we can **see and hear**. Keep paragraphs to about four lines; white space makes a script fast to read. Introduce characters in CAPS the first time they appear, with a brief, vivid description.

```
MARA VOSS (40s), salt-stained coat, counts the ships on a chart
that should not exist. Outside, the beam of the lighthouse stutters.
```

### Character cue

The speaker's name in caps, centered above their dialogue. Extensions in parentheses: `(V.O.)` voice-over, `(O.S.)` off-screen, `(CONT'D)` continued.

### Dialogue

Indented under the character cue. Write how people talk, not how they write.

### Parenthetical

A short direction under the character cue, used sparingly — for how a line is delivered when it is not obvious, or to whom it is spoken.

```
                    MARA
          (to the radio, not to him)
     Tell them the light is out.
```

### Transition

Right-aligned, all caps: `CUT TO:`, `SMASH CUT TO:`, `FADE OUT.` Modern specs use transitions rarely; a new scene heading already implies a cut.

## Conventions readers notice

- **Don't direct the camera** in a spec ("we see", "close on", "pan to"). Imply shots through action lines instead.
- **Don't write what can't be filmed** — thoughts, backstory, or a character's unspoken feelings — unless it is revealed through behavior.
- **Avoid long blocks of dialogue.** Break up speeches with action or interruption.
- **Number scenes only in a shooting script,** not a spec.
- **Sounds that matter** can be capitalized in action (a GUNSHOT, the FOGHORN), but don't overdo it.

## Fountain: write screenplays in plain text

[Fountain](https://fountain.io/syntax/) is an open plain-text format that screenwriting apps can import. Its basic rules:

| You type | It becomes |
| --- | --- |
| A line starting with `INT.` or `EXT.` | Scene heading |
| A line in ALL CAPS, followed by text on the next line | Character + dialogue |
| `(whispering)` on its own line under a character | Parenthetical |
| `> CUT TO:` | Transition |
| `= text` | Synopsis line (not printed) |
| `[[note]]` | Note to yourself (not printed) |

Stori's Showrunner agent writes a `screenplay.fountain` file of your scenes into your project sandbox each time it analyzes your script, so you can open it in any Fountain-compatible app.

## Using Stori

The Screenplay studio stores scenes as typed blocks (slugline, action, character, parenthetical, dialogue, transition), so the PDF export is formatted correctly without manual margins. Ask Showrunner to "analyze my screenplay" for a page estimate, dialogue-versus-action balance and line counts per character.
