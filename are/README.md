# ARE Cube

A turning 3D cube with one ARE 5.0 division on each face. Plain HTML, CSS, and JavaScript (ES modules). No build step, no framework.
Served at `/learn-/are/`. Module id: `are`. Built for iPhone, iPad, and Mac Safari.

## Files

- `index.html`: the page. Loads `/shared-ui/` tokens, base, shell, then `css/theme.css` and `css/app.css`.
- `css/theme.css`: module colors (light and dark). Check it with `node /shared-ui/check/contrast.mjs /shared-ui/tokens.css are/css/theme.css`.
- `js/app.js`: the cube faces, the division panel, and the five tabs.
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
