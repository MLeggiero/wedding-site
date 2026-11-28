# Project instructions: Ally & Mark's wedding site

Read `docs/PLAN.md` for the full plan. These rules come from the couple and override it.

## Design process (every design, every time)

1. Render it and look at it: Playwright screenshots at phone (iPhone 13) and desktop (1440px) sizes.
2. Grade it against the rubric below, out of 100, being honest and specific.
3. If the score is 90 or below: list the concrete weaknesses, fix them, re-render, re-grade.
   Repeat until the score is **above 90**.
4. When presenting the work, give the final score and the main changes made along the way.

### Rubric

| Criterion | Points |
|---|---|
| Direction fit: a botanical-engraving invitation, olive line art on white, after the printed invitation; abundant but refined (not cartoony, not Christmassy) | 20 |
| Botany: abundant, layered engraved plants, all native to the southeastern US | 20 |
| Typography: script names, spaced capitals and italics; fancy yet legible, with a clear hierarchy | 15 |
| Photos: flattering, few, well cropped and well treated | 15 |
| Palette: olive ink on white, soft and harmonious | 10 |
| Composition and polish: balance, spacing, detail, no glitches, nothing that looks machine-made | 10 |
| Usability and accessibility: contrast, phone layout, tap targets, motion | 10 |

## Style

- **A botanical-engraving invitation.** Fine olive line drawings on white paper, like the printed invitation (a letterpress wedding invitation with a grapevine border): flat line art (no gradients, glows or drop shadows), abundant and layered around every section, but refined rather than cartoony.
- **Plants: southeastern US natives only, and lots of them.** For example: muscadine grape, Southern magnolia, flowering dogwood, native azaleas (Piedmont, flame), Carolina jessamine, coral honeysuckle, oakleaf hydrangea, mountain laurel, redbud, passionflower (maypop), trillium, wild columbine, Christmas/cinnamon/maidenhair ferns, Spanish moss, dwarf palmetto. No tropicals (no monstera, no tropical palms).
- **Plants grow the way they do.** Vines curve and weave and end in a curl; every flower and leaf grows on a stem that leads somewhere; no floating clumps.
- **Light line work.** Keep shading sparse so drawings never look busy, especially on phones (drawings drop their shading when shown small).
- **Mushrooms and bugs too, natives only.** Each where it would really be: mushrooms at the ground line, butterflies, bees and beetles on the plants. Keep it light: one butterfly or moth per page.
- **No tall, pointed mushrooms** (no morels; they read as phallic). Use open, rounded shapes like chanterelles and turkey tail.
- **Nothing cut off.** Drawings in a card or panel sit wholly inside it: no leaf or stem sliced by an edge. Plants stand on the ground inside the drawing.
- **Not Christmassy.** No red-and-green pairing, no pine green with red or gold-glitter accents, no string lights. Spring in a Southern garden, not the holidays.
- **Fancy fonts.** A thin script for names and titles (on the home page, as on the invitation, the names ride on an engraved ribbon in italic), spaced capitals for labels and dates, lowercase italics for small lines.
- **Few words.** Keep copy short; no long narrative.
- **No UGA landmarks.** The couple are Georgia Tech grads: show off downtown Athens, its shops and music, not the university.
- **Plain labels, no flourish.** Name things directly (for example "Secret Registry"); no poetic taglines.
- **No em-dashes**, anywhere: site copy, alt text, docs, code comments and commit messages. Use a full stop, comma, colon or parentheses.

## Photos

- **Only a few photos** on the whole site, picked with the couple: the four of the couple and the garden, plus one of downtown Athens on Travel (the couple asked for it).
- **Only flattering shots:**
  - natural, relaxed expressions; no silly faces or mid-expression frames
  - Ally front-facing or three-quarter, ideally waist-up
  - no side-profile or leaning-back poses of Ally
- **When in doubt, ask the couple** rather than choosing.

## Repo

- This repo is public. Never commit guest data, guests' uploads, emails or private logistics.
- Guest uploads and RSVPs go to Google Drive/Sheets through Apps Script.
