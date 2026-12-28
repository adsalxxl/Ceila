# Ceila design system

How the shop and its admin are built, for whoever works on them next. The direction (the worktable, the necklace, the light) is in
`DESIGN.md`; here are the parts. See them live, in their real styles, at `/design-system/` of any running shop.

| File | What |
|---|---|
| `src/styles/tokens.css` | every value |
| `src/styles/components.css` | every component with all its states |
| `src/styles/card.css`, `sale.css`, `news.css` | the card; ribbon, sash and tag; news bar and pop-up |
| `src/styles/site.css` and one file per page | layout only |
| `admin/admin.css`, `admin/work.css` | the admin's layout; its own few values stand at the top of `admin.css` |

Store and admin load the same first three. **A rule that writes a colour, size, radius, shadow or time belongs in the first two files.**
Need something new? Look for the nearest token, then for the nearest component, then change one of them. Add one only when both fail.

## Fixed by the owner

- The look, the hero and the featured strand: their idea and behaviour stay.
- One column of at most 1366 px (`--most`, `--side`, `--edge`); only hero, strand and coloured grounds are as wide as the window.
- Product pictures are 4:3. Every product is on a bordered card with a real button.
- Product page: one large picture, thumbnails below. The menu is always on top. The owner orders the parts of the home page.
- English, left to right; whatever the owner types may be Arabic or any right-to-left language.

## Tokens

**Colour** goes by its role, never by its name in the palette.

| Role | For |
|---|---|
| `ground`, `surface`, `sunken`, `shade` | the page; what lies on it (card, drawer, field); a field or box on a surface; chosen or switched off |
| `ink`, `heading`, `quiet` | reading text; headlines, names, icons; hints and second words |
| `action`, `action-on`, `action-down`, `on-action` | the one main thing to do: at rest, under the pointer, pressed; words on it |
| `line`, `line-edge`, `line-field` | between lines; edge of a card or chip; edge of a field (3:1) |
| `danger`, `success` and their `-tint` | wrong or delete; it worked. Always with words, never colour alone |
| `handmade` | the leaf and its word, nothing else |
| `paper`, `on-satin`, `gold`, `table`, `table-lit` | tags; words on ribbons; letter rims; grounds of pictures |

The admin sets `ground` and `surface` to white and marks what is chosen in berry, so that cherry stays the one main action of a screen.

**Type.** DM Serif Display (`--display`) for headlines and product names, sentence case, never for a sentence. Hanken Grotesk (`--text`) for all
else. Arabic falls to Amiri and Vazirmatn by itself.

| Size | For | | Size | For |
|---|---|---|---|---|
| `title` | the page | | `lead` | the sentence under a headline |
| `section` | a part of a page | | `large` | prices, sums, counts |
| `sub` | drawer, dialog, large card | | `body` | everything that is read, buttons, fields |
| `name` | the name on a card | | `small`, `mini` | hints; a number in a badge or words on a small ribbon |

Weights: `w-text` 400, `w-strong` 500 for labels and buttons, `w-number` 600 for prices. Prices and counts have tabular figures.
Hero headline, sash and cameo letter are sized by the picture they stand in, not by this scale.

**Space**: `sp-1` to `sp-8` (4, 8, 12, 16, 24, 32, 48, 64 px). What grows with the window: `mat` (round a card's picture), `shelf` (between cards),
`gap` (between columns), `section` (between parts of a page).

**Corners**: `r-1` box to tick, `r-2` thumbnail, `r-3` field and notice, `r-card`, `r-shot` (the picture in a card), `r-pill` buttons and chips.
**Shadows**: `lift-1` small thing, `lift-2` card, `lift-3` card under the pointer or menu, `lift-4` over the page. Rosy, to the lower right,
because the light in every picture comes from the upper left. `lift-bar` only for a bar at the lower edge.
**Time**: `fast` colour, `calm` something comes or goes, `slow` it lands. One curve, `ease`. Nothing moves with reduced motion.
**Controls**: `control` 48 px for main buttons and fields, `touch` 44 px for all else that can be tapped, never less. `focus` is one ring everywhere.
**Layers**: `z-part`, `z-stick`, `z-head`, `z-over`, `z-say`, `z-skip`. Every part of a page is isolated, so a z-index inside it never competes
with the header; do not raise the header instead.

**Not tokens:** pictures drawn by the studio (satin, paper, frames, beads, and the sizes that fit words onto them), the numbers of the hero's
composition (`--h --w --cx --name`, the props), the strand's hanging, the one-off movements (swing, slip, sway), and the sizes that make the
customiser fit a window without scrolling. Change them only by looking.

## Components

| Component | Use it for | Do not |
|---|---|---|
| `.btn` | the one main thing to do with something. `is-small` on cards | two main buttons side by side |
| `.btn.is-quiet` | the second choice: Use, Cancel | |
| `.btn.is-danger` | deleting, after a question | use it to open that question |
| `.link`, `is-light` | going somewhere, or a small way out: Remove, Back | an arrow after it |
| `.field-box` | every field: `.field-label`, `.field`, `.hint`, `.field-wrong`, in this order | a placeholder instead of a label |
| `.field.is-pill` | one field that stands alone: search, her name | in a form |
| `.field-join` | a choice in front of a field, such as a country code | more than one choice |
| `.select` | 5 choices or more. Bare in the filters, with `.field` in a form | |
| `.chip` | one of 2 to 5, or a tag. `input:checked`, `aria-pressed` or `is-on` marks it | as a button that does something |
| `.check` | any of a few | |
| `.switch` | something that holds at once | in a form that has to be sent |
| `.qty` | how many | |
| `.card` with `.item` | every product. `.goods` is the only grid | a product without a card |
| `.ptag`, `.ribbon`, `.sash` | a sale; sold out wins over sale. HTML from `src/lib/sale.js` | anything that is not a price or its state |
| `.made` | made by hand | |
| `.thumbs` | pictures of one product, the shown one has a cherry edge | |
| `.drawer`, `.search`, `.gift` | bag, search, the owner's pop-up. In the admin `.sheet` | one over another |
| `.notice`, `is-good`, `is-wrong` | something to know, where it matters | for the error of one field |
| `.thread` | how far an order is: `is-past`, `is-now` with `aria-current="step"`. 3 or 4 steps | |
| `.sum`, `is-total` | lines of money, numbers at the right | |
| `.empty` | nothing here: what is so, why, one button | |

- **Wrong fields.** Say what to do, below the field, joined by `aria-describedby`; set `aria-invalid="true"`; focus the first one; keep what was typed;
  clear the message when she types.
- **Busy.** `aria-disabled` and a word such as "Sending": the button keeps its focus and size.
- **The mat.** The picture of a card has the same mat on every side it faces, whatever is written beside it. On a card that lies on its side
  the picture fills the height: at least 4:3, for an upright photograph at least a square. `scripts/check-pages.mjs` measures it.
- **"Made by hand", from 1340 px.** The large picture and the card beside it end on one line. The picture is 4:3 when the words leave it so, and a
  little taller when they are longer.
- **One edge.** Name, words and price of a card start at one left edge, also in Arabic: `dir="auto"` turns the letters, the edge stays.

Ready but not in use yet: `.field-join` for the phone field, `.thread` with New, Making, Sent for a page to follow an order.

## Words

Plain, warm, sentence case: "Pick the pieces. We'll string them." A button says what happens: "Add to bag", not "Submit". An error says what to do.
No invented facts: "pearl beads", not "freshwater pearls". No emoji, no all-caps labels, no middle dots, no arrows after links.

## Floor

320 to 2560 px wide, 360 to 1440 high. Contrast AA, 44 px targets, everything by keyboard, reduced motion, logical properties.
Before a push: `npm test`, `check-hero.mjs`, `check-pages.mjs`, `check-admin.mjs`, `check-work.mjs` in `scripts/`.
