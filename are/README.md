# ARE Cube

A turning 3D cube with one ARE 5.0 division on each face. Plain HTML, CSS, and JavaScript (ES modules). No build step, no framework.
Served at `/learn-/are/`. Module id: `are`. Built for iPhone, iPad, and Mac Safari.

## Files

- `index.html`: the page. Loads `/shared-ui/` tokens, base, shell, then `css/theme.css` and `css/app.css`.
- `css/theme.css`: module colors. Dark is the blueprint (navy ground, white and pale-cyan lines). Light is a whiteprint (white ground, navy lines). Each division has a line color (`--div-pcm` and so on). Check it with `node /shared-ui/check/contrast.mjs /shared-ui/tokens.css are/css/theme.css`.
- `js/app.js`: the cube faces, the division panel, and the five tabs.
- `js/drawings.js`: the six line drawings on the faces (inline SVG, original, one per division).
- `js/viz.js`: the PASSED stamp, the study calendar heatmap, and the mastery bars.
- `js/cube.js`: drag, momentum, snap to a face. `js/cube-math.mjs`: rotation math.
- `js/logic.mjs`: pure logic (Leitner, weak topics, CSV and JSON import, merge, export, exam countdown).
- `data/pcm.json`, `pjm.json`, `pa.json`, `ppd.json`, `pdd.json`, `ce.json`: one file per division.
- `tests/*.test.mjs`: Node tests. Run `node --test are/tests/*.test.mjs` from the repo root.

## Use

- Drag or swipe to turn the cube. It coasts and snaps to a face. Arrow keys turn it on a Mac. The arrow buttons and the division chips do the same without dragging, and they jump straight there when the system asks for reduced motion.
- Tap a face (or press Enter, or "Open") to open the division. A bottom sheet opens on phones. A side panel opens on wide screens.
- Tabs: Flashcards, Practice, Progress, Weak topics, Exam.
- Deep links: `#pcm/cards`, `#pcm/practice`, `#pcm/progress`, `#pcm/weak`, `#pcm/exam`. Add `?topic=<topic id>` to filter.
- Opening a division writes the Continue record (`SharedUI.resume.set`), so the Learn hub shows "Continue: ARE Cube".

## Data files

```json
{
  "division": "pcm",
  "name": "Practice Management",
  "placeholder": false,
  "topics": [{ "id": "b101-basics", "name": "B101 Basics" }],
  "cards": [{ "id": "c001", "topic": "b101-basics", "front": "...", "back": "...", "source": "...", "shared": ["pcm", "pjm", "ce"] }],
  "quiz": [{ "id": "q001", "topic": "pcm-finances", "q": "...", "opts": ["a", "b", "c", "d"], "correct": 2, "exp": "...", "shared": ["pcm", "ce"] }]
}
```

- Topic ids belong to one file. The same topic id can appear in several files.
- A card or question that appears on more than one face has the same `id` in each file and a `shared` list of division ids. The UI shows "Shared: PcM · PjM · CE".
- Progress is keyed by item id and kept in one global record. A review on one face counts on every face that has the item.
- Text is plain. Line breaks show (`white-space: pre-line`). The UI never uses `innerHTML` for card or quiz text.
- `pa`, `ppd`, and `pdd` are placeholders: `placeholder: true` and empty lists. The UI shows "No cards yet".

## Study rules

- Leitner, 5 boxes. Got it moves a card up one box (a new card goes to box 2). Missed sends it to box 1. A card is due again after 1, 2, 4, 8, or 16 days for boxes 1 to 5. Mastered means box 5.
- A session is up to 20 cards: due cards first, then new ones. A missed card comes back once at the end of the session. That second look does not change its box.
- Practice rounds hold up to 10 questions: unseen first, then the most missed.
- Weak topics rank by miss rate. Card misses and wrong practice answers both count. A topic needs 3 reviews or answers.
- Study days and the streak are kept per division (the division you were in when you studied).

## Storage

Uses `SharedUI.store('are.')`. Keys (all prefixed `are.`):

- `progress`: card id to `{ box, due, n, m, last }`. Global.
- `quiz`: question id to `{ n, c, last }`. Global.
- `cards.<division>`: imported `{ topics, cards, quiz }`.
- `counts.<division>`: reviews per day, `{ "YYYY-MM-DD": n }` (card grades and practice answers). Saves from before this key existed have only `days.<division>`; those days load as a count of 1. Kept for the last 400 days.
- `days.<division>`: study days. `exam.<division>`: `{ date, status, passedDate, notes }`.
- `face`: the last face shown.

The hub's Data section exports and imports all of these (and every other key on the origin).

## Import and export

Open a division, Flashcards tab, "Import and export". Pick a file or paste text, then Preview, then Add.
Imported items merge with the file items by `id`. An imported item replaces a file item with the same id.

**CSV** (or tab-separated): columns `topic, front, back`, and an optional fourth `source`. A header row is fine. Quotes may wrap cells that hold commas or line breaks.
Topic names make topics. Ids come from the text, so importing the same file twice does not duplicate cards.

```csv
topic,front,back,source
Finance,"What is utilization?","Direct time over total time",My notes
```

**JSON**: the data file shape above. `topics`, `quiz`, `source`, and `shared` are optional. A bare array of cards also works.
A card topic may be a topic id or a topic name. Unknown names become new topics. A file whose `division` names another division is refused.
A file made by Export also holds `progress`, `quizProgress`, `exam`, and `days`. Import restores them (the record with more reviews wins).

**Export** saves `are-<division>-YYYY-MM-DD.json`: the merged topics, cards, and questions, plus progress for them, the exam record, and study days.

"Remove imported cards" and "Reset progress" sit beside Export. Both ask first.

## Blueprint look

- Cube faces are blueprint sheets: grid, frame, a ruler of tenths, a title block with the CMRLM mark, and one line drawing per division (PcM agreement sheet, PjM Gantt, PA site plan, PPD floor plan, PDD wall section, CE hard hat and punch list).
- The level on a face fills from the bottom and a tag shows the percent (for example "▽ 42%"). The level is how far the division's cards have climbed the five boxes: a card in box b counts b/5, so it reaches 100% only when every card is mastered. The face line still says how many are mastered.
- When a division's status is Passed, a rotated rubber stamp (PASSED, the abbreviation, the passed date, CMRLM) shows on the face and in the panel header. It animates once when the status changes to Passed. The ink texture is the `#ink` filter in `index.html`.
- Study log: the cube screen shows a calendar heatmap for all divisions (26 weeks, one square a day, darker means more reviews). The Progress tab shows the same for one division, then mastery bars per topic (cards in box 4 or 5, and quiz accuracy). Tap a square to read its day.
- Export and Import carry `counts`. Old exports without it still import.
- Fonts: IBM Plex Mono and Barlow Condensed from Google Fonts, with system fallbacks. Text sizes use rem, so Dynamic Type scales them. Motion stops when the system asks for reduced motion.
