# ATLAS design

## Interaction and visual hierarchy

Prefer recognizable icons, color, shape and placement when they communicate a state faster than text. Pair color with another cue and give icon controls accessible names. Avoid strings of metadata separated by dots and scattered instructions. Reserve visible text for decisions, errors, or distinctions that are hard to infer visually.

On phones, keep the four tools in the bottom navigation. New card opens the creator directly, with Collection one tap away. Calibrate lives in Profile after initial setup. Use one scrolling content area between the header and thumb controls. Keep the word viewer over the current task, with deck cards first and a back arrow for related words.

A side rail (icons on tablets, icons with labels from 1280px up, the calligraphy rising from its foot) and side-by-side
panes. Each tool sits in a padded, centred container (up to 1560px; Calibrate 1240px) on a lightly tinted ground, and the panes are
white rounded panels with 20px between them. The page title is a row of its own, not a bar.

- Atlas: a map of a sensible height (440 to 500px) with auto-create and the next words under it; the open word or your
  progress in a panel at the right.
- Flashcards: the session panel and the schedule panel side by side.
- Library: "Your collection" (count, Sentences/Words switch, search in one header row) beside the card editor.
- Tutor: the chat panel and the scene/words panel side by side.
- Calibrate shows twenty words in five columns on desktop and two on phones, with the actions at the bottom.

## The look (from the calligraphy design)


Built with taste-skill 2.5 (adapted into this React app) and deslop for the copy.

**Kind:** software (a vocabulary app). Main action: Find your level.

**Deal** (taste-skill dealers, taken in order):
- Palette `white-link-blue`, "Sheet and biro": white `#ffffff`, surface `#f4f4f4`, ink `#111111`, muted `#6b6b6b`,
  accent biro blue `#1a4be0`. It fits because ATLAS is paper work (word lists, sentences, cards) and the blue is
  the logo's own family, so the logo finally belongs to the page. Dark mode keeps the dealt inverse ground
  (`#111111`, surface `#1e1e1e`) with a lighter biro `#7c98ff`.
- Type `manrope`: Manrope (display 500, tracking -3.5%) and JetBrains Mono for ranks and counts, sentence case.
  Arabic: Amiri for reading (full diacritics), Aref Ruqaa for display words.
- Radius soft: 8 / 12 / 20, buttons 8. Buttons tonal: a solid biro primary, a tinted secondary with no outline.
- Hero `collage`, adapted: text on the left 5 columns; on the right 6, the whole Atlas window (the map, the next
  word and a comprehensible sentence ready to add) over calligraphy that runs behind the right of the hero, with a
  reviewed card over its lower-left corner whose loop replays.
- Moments: `pinned-chapters` (how it works, held for a screen of scroll) and `liquid-type` (أطلس ripples
  under the pointer).
- Nav centre, footer statement, close type, one dark band.

**Calligraphy.** `src/assets/calligraphy.png` (supplied by the owner, used as is) is the hero's ground, the dark
band's texture, the page headers' texture and the background of the logo (`brand/`).

**Voice.** Written for learners who already know Krashen's comprehensible input: name the method (i+1, SRS) and its
benefit, leave the how-to to the app.

**Rules kept:** one section per screen on the landing page; equal edges; no all-caps labels; buttons a verb and
an object; hover steps, press, 2px card lifts; every loop past 5 s has a pause; reduced motion rests.
