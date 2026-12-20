# DYNASTY D20

**Roll a d20. Ruin your dynasty. Laugh about it.**

DYNASTY D20 is a tabletop-RPG-style chaos roller for college football video game dynasty modes. Tap **Roll** and you get an event: a suspension, a scandal, a ratings boost, a deal with the devil, or chaos across the whole league. Then you make that change in your game, by hand.

It works with any game version (NCAA Football 14, College Football 25 and 26, mods like NCAA 14 Revamped, and whatever comes next) and with both offline and online dynasties.

<!-- SCREENSHOT PLACEHOLDER: add a phone screenshot at docs/screenshot.png, then replace this comment with:
![DYNASTY D20 on a phone](docs/screenshot.png) -->
> 📸 *Screenshot coming soon.*

## How to play

1. Open the page on your phone. Nothing to install, no account.
2. Optional: tap the gear and pick your game and whether your dynasty is offline or online.
3. Before each game, tap **Roll** on the **Game Week** tab.
4. Do what the card says in your game. Every card has a **How to do this** tip.

The page keeps track of the season and week for you. Rolling for a game moves to the next week. After week 12 it switches to the postseason. Tap the season pill at the top to fix the week if you need to.

### The rolls

| Tab | When to roll |
| --- | --- |
| **Game Week** | Before every game. Mostly suspensions, house rules and small boosts. |
| Game Week + **Postseason game** | Bowls, title games, playoffs. Players skipping for the draft, coaches leaving, curfew trouble. Turns on by itself after week 12. |
| Game Week + **Rivalry game** | Bigger swings: two dice are rolled and the wilder one counts. Stolen trophies, painted statues, viral trash talk. |
| **Offseason** | Once, after your bowl game. Transfers, recruiting swings, training camp. |
| **New Dynasty** | Once, when you take over a program. Big, long-term deals with the devil. |
| **League Chaos** | Whenever you want. Picks a random team and position and messes with them. |

A **natural 20** (gold die) is divine intervention. A **natural 1** (black die) is a catastrophe.

### Settings and "More options"

- **Game and dynasty type.** Changes small help text. If your game can't edit player ratings, events that need it give you a backup effect instead.
- **Online dynasties.** Anything that changes another team is marked **Commissioner approval needed**, with a backup that only touches your own team, so nobody's league gets wrecked without consent.
- **League code.** Everyone who types the same code gets the same roll for the same season and week. Great for commissioners. Leave it empty for normal random rolls.
- **Chaos level.** Mild (fair dice), Spicy (rolls land 2 worse) or Florida Man (4 worse). Natural 1s and 20s always stay.
- **Which rolls are on.** Turn any table off.
- **League Chaos teams.** Pick from the whole league, only your conference, or only computer-run teams.
- **Sanctions.** None, Probation, Moderate, Heavy or Death Penalty. Some catastrophes also bring sanctions, and the app asks: *Apply sanctions? Yes / I'll pretend I didn't see that.* While sanctions are active a banner shows the level and seasons left, and counts down when you start a new season.
- **Add your own event.** Name, joke, what happens, good or bad. It's saved on your phone and mixed into your rolls.
- **Copy for Discord / Facebook.** Turns this season's rolls into a post you can paste.

Your roll history and settings are saved on your phone automatically. If your browser blocks saving (some private modes do), everything still works; it just won't remember.

### Sanction levels (house rules)

These are loosely modeled on the kinds of penalties the NCAA has handed out over the years: probation, scholarship cuts, bowl bans, limits on recruiting visits and contact, vacated wins, and, once, a canceled season. The numbers below are house rules for the game, not claims about any real case.

| Level | What it means |
| --- | --- |
| Probation | No direct penalty, but rolls land 2 points worse for 2 seasons. |
| Moderate | Max 20 scholarship offers per cycle for 2 seasons. Bowl ban for 1 season. |
| Heavy | Max 15 offers for 3 seasons, bowl ban for 2 seasons, fewer recruiting visits, and last season's wins are vacated. |
| Death Penalty | Sim every game of the next season and accept the results, then Heavy penalties for 2 more seasons. |

## Rules of the road

- The app never reads, changes or automates your game, saves or rosters. No mods, no scripts. You make every change by hand.
- Everything is fiction. No real players, coaches or other real people are named.
- Fan-made. Not affiliated with any game publisher, school, conference or the NCAA.

## Add events to the official list

The event tables live in [`data/events.json`](data/events.json), and the teams in [`data/teams.json`](data/teams.json). Pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it explains the event format, the no-real-names rule, and the `onlineSafe` flag. A check runs on every pull request to make sure each table still covers 1 to 20.

## Hosting it yourself

It's a plain static site: `index.html`, `style.css`, `app.js`, `validate.js` and the `data` folder. No build step.

**GitHub Pages:** in your repository, go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. Your page appears at `https://<your-user>.github.io/<repo>/` a minute later. (GitHub Pages on a private repository needs a paid GitHub plan; otherwise make the repository public.)

**Testing on your computer:** the page loads its event list over the web, so opening `index.html` straight from a folder won't work. From the project folder run:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

**Checking the event file:**

```bash
node tools/check-events.js
```

## License

MIT. See [LICENSE](LICENSE).
