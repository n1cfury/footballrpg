# Contributing to DYNASTY D20

Thanks for wanting to add chaos! Most contributions are new events in [`data/events.json`](data/events.json) or team list fixes in [`data/teams.json`](data/teams.json).

## The ground rules

1. **No real names. Ever.** Don't name real players, coaches, athletic directors, boosters, reporters or any other real person, and don't write an event that is obviously about one specific real person. Use stand-ins: "your starting HB", "a booster in a cowboy hat", "a rival QB", "the athletic director".
2. **Keep it PG-13.** Satire inspired by college sports headlines and Florida Man stories is the vibe. No slurs, nothing sexual, no jokes about serious violence, abuse, self-harm or real tragedies.
3. **Generic, game-agnostic effects.** Write effects that work in any game version. Say "move him to second string on the depth chart", not a menu path from one specific game.
4. **Applied by hand.** Effects are things a player does themselves in the game. Nothing that needs mods, save editing or tools.
5. **Real teams are fine; real people are not.** League Chaos fills in random team names from `teams.json` using `{team}`.

## The event format

Each event in the `events` list looks like this:

```json
{
  "id": "gw-fake-id",
  "table": "gameweek",
  "range": [2, 4],
  "tone": "bad",
  "title": "The Sovereign State of Nebrahoma",
  "flavor": "Your starting {pos} tried to buy beer with a fake ID from a state that doesn't exist.",
  "effect": "Your starting {pos} is suspended for 2 games.",
  "effectType": "BENCH",
  "howTo": "Open your depth chart and move him to second string for 2 games.",
  "onlineSafe": true,
  "tags": ["arrest"],
  "positions": "any"
}
```

| Field | Required | What it is |
| --- | --- | --- |
| `id` | yes | Unique id. Start it with the table's prefix: `gw-` game week, `off-` offseason, `nd-` new dynasty, `lc-` league chaos, `ps-` postseason, `rv-` rivalry. |
| `table` | yes | `gameweek`, `offseason`, `newdynasty`, `chaos`, `postseason` or `rivalry`. |
| `range` | yes | `[min, max]` on the d20. See "Ranges" below. |
| `title` | yes | Short headline. |
| `flavor` | yes | The one-line joke. |
| `effect` | yes | What the player does in the game. Clear and specific. |
| `effectType` | yes | One of `BENCH`, `RATING`, `CUT`, `RECRUITING`, `HANDICAP`, `SIM`, `LEAGUE`, or `NONE` for "nothing happens". |
| `fallback` | sometimes | A backup effect. **Required** when the effect changes ratings (`RATING`, or the `ratings` tag), because some games and most online dynasties can't edit ratings. Also shown to online players who don't have commissioner approval. |
| `onlineSafe` | yes | `true` or `false`. See below. |
| `tags` | yes | A list of words, like `["arrest", "food"]`. Use `"ratings"` on a `LEAGUE` event that changes ratings. Can be empty: `[]`. |
| `howTo` | no | The "How to do this" tip in plain words. If you leave it out, a generic tip for the effect type is used. |
| `fallbackHowTo` | no | The "How to do this" tip for the fallback. If you leave it out, one is guessed from the fallback's wording. |
| `tone` | no | `good`, `bad` or `neutral`. Used to mix players' own events into the right slots. |
| `positions` | no | Where `{pos}` is picked from: `any`, `offense`, `defense`, `skill`, or a list like `["CB", "FS", "SS"]`. Default is `any`. |
| `sanction` | no | `probation`, `moderate`, `heavy` or `death`. The app asks the player whether to apply these sanctions. Use it for real catastrophes only. |
| `later` | no | A reminder shown the next offseason, for deals with the devil. Example: `"Pay the devil: cut your 10 best juniors."` |
| `clearsSanction` | no | `true` if the event can end the player's sanctions. |
| `chaosRanges` | no | Advanced: a different range at a specific chaos level, like `{"floridaMan": [1, 3]}`. Every table must still cover 1-20 at every chaos level. |

### Fill-in words

You can use these in `title`, `flavor`, `effect`, `fallback`, `howTo` and `fallbackHowTo`:

- `{pos}` and `{pos2}`: random (different) positions from the event's `positions` list
- `{team}` and `{team2}`: random (different) teams from `teams.json`, never the player's own team

Anything else in curly braces fails the check.

### Ranges

Each table is a d20 table, so its ranges must cover **every number from 1 to 20, with no gaps and no overlaps**.

- Several events can share **exactly the same** range. They form a slot, and one is picked at random. That's how a table has 20+ events.
- Ranges that partly overlap (like `[2, 4]` and `[4, 6]`) are not allowed.
- Low numbers are bad, high numbers are good. `[1, 1]` is the natural 1 (catastrophe). `[20, 20]` is the natural 20 (divine intervention). Rivalry uses `[1, 2]` and `[19, 20]` for bigger swings.
- The middle of the table (the "nothing much happens" slot) should take up several numbers.

So to add a new game week event, the easy way is to copy an existing event in the slot you want and change the words. You don't need to touch any ranges.

### The `onlineSafe` flag

In online dynasties, other people run other teams. An event is **not** online safe (`"onlineSafe": false`) if it changes **any team other than the player's own**: another team's ratings, depth chart, roster or playbook.

When a player has their dynasty set to Online, those events show **Commissioner approval needed**, and the `fallback` (if there is one) is offered as a version that doesn't need approval. So for any `onlineSafe: false` event, try to write a fallback that only touches the player's own team or is a house rule.

Events that only change the player's own team, or are house rules ("no audibles this game"), are `onlineSafe: true`.

## What you need

Only [Node.js](https://nodejs.org) (the free "LTS" download), which works on Windows, Mac and Linux. No other installs, no build step. Run the commands below in a terminal opened in the project folder (on Windows, Command Prompt or PowerShell is fine).

## Check your work

Before you open a pull request, run:

```bash
node tools/check-events.js
```

(or `npm run check`). It lists any problems in plain words: missing fields, gaps or overlaps in a table, unknown fill-in words. The same check runs automatically on every pull request. The web page also checks the file when it loads and turns off any table that's broken.

## Try it on your computer

The page loads its event list from the web, so double-clicking `index.html` won't work. Start the little test server instead:

```bash
node tools/serve.js
```

(or `npm start`), then open http://localhost:8000. Only your computer can see it. Press Ctrl+C to stop.

## Hosting your own copy

It's a plain static site: `index.html`, `style.css`, `app.js`, `validate.js`, and the `data` and `fonts` folders. To put it on GitHub Pages: in the repository go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The page appears at `https://<user>.github.io/<repo>/` a minute later.

The page loads nothing from other websites (even the "Graduate" font is bundled in `fonts/`, under the SIL Open Font License in `fonts/OFL.txt`). It uses no keys, accounts, cookies or tracking, and saves only to the player's own browser.

## Sanction levels (house rules)

Loosely modeled on the kinds of penalties the NCAA has handed out over the years. The numbers are house rules, not claims about any real case. They're defined in `events.json` under `sanctions`.

| Level | What it means |
| --- | --- |
| Probation | No direct penalty, but rolls land 2 points worse for 2 seasons. |
| Moderate | Max 20 scholarship offers per cycle for 2 seasons. Bowl ban for 1 season. |
| Heavy | Max 15 offers for 3 seasons, bowl ban for 2 seasons, fewer recruiting visits, and last season's wins are vacated. |
| Death Penalty | Sim every game of the next season and accept the results, then Heavy penalties for 2 more seasons. |

## Teams

`data/teams.json` is one list of FBS schools, A to Z. It leaves out conferences on purpose: they change every year, and players can realign them in their own dynasty. Each school should appear once, in alphabetical order.

## Code changes

The app is plain HTML, CSS and JavaScript with no build step. Keep it that way, keep it readable on a phone, and keep the interface free of technical words. If a feature needs a paragraph to explain, it probably belongs under "More options" or not at all.
