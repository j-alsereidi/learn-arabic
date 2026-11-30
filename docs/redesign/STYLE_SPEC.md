# ATLAS redesign: "Ledger" style spec

Built with the [taste-index playbook](https://github.com/admud/taste-index/blob/main/playbook.md): define the job,
collect references by section (One Page Love), extract a spec, write copy first, build, critique.

## 1. The page's job

```text
Audience:   adults learning Arabic who want to read real text sooner
One job:    start a calibration ("Find your level")
Core claim: ATLAS ranks every Arabic word by frequency, finds what you know, and
            builds cards from sentences where only one word is new
Proof:      40,687 ranked lemmas · 46,572 Tatoeba sentences · the live vocabulary map ·
            published vocabulary-by-age research (Fenson 1994, Segbers 2017, Brysbaert 2016)
```

## 2. References (One Page Love) and what each contributes

| Reference | Section | Principle taken |
|---|---|---|
| Manna (mannadesign.net) | Hero, FAQ, process | Split hero: tight grotesk headline left with a muted closing clause, subhead + CTA right. Hairline-ruled FAQ with `+` toggles. Warm stone neutral. |
| Solea (solea-dj.com) | How it works, CTA | Product shown as a dot-matrix grid on a grid. Numbered steps with mono indexes. Two data colours only. |
| Kern Society | Typographic band | A full-bleed ticker band between sections; tick-mark rulers; small mono labels. |
| Muesli (muesli.ing) | Hero clarity | One-sentence product definition, one primary action. |
| Kelvin, Builders Table | Metrics | Big numerals on a hairline rule, mono caps captions under each. |
| Rinat Seif | Labels | Bracketed mono indexes (`[01]`) as navigation/state markers. |

The ATLAS heatmap (every lemma as one square, by rank) is the product's own dot-matrix, so the Solea principle is
applied with real product UI rather than decoration.

## 3. Tokens

**Type.** Two families: Schibsted Grotesk (all Latin text) and Noto Naskh Arabic (all Arabic). Fixed sizes
12 / 14 / 16 / 18 / 22; fluid headings `t-h3` 22–28, `t-h2` 28–40, `t-h1` 36–56, `t-hero` 44–84 (`clamp()`), leading
1.0–1.1. Small labels are 12px uppercase, +8% tracking. Hierarchy comes from size and weight; headlines are one colour.

**Colour (light).** paper `#F1EDE4`, surface `#F8F6F0`, raised `#E7E1D5`, ink `#1A1713`, body `#3F3A33`,
muted `#635C51`, line `#D6CEBF`, signal `#B23218` (primary action; words you don't know yet, target words). A dark
`slab` (ink) carries the ticker, the closing call to action and the phone dock; actions on it use `#FF7A59`.
Map: known = ink, unknown = `#DCD4C5`. Danger `#961C12`. All text pairs meet WCAG AA.

**Colour (dark, designed not inverted).** paper `#13110E`, surface `#1B1915`, raised `#25221D`, ink `#EFE9DD`,
body `#CFC7B8`, muted `#A49B8C`, line `#332F28`, signal `#FF7A59`, slab `#2A2620` (stays dark).

**Space.** 4px grid; 44px minimum targets; app gutters 16/32px; landing sections 96–144px; max width 1320px.

**Shape.** 8px controls, 12px surfaces, hairline borders, no blur or glow; shadow only on floating menus.

**Motion.** Transitions 200–400ms, `cubic-bezier(.2,.7,.2,1)`, no overshoot. Looping explainers can be paused
(header and guide), and under `prefers-reduced-motion` they hold one finished frame.

## 4. Avoid

Mint/teal or indigo anywhere; a third typeface; blur; left sidebar; calligraphy artwork; pill-shaped tab bars; big rounded cards with soft
shadows; gradients; glassmorphism; emoji icons; three identical feature cards; invented testimonials or numbers;
filler copy ("unlock", "supercharge", "seamless").

## 5. Tutorials

Each tool has a short animated guide (same demos as the landing page's "How it works"): it opens on first visit,
never steals focus, and is reopened from the page header's "How it works" button.
