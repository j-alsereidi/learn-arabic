# ATLAS, "Workspace" design

The "Biro and ink" look (`../calligraphy`) with the app laid out like a desktop app: no page margins, the whole window
used. Its landing page is the same as the calligraphy design's.

**Layout (md and up).** A 76px icon rail at the left (home, the five tools, appearance, account) and the open tool
filling the rest. Each tool has a 64px toolbar (title, its own controls, the guide, a close X) and, from 1024px, panes
that scroll on their own:
- Atlas: the map at full height on the left (next words and auto-create below it); the open word, or your progress
  when none is open, in a 400 to 460px right pane. Search sits in the toolbar.
- Flashcards: the review session in the middle; the calendar, streaks, settings and learning list in the right rail.
- Library: the collection table filling the left; the card editor in a 480 to 560px right pane.
- Tutor: the chat in a readable column; the scene and the words of the conversation (with Mark known) on the right.
- Calibrate: the frequency bar across the window, the words filling it (up to ten columns), an action bar pinned to
  the bottom.

Phones keep one scrolling column, a top bar and the bottom dock.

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
