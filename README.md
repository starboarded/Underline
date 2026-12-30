# Underline

A calm transit-drawing game on real city maps: draw lines between stations, run trains, and keep every station moving one week at a time.

**Play:** https://starboarded.github.io/Underline/

- Eight cities with real coastlines and rivers (GSHHG coastlines, WDBII rivers, via basemap-data-hires).
- London, Paris and Budapest are open from the start. A score on one city opens the next:

  | Score | On | Opens |
  | --- | --- | --- |
  | 300 | London | Seattle |
  | 300 | Budapest | Istanbul |
  | 450 | Seattle | Hong Kong |
  | 450 | Istanbul | New York |
  | 450 | Hong Kong | Sydney |

  Each step is harder: riders and stations arrive faster, crowds of riders turn up at one station at once, a station fails faster the more it overflows, special stations appear sooner, and the city gets busier every week from week 4. Sydney is the hardest. In every city, riders gather three times as fast at a station no line stops at, so a city left with no lines fails in the first week. Cities a player had already played before unlocks existed stay open. The table and the per-city rules are `UNLOCK` and `RULES` at the top of `game.js`; `COMING_SOON` sets how many "Coming soon" tiles the menu shows.
- The view starts close in on the first stations and widens slowly as the next station comes due, so each new station appears on screen. It reaches the whole map at 43 stations, and the city is then complete: no more stations appear, and riders arrive 15% faster every week after, compounding, so every network eventually gives way (`FULL_N` and `GROW` in `game.js`). Players can't zoom; the view fits any window size and orientation and follows resizes.
- Every Monday brings a new train and a choice of two upgrades: a new line (up to 7), two more crossings (bridges or tunnels), a carriage (six more seats on a train) or an interchange (a station that holds 18 riders, who board and change lines faster); the card says what a carriage and an interchange do. The choices are fixed per city, the same in every game, so scores don't depend on luck: lines and crossings come early and then run out, carriages and interchanges take over later. Each city's list is `offers` in `RULES`.
- A link between two stations uses one bridge or tunnel however many times it crosses water.
- A train dragged onto a line (from stock, or from another line) sets off towards a station on that line that is overcrowded, the one nearest to overflowing if there are several. If none is, it heads for the nearest station along the line with riders waiting. After that it runs as usual: it calls at every station on its way and turns round at the ends.
- A carriage dropped on a train joins it. Dropped elsewhere on a line, it joins that line's train nearest the drop point, and that train is outlined while the carriage is being dragged.
- A train or carriage held over a line lies along that line and turns a faded tint of the line it would join, so you can see where it will go before letting go.
- Lines run in straight runs at 45° steps, with tight round corners. Lines that share a stretch run side by side in lanes, curving round bends together at an even spacing, and keep the same order all along the stretch, so they never cross over each other between stops. Links of different lines that run along the same corridor are moved apart the same way, so lines never run on top of each other. Every lane keeps its full width up to its station and ends under it. The lanes leaving a station one way are centred on it: the middle ones run straight in, and the outer pair of three (of four at an interchange) bend in by 45° at the station's edge, wherever they pass over the lanes beside them hidden under the station. Under each stop a line's lanes either side are joined, so a line is never broken, and its trains keep facing along their lanes as they cross. A link that is nearly straight runs dead straight, the small difference hidden under its stations, rather than kinking beside one. A lane is drawn dotted only where its link uses a bridge or tunnel.
- At most 3 lines leave a station the same way, and 4 an interchange, so lanes never run into each other (`PORT_ST` and `PORT_IX` in `game.js`); there is no limit on lines through a station in all. A line that would be one too many one way is routed out another way where it can be; where it can't, it is refused with a red preview and a message. Games saved with more keep them.
- While paused, clicking a line's colour tag at the bottom of the screen removes that line, the same as shortening it to one stop: its trains finish their trips first.
- An empty train can be slid along its own line, live, paused or running: grab it and it follows the pointer along the line, stopping while it's held, and drawn as it is rather than as a faded copy. Let go on a stop and it calls there (facing off the end at either end of the line); anywhere else it runs on to the next stop the way it was facing. Even a line's last train can be slid this way, though it still can't be taken off its line. Carried off its line, it waits where it was last put, and dropping it on another line or off the network works as before. A train with riders aboard is moved between lines as before, and not along its own. (A train standing at a station is grabbed once it moves off, as the station takes the click.)
- **Undo.** While paused, an undo arrow appears just left of the colour tags once you change something: a line drawn, extended, shortened or removed, a stop added or dropped, a bend flipped, a train or carriage moved or placed, or an interchange placed. Each click, or Ctrl+Z (Cmd+Z on a Mac), takes back one change, newest first, putting everything exactly as it was, and the arrow goes when there is nothing left to take back. There is no redo. Running the game again forgets the changes made while it was paused, and changes made while it runs can't be undone. The tutorial has no undo.
- A game ends when a station stays overcrowded too long. The player can then view the whole network frozen as it stood (View map, for a screenshot or a closer look) or continue the same network in relaxed mode, where there is no overcrowding; riders carried after that don't go on a leaderboard or count toward unlocking cities.
- Progress saves in the browser when a city starts, every 8 in-game hours (three times a day), right after every change you make (paused or not), whenever you pause, and when you go back to the main menu or leave the page. Each city has its own save (`underline.save.<city>` in localStorage), so several cities can be in progress at once: a city can be resumed or restarted, never played twice over. With one game in progress, the main menu shows it first, with Resume and Restart; with more, the cities stay in their usual order and each one in progress carries its own Resume and Restart. (The one save kept before, `underline.save`, moves to its city's on the first visit.) If another tab saves the same city after this one, this tab stops saving it so it can't put an older game over newer progress, and asks which game to keep when you come back to it. A save that can't be opened is cleared, and the game warns you once if the browser won't store saves. Signed in, the saved game is kept on your account too, so you can carry on with it on another device (see [Cloud saves](#cloud-saves)).
- Sign in with Google to keep your best score for each city and appear on its leaderboard. Online, the pause menu and the results card each have a Leaderboard button for the city being played; it opens over the paused game and closes back to it.
- Settings (top right of the main menu) holds your username, lifetime minutes played and riders delivered, the welcome screen switch, the tutorial, and the controls (folded away).
- **Welcome screen.** The site opens on a welcome screen with an animated map, signed in or not: Start the tutorial (the button it leads you to), or Skip to the main menu. A signed-in player who has played a level before (a best or a saved game in this browser, a minute or more of play here, or a score on the account's leaderboards) gets a single Continue to the main menu instead; the tutorial stays on the menu and in Settings. Turn it off in Settings (kept in the browser, as a setting of this device). It is left out on the way back from signing in, so signing in still lands on the menu, and players who have finished the tutorial see a line saying where to turn it off (not on the Continue screen). The animation is Seattle on its real water, bridges dotted over it: the trunk's two lines sweep in off Magnolia and run side by side under the name, then I-5 comes down from the University District over the Ship Canal Bridge, round Lake Union and along the bundle through downtown to Beacon Hill, then I-90 from West Seattle over the Duwamish to Mercer Island, and last 520 along the top. The first two lines come in briskly and each line after them more slowly, so the whole network is drawn about 20 seconds in, stops popping up as each line reaches them and trains running once a line is finished. A line or stop the screen has no room for is left out (on a phone I-5 ends downtown). With reduced motion turned on in the system, it shows the finished picture, still.
- **Tutorial.** Thirteen short steps on a small made-up city with a river: stations and riders, drawing a line, trains, extending a line, adding a stop between two, a second line, crossing the river by tunnel, pause and speed, an overcrowded station and a spare train, the weekly upgrade, placing it, a few more moves, and then into London (or back to the saved game, if there is one). A step that asks for a move shows it on the map with an animated hand and moves on once you have made it; Skip step makes the move for you. Stations appear as the steps need them, riders come slowly, the clock stands still until the week's end, and no station can overflow; nothing in it is saved, ranked, unlocked or counted in the lifetime stats. It is on the welcome screen, the Tutorial button at the top of the main menu, and in Settings, any time. On a tall screen the city is turned a quarter, with the river along the bottom.
- Cities drawn in the city editor and published by an admin appear after the eight cities, each with its author, its own leaderboard and its unlock rule (see City editor below).

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page: styles, menu and HUD markup. |
| `game.js` | The game. |
| `maps.js` | City water maps. |
| `editor.js` | The city editor: water, stations week by week, and details (hosted site only, for editors). |
| `online.js` | Google sign-in, usernames, leaderboards, synced stats, cloud saves, the admin screen and the city editor's lists of cities (hosted site only). |
| `vendor/supabase.js` | supabase-js 2.120.0 browser build (MIT, see `vendor/supabase-js.LICENSE`). |
| `supabase/schema.sql` | The games database: players, scores, leaderboard view, stats (per player and General users), admins, city editors and their cities, saved games, and access rules. |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` | Tab and home-screen icons. |
| `google8b61c00b9c3df50d.html` | Proves to Google Search Console that this site is yours; leave it in place. |
| `dist/underline.html` | Single-file build for offline play, without sign-in (not linked from the site). |
| `tools/build_single.py` | Rebuilds `dist/underline.html` from the files above. |
| `tools/difficulty.js` | Plays every city with a bot many times and reports scores, days survived and how often it unlocks the next city. After changing `RULES` (including a city's weekly `offers`) or `PACE` in `game.js`, run it with `--search` first to find strong strategies for the new rules. |
| `tools/bot-strategies.json` | The strongest bot strategy found for each city, which `tools/difficulty.js` plays. |
| `changes.md` | Every fix and feature in the order it was made, with totals at the top. |
| `CLAUDE.md` | Working notes for Claude Code sessions on this repository. |

After changing `index.html`, `game.js`, `maps.js`, `editor.js` or `online.js`, run:

```bash
python3 tools/build_single.py
```

Besides rebuilding the single file, it writes a hash of each script's contents into its address in `index.html` (`game.js?v=1a2b3c4d`), so players get the new scripts as soon as the new page loads instead of a cached older copy.

GitHub Pages serves the repository root of `main` as is; there is no build step on the server.

## Sign-in and leaderboards

Scores live in a Supabase project of their own (not shared with any other app). The database is generic: `scores` rows carry a `game` and a `level`, so other games can use the same players and usernames later.

- `players`: one row per signed-in person, with a unique username (3 to 20 letters, numbers, `_` or `-`; case is ignored when checking for duplicates).
- `scores`: each player's best score per game and level. A lower score sent later changes nothing.
- `leaderboard`: a view of scores with usernames, rank and player count.

Anyone can read the leaderboards. Signed-in people can only write their own rows; the database enforces this with row level security, so the publishable key in `online.js` is safe to publish. Never put the secret (`service_role`) key in this repository.

Scores are reported by the player's browser, so a determined player could send a made-up score. The database rejects Underline scores that are impossible for the length of the game (more than 2 × (days + 5)² riders, or 6 × for a city from the city editor, which can start with more trains and stations) but cannot catch a plausible fake. To remove a score, delete its row in the Supabase table editor.

A game is ranked by its score when the station overflowed; riders carried after continuing in relaxed mode don't count. A best set while signed out is uploaded the next time you sign in on that browser.

## Lifetime stats and admins

The game counts minutes played (while a game is open and someone has touched the mouse or keyboard recently) and riders delivered, and keeps the totals in the browser. It also sends them to the database about once a minute: signed in, to the account through `add_play()`, so Settings shows the account's totals across browsers; signed out, to General users through `add_guest_play()`, one total for everyone playing signed out. Play counts where it was played: signing in or out sends what's waiting first.

- `player_stats`: seconds, riders and last played per player and game. Only `add_play()` can change it, a day of play and a believable number of riders at a time. Players can read their own row.
- `guest_stats`: General users, the seconds, riders and last played of everyone's signed-out play added together. Anyone can add to it through `add_guest_play()`, within the same per-call limits and an allowance that refills at 100 seconds of play per second and holds a week; play it turns away waits in the browser and is sent again later. Only admins can read it.
- `admins`: accounts that may read everyone's stats. An admin sees "Players and game totals" in Settings: total minutes, riders and players, General users first, then every player's last game.

To add an admin, put their username in the `insert into public.admins` line at the end of `schema.sql` and run the whole file again; they must have picked that username first.

## Cloud saves

Signed in (with a username picked), each city's game in progress is kept on the account as well as in the browser, so it can be picked up on another device: open Underline there, sign in, and the main menu offers to resume it.

- `saves`: one row per player and city (`underline-<city>`; the single `underline` row from before moves to its city's on the first sign-in) holding the save exactly as the game writes it in the browser (or none once the game has ended), a revision number and when it was saved. Players can read only their own; it changes only through `put_save()`.
- `put_save(game, save, revision)` replaces the save only if the account still holds the revision the browser last saw, and returns the new revision; otherwise it returns nothing and changes nothing. So a device that has fallen behind can never put an older game over a newer one.

While a game is being played, its saves go up at most every 20 seconds, at once on the way back to the main menu, when a game ends, and when the page is hidden or closed. The browser checks the account for games saved elsewhere when you sign in, when you come back to the page, and every minute while it's in view. For each city, each browser remembers the last save it and the account agreed on (`underline.cloud` in localStorage), and compares both sides with it:

- Only this browser's game changed: it goes up.
- Only the account's changed: it comes into this browser quietly, and the main menu shows it.
- Every save also carries its history: the game it started as, and how far each session played it. When one save is simply the other played on further (the same game, nothing played differently since), the one further on is kept, whichever side it's on and without asking, even in place of the game open here, as long as that hasn't moved on (it switches at a quiet moment and says so).
- Only games that went different ways are put to you: one game played on separately on two devices, or a city started separately on each. The card names the city, says how the two differ, and shows each side (This device, or Playing here when it's the game open, and Your account, from another device) with a map of its network, its week, day, riders and lines, and when it was saved, then Keep this device's game (Keep the game you're playing) or Keep the account's game; the one further on is the default. The game you don't keep is deleted. A question about another city waits for the main menu; one city is asked about at a time.
- The account has no game (it ended on another device, say): a copy of that same game here, unchanged and not open, is cleared too; any other game here goes up, as there's nothing on the account to lose.

A game played signed out goes up the next time you sign in, as long as the account hasn't changed meanwhile. Signing out sends anything waiting first. Signing in to a different account on the same browser brings in that account's games in place of the ones here, which stay on the account they went up to (one that hadn't gone up yet is asked about instead; for a city the account has no game in, it gets the one here). Offline, nothing is lost: the browser keeps its save and sends it once it can reach the database. Tests, the tutorial and the city editor's play-tests are never saved, so they never go up.

To switch cloud saves on, run `supabase/schema.sql` again in the SQL Editor (it keeps existing data). Until then the game saves in the browser only, as before. Saves per city need nothing more in the database: they are rows of the same table.

### Setting it up

1. **Supabase project.** At supabase.com, create a new project (for example "games"). From Project Settings, copy the project URL (`https://<ref>.supabase.co`) and the publishable key (`sb_publishable_...`; on older projects, the `anon` public key).
2. **Database.** In the project's SQL Editor, paste all of `supabase/schema.sql` and run it.
3. **Google sign-in client.** In Google Cloud Console, create a project, then in Google Auth Platform:
   - Branding: app name "Underline", your support email; under authorized domains, add `<ref>.supabase.co`.
   - Audience: External, then publish the app so anyone with a Google account can sign in (otherwise only listed test users can).
   - Clients: create a Web application client with authorized JavaScript origin `https://starboarded.github.io` and authorized redirect URI `https://<ref>.supabase.co/auth/v1/callback` (Supabase shows this exact address as the callback URL on its Google provider page). Copy the client ID and client secret.
4. **Connect them.** In Supabase, Authentication > Sign In / Providers > Google: turn it on and paste the client ID and secret.
5. **Allowed return address.** In Supabase, Authentication > URL Configuration: set the Site URL to `https://starboarded.github.io/Underline/` and add the same address under Redirect URLs.
6. **Point the game at it.** Put the project URL and publishable key in `SUPABASE_URL` and `SUPABASE_KEY` at the top of `online.js`, then push.

Until step 6, the hosted game runs without the sign-in button.

After pulling a change to `schema.sql`, run the whole file again in the SQL Editor; it keeps existing data.

## City editor

Players an admin approves can draw cities of their own, and admins choose which go into the game.

- **Editors.** An admin adds a player by username on the City editors tab of the Admin screen (Admin at the top of the main menu, or in Settings); the player must have picked that username first. Admins can remove editors there too. Signed in, editors and admins see a City editor card after the cities in the main menu, which lists their cities with a preview of each.
- **Step 1, Water.** Paint water, or paint land to make islands, with a brush; draw a river along a smooth curve; or fill an area corner by corner. A slider sets the width. A new city opens with a choice of starting maps (a river, two rivers, an estuary, a coast, a bay, lakes, or the water of any of the eight cities), and the Water step can switch to another at any time.
- **Reference image.** In the Water step, Import an image puts a picture (a map screenshot, say) over the map to paint the water along. Opacity and Size sliders, Move to drag it into place, Show to hide it, Remove to delete it; the Stations step can show it too. It stays on the device that imported it (in the browser's IndexedDB, under the city's id): it isn't saved with the city, uploaded, or seen by admins or players.
- **Step 2, Stations.** Weeks 1 to 20, one at a time, with a strip along the bottom to jump between them. In week 1, the stations there from the start and those that arrive during the week; in every later week, the stations that arrive during it. They arrive one after another, spread evenly over the week, in the order they were placed, so editors don't pick exact times. Nine shapes; click a station to change its shape or week, drag it to move it. Each week also sets the two upgrades players choose from when it ends (a new line, 2 crossings, a carriage or an interchange); "Fill every week's upgrades like" copies one of the eight cities' lists. A dashed box shows what players will see by the end of the week. Stations must stay inside the play area, out of the water and apart; at most 12 arrive in a week and 90 in all. After the last station the city is complete and riders come 15% faster every week, as in the eight cities.
- **Step 3, Details.** The name, where it is, the line on its menu card, bridges or tunnels, starting lines, trains and crossings, how fast riders come (like London, Seattle, Hong Kong or Sydney), train speed, its line colours, and a suggested unlock: always open, or after a score in one of the eight cities. A checklist says what still needs doing before it can be submitted.
- **Difficulty.** Next to the checks in Details, a Difficulty tab scores the city from 1 to 10. The editor play-tests it: the bot from `tools/difficulty.js` plays it 12 times, seeded, in a hidden copy of the game (`index.html?sim` in a frame, which saves nothing, keeps no stats and plays no sound), which takes a second or two. The median number of days the games last sets the score, on a scale from the same bot on the eight cities: London 3, Seattle 4, Hong Kong 5, New York 6, Sydney 8 (`DIFF_REF` in `editor.js`). The tab shows the city of similar difficulty and how many test games were still going each week. The checks warn when the whole city looks very hard (8.5 or more), or when a week loses many test games early on or with a burst of new stations, and say why where they can (stations no line could reach, many new stations, too few trains at the start). The score is saved with the city for the version it was worked out for, so admins see it on each city's card; when an admin looks through a city, Details play-tests it again. Checked on 420 generated cities, which the bot played 6 times each: scores from separate sets of 3 games were within a point of each other for 82% of the cities.
- **Save, Try it, Submit.** Save keeps the city in the editor's account to carry on another time (up to 50 cities each); until it is saved, changes are also kept on the device. Try it plays the city as drawn, without saving anything or setting a best. Submit checks the city and sends it to the admins; it can't be changed while in review, but it can be withdrawn. Undo and redo, zoom and pan work with the mouse, keys and touch; the ? button lists every control.
- **Admins.** The Cities tab of the Admin screen lists cities waiting for review, published cities and editors' cities in progress, each with a preview. An admin can test-play any of them (the game doesn't save, unlock or post scores, and ends with a way back), look through every step and week read-only, publish it with its unlock (the editor's suggestion to start with), send it back to its editor with a note, unpublish it, change the order published cities appear in, or delete it.
- **In the game.** Published cities load for everyone, signed in or not, and are kept in the browser so they show at once on the next visit. Each has its own leaderboard under a fixed id (`c-` and 8 letters and digits), so renaming or republishing a city keeps its scores; saved games work as in the eight cities.

The way in for editors is a City editor card after the cities in the main menu; set `ENTRY` at the top of the city editor section of `online.js` to `'bar'` to show it as a button fixed at the bottom of the menu instead. Published cities follow the eight cities in the menu under a heading of their own, "Made by players"; set `EDITOR_CITIES` near the top of `game.js` to `'mixed'` to list them straight after the eight cities instead. A saved game of a published city is only offered to resume while the city's water, stations, upgrades and starting setup are as they were.

In the database, `editors` lists the approved players and `levels` holds every city (its drawing, status, admin note, and once published its id, unlock and order). Editors can only change their own drafts; submitting, withdrawing, publishing, sending back, unpublishing and reordering go through functions that check who is asking. Anyone can read published cities.

To switch the city editor on, run `supabase/schema.sql` again in the SQL Editor (it keeps existing data). Until then, the hosted game works as before, and admins who open the city editor are told the database needs the update.
