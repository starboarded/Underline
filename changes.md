# Changes

- Total changes: 123
- Features: 65
- Fixes: 58

Every bug fix and feature, in the order they were made. A feature is something new, or a deliberate change to how the game plays or looks. A fix corrects something that was broken, looked wrong, or was tuned wrong (balance changes count as fixes).

| # | Date | Type | Change |
| --- | --- | --- | --- |
| 1 | 2026-12-06 | Feature | The game: draw lines between stations on real city coastlines and rivers; trains carry riders to stations of their shape; a new train and an upgrade choice every week; the game ends when a station stays overcrowded too long. Hosted on GitHub Pages, with a single-file offline build. |
| 2 | 2026-12-06 | Feature | Google sign-in, usernames and a leaderboard for each city (best standard-mode scores, ranks on the city cards and on the results card). |
| 3 | 2026-12-07 | Feature | Sign-in and leaderboards switched on for the hosted site, connected to the games database. |
| 4 | 2026-12-07 | Fix | Trains turn smoothly round bends instead of snapping to each short piece of track. |
| 5 | 2026-12-07 | Fix | Lines are routed so they don't run on top of other lines between different stops; flipping a link's bend by hand still wins. |
| 6 | 2026-12-07 | Fix | Line-end Ts turn to a free direction at shared stops and never overlap. |
| 7 | 2026-12-07 | Feature | "Choose city" renamed "Main menu". |
| 8 | 2026-12-07 | Feature | Settings screen: username, lifetime minutes played and riders delivered, and the controls. The controls list and the download link moved off the main menu. |
| 9 | 2026-12-07 | Feature | Lifetime stats saved to the player's account, and an admin screen listing every player with game totals. |
| 10 | 2026-12-07 | Feature | Favicon for the site and the offline file. |
| 11 | 2026-12-07 | Feature | Cities unlock in tiers by score (London, Paris and Budapest open from the start), with a toast and a line on the results card; cities already played stay open. |
| 12 | 2026-12-07 | Feature | Later tiers are harder: busier, with special stations sooner and quicker overflow. |
| 13 | 2026-12-07 | Feature | Locked city tiles say what opens them, and "Coming soon" tiles show more cities on the way. |
| 14 | 2026-12-07 | Feature | The saved-game tile has Resume and Restart buttons. |
| 15 | 2026-12-07 | Fix | An idle game ends in week 1: riders gather three times as fast at a station no line stops at. |
| 16 | 2026-12-07 | Feature | Later cities get crowds (several riders at once), get busier every week from week 4, and a station overflows faster the further over capacity it is. |
| 17 | 2026-12-07 | Feature | Difficulty bot (tools/difficulty.js) that plays every city to measure how hard it is. |
| 18 | 2026-12-07 | Fix | Unlock scores lowered: Hong Kong and New York open at 450 (was 600), Sydney at 450 (was 800). |
| 19 | 2026-12-07 | Fix | Hong Kong opens Sydney at 600. |
| 20 | 2026-12-07 | Feature | Admin button in the top bar for admins; a failed admin check is explained in the browser console. |
| 21 | 2026-12-07 | Feature | Auto-zooming view: it starts close in on the first stations and widens as new stations come due. Pinch and ctrl+wheel zoom are off during a game; short landscape screens get a compact HUD. |
| 22 | 2026-12-07 | Fix | Every line-end T points along one of the eight 45° directions and turns to keep clear of lines, other Ts and stations. |
| 23 | 2026-12-07 | Fix | A deleted line stays faded only where its trains still have to drive, instead of leaving its last whole link on the map. |
| 24 | 2026-12-07 | Fix | A train moved by an edit settles onto its route even while the game is paused. |
| 25 | 2026-12-07 | Feature | Autosave every 8 in-game hours and whenever the game is paused (was every 10 real seconds). |
| 26 | 2026-12-07 | Fix | A new version of the game loads with the page, instead of up to ten minutes later from the browser's cache. |
| 27 | 2026-12-07 | Fix | The help text for removing a line matches how deleted lines now fade. |
| 28 | 2026-12-07 | Feature | Google site verification file, for Google sign-in. |
| 29 | 2026-12-07 | Feature | Every game starts in standard mode; after a loss you can continue the same network in relaxed mode (no overcrowding, not ranked). The mode picker is gone. |
| 30 | 2026-12-07 | Feature | One "Coming soon" tile instead of two. |
| 31 | 2026-12-09 | Feature | Weekly upgrades come from a fixed list for each city, the same in every game: lines and crossings early, carriages and interchanges later. |
| 32 | 2026-12-09 | Feature | Up to 7 lines. |
| 33 | 2026-12-09 | Feature | A link between two stations uses one bridge or tunnel however many times it crosses water. |
| 34 | 2026-12-09 | Feature | A city is complete at 43 stations: no more stations appear, and riders come 15% faster every week after. |
| 35 | 2026-12-09 | Fix | Rider pace retuned: Seattle a little faster, New York a little slower. |
| 36 | 2026-12-09 | Feature | The difficulty bot picks its own upgrades, plays repeatable seeded games and searches for strong strategies (saved in tools/bot-strategies.json). |
| 37 | 2026-12-09 | Fix | Budapest: stations and riders arrive a little faster (tried 1.12, settled on 1.06). |
| 38 | 2026-12-09 | Fix | New York: stations and riders arrive at 1.1, about as hard as before the fixed weekly lists. |
| 39 | 2026-12-09 | Fix | Sydney: stations and riders arrive at 1.35, so the fixed weekly lists leave it only slightly easier than before. |
| 40 | 2026-12-09 | Fix | Sydney's unlock score in Hong Kong set to 500, then 450. |
| 41 | 2026-12-09 | Fix | Riders board any train that gets them there within 1.5 trips of their best route; a line one stop slower used to carry none of them and skip the stop. |
| 42 | 2026-12-09 | Feature | View map after a loss: the whole network frozen as it stood, with a bar back to the results. |
| 43 | 2026-12-09 | Fix | Dotted water crossings: dots spread evenly over the water, never sitting on a solid stretch. |
| 44 | 2026-12-09 | Fix | Every change is saved as soon as it's made, paused or not; a new game is saved at once, and pausing always saves. |
| 45 | 2026-12-09 | Fix | An older tab can no longer overwrite newer progress saved by another tab; coming back to it offers to load the save, keep playing, or go to the menu. |
| 46 | 2026-12-09 | Fix | A save taken mid-drag leaves out a line still being drawn. |
| 47 | 2026-12-09 | Fix | When browser storage is full, the old save makes room for the new one; the player is told once if saves can't be stored. |
| 48 | 2026-12-09 | Fix | A damaged or older save can't break the menu or Resume: it is checked, missing parts default, and one that won't open is set aside with a message. |
| 49 | 2026-12-09 | Fix | The game also saves when Chrome freezes a background tab. |
| 50 | 2026-12-10 | Fix | Trains turn round at the end of a line without piling their carriages on the last stop; every rider stays in the car they're in. |
| 51 | 2026-12-10 | Fix | A save taken while a carriage was moving off a full train no longer puts too many riders on the smaller train. |
| 52 | 2026-12-10 | Fix | The end-of-week save always includes the upgrade choice. |
| 53 | 2026-12-11 | Feature | General users row on the admin screen: everyone's play while signed out, added together. |
| 54 | 2026-12-11 | Fix | Play while signed out no longer moves to the next account that signs in on that browser. |
| 55 | 2026-12-13 | Feature | A train placed on a line sets off toward an overcrowded station on it, or else the nearest station with riders waiting; after that it runs as usual. |
| 56 | 2026-12-13 | Fix | Lines bend in to every station they stop at: no breaks where a line changes lanes at a busy station, and trains always pass under the stations they serve. |
| 57 | 2026-12-13 | Fix | Line-end Ts at interchanges start beyond the white ring, instead of hiding their shaft under it. |
| 58 | 2026-12-13 | Fix | A carriage dropped on a line joins that line's nearest train, not the one with the fewest carriages; where lines run side by side, the line under the pointer decides. |
| 59 | 2026-12-13 | Feature | The train a carriage will join is outlined while the carriage is dragged. |
| 60 | 2026-12-13 | Feature | While paused, clicking a line's colour tag at the bottom of the screen removes the line; its trains finish their trips first. |
| 61 | 2026-12-13 | Feature | A train or carriage held over a line lies along it and turns a faded tint of the line it would join, so you can see which line it goes on before letting go. |
| 62 | 2026-12-14 | Fix | Lines are less rounded: corners are tight arcs, and lines sharing a stretch curve round each bend together at an even spacing, instead of in wide, uneven curves. |
| 63 | 2026-12-14 | Fix | Lanes no longer sweep in to stations in long S-curves. A lane that passes under a station runs straight through it (so two lines side by side never bend), and a lane further out turns in at 45° just before the station and back out after it. |
| 64 | 2026-12-14 | Fix | A lane that only brushes a shoreline is no longer drawn with a stray bridge dot: lanes are dotted only where their link uses a bridge or tunnel. |
| 65 | 2026-12-14 | Fix | Lines sharing a stretch keep the same order along all of it, so they no longer swap lanes between stops and run over each other. The order is set by where each line goes once the stretch ends. |
| 66 | 2026-12-14 | Fix | With three lines through a station, the middle one runs straight through and the outer two turn in at 45°, instead of all three bending. |
| 67 | 2026-12-14 | Fix | A lane that fits under a station meets the lane it continues in under the station, instead of detouring through the centre and crossing its neighbours. |
| 68 | 2026-12-14 | Fix | A lane turning in to a station is drawn beneath the lanes beside it, so their edges stay clean instead of being cut across. |
| 69 | 2026-12-14 | Feature | A station takes 4 lines at most, and an interchange 6. A line dragged to a full station is refused with a red preview and a message; games saved with more keep their lines. |
| 70 | 2026-12-14 | Fix | Letting go of a link after dragging it somewhere it couldn't go (no crossings left, or a full station) no longer flips its bend as well. |
| 71 | 2026-12-14 | Fix | Lanes no longer turn in, taper or tuck under each other near stations. Line drawing was rewritten: every lane keeps its full width straight up to its station and ends under it, and where a line goes on through a stop its lanes either side are joined under the station, so a line is never broken. |
| 72 | 2026-12-14 | Feature | A station whose lanes reach past its shape stands on a white platform just big enough to cover them, and an interchange's ring grows the same way. Riders, overcrowding rings, line-end T's and clicks on the station all go by the bigger size. |
| 73 | 2026-12-14 | Fix | Links of different lines that run along the same corridor (parallel and close, not only those between the same two stops) are moved apart like lanes, so lines no longer run on top of each other. Of two leaving a stop the same way, the one that turns off first takes the side it turns to. |
| 74 | 2026-12-14 | Fix | A link that is nearly straight runs dead straight, the small difference hidden under its stations, instead of making a little kink just beside a station. |
| 75 | 2026-12-14 | Fix | A train standing at a stop, or crossing from one lane to the next under a station, faces the way its lanes run instead of turning partly sideways. |
| 76 | 2026-12-14 | Fix | Stations no longer stand on white platforms or grow to cover their lanes: every station, and every interchange's ring, is drawn at its own size again. Riders, overcrowding rings, line-end T's and clicks go by that size too. |
| 77 | 2026-12-14 | Feature | The lanes leaving a station the same way are centred on it. The middle ones run straight in; the outer pair of three at a station, and of four at an interchange, bend in by 45° with a tight corner where they reach the station's edge. They keep their full width, and wherever one passes over the lane beside it, that is hidden under the station. |
| 78 | 2026-12-14 | Feature | At most 3 lines leave a station the same way, and 4 an interchange, in place of the limit of 4 lines per station (6 per interchange): a station now takes any number of lines in all. A line that would be one too many one way is routed out another way where it can be; where it can't, the edit is refused with a red preview and a message. Games saved with more keep them. |
| 79 | 2026-12-16 | Feature | City editors: admins add players to an editor list by username, on a new City editors tab of the Admin screen, and can remove them. Signed in, editors and admins get a City editor button at the bottom of the main menu, which opens their list of cities, each with a preview. |
| 80 | 2026-12-16 | Feature | The city editor: a full-screen editor in three steps (Water, Stations, Details), with undo and redo, zooming and panning by mouse, keys or touch, a sheet listing every control (the ? button), and a layout for phones and tablets. |
| 81 | 2026-12-16 | Feature | City editor, Water: paint water or land (for islands) with a brush, draw a river along a smooth curve, or fill an area corner by corner, at a width set by a slider. Starting maps: a river, two rivers, an estuary, a coast, a bay, lakes, or the water of any of the eight cities. |
| 82 | 2026-12-16 | Feature | City editor, Stations: weeks 1 to 20, one at a time. Week 1 has the stations there from the start and those arriving during it; every later week, the stations that arrive during it, spread evenly over the week in the order placed. Nine shapes; click a station to change its shape or week, or move it earlier or later; drag it to move it. Each week sets the two upgrades offered when it ends (or copy a city's list). A box shows what players see by the end of the week, and stations are kept inside the play area, out of the water and apart (at most 12 new a week, 90 in all). |
| 83 | 2026-12-16 | Feature | City editor, Details: name, where it is, the line on its menu card, bridges or tunnels, starting lines, trains and crossings, how fast riders come, train speed, line colours, and a suggested unlock (always open, or a score in one of the eight cities), with a checklist of what still needs doing. |
| 84 | 2026-12-16 | Feature | City editor, Save, Try it, Submit and Withdraw: a city saves to the editor's account to carry on another time (up to 50 each), and unsaved changes are also kept on the device; Try it plays the city as drawn; Submit checks it and sends it to the admins, after which it is read-only until withdrawn or sent back. Editors can copy and delete their cities. |
| 85 | 2026-12-16 | Feature | Admin, Cities tab: cities waiting for review, published cities and editors' cities in progress, each with a preview. Admins test-play a city, look through all its steps and weeks read-only, publish it with an unlock score (the editor's suggestion to start with), send it back with a note the editor sees, unpublish it, reorder published cities, or delete one. |
| 86 | 2026-12-16 | Feature | Published cities appear in the main menu for everyone after the eight cities, with their author and unlock rule, their own leaderboard and saved games; the city is complete after its last planned station. They are kept in the browser so they show at once on the next visit. The Coming soon tile gives way to them. |
| 87 | 2026-12-16 | Feature | Test games, from the city editor or the Admin screen, don't save, set bests, post scores or unlock cities, and end with a button back to the editor or the Admin screen. |
| 88 | 2026-12-16 | Fix | City names, places and card lines are escaped wherever the menu, pause and results cards show them, so a name can't break the page. |
| 89 | 2026-12-16 | Feature | A new city in the city editor opens with a choice of starting maps, each shown as a small preview: no water, a river, two rivers meeting, an estuary, a coastline, a bay, lakes and islands, or the water of any of the eight cities. |
| 90 | 2026-12-16 | Feature | In the city editor's Stations step, a week that offers a new line says so when players who took every line before it already have 7, and which upgrade the game offers in its place. |
| 91 | 2026-12-16 | Fix | In the city editor, a two-finger pinch that starts on an empty spot in the Stations step no longer leaves a station waiting to be added by the next tap. |
| 92 | 2026-12-16 | Fix | A saved game of a published city whose water, stations, upgrades or starting setup have changed since is no longer offered to resume on the changed map. Renaming the city or changing its unlock keeps the saved game. |
| 93 | 2026-12-16 | Feature | `EDITOR_CITIES` in `game.js` chooses where published cities sit in the menu: `'mixed'` right after the eight cities (the default), or `'section'` under a heading of their own, "Made by players". |
| 94 | 2026-12-16 | Fix | The city editor explains how to change a published city (an admin sends it back to its editor), and a save that is refused says to check you're signed in and still an editor. |
| 95 | 2026-12-16 | Feature | The city editor's suggested unlock shows the eight cities' own unlock scores for comparison (Seattle's and Sydney's), taken from the game's unlock table. |
| 96 | 2026-12-16 | Fix | Admin pages read an editor's suggested unlock only through the city editor's checks (on the city's card, in the Look through note and in the Publish form), so a city's stored data can't put HTML or script into an admin's page. |
| 97 | 2026-12-16 | Fix | A saved game of a published city that its editor has changed since is refused on every way of loading it, including Load on the "Saved in another tab" card, not only on the main menu. |
| 98 | 2026-12-16 | Fix | The copy of published cities kept in the browser is skipped when it would be very large, and is the first thing dropped when storage is full, so games keep saving. |
| 99 | 2026-12-16 | Fix | Bests on cities from the city editor upload one at a time, so a city unpublished since can't stop other bests (on the eight cities, say) from reaching the leaderboards. |
| 100 | 2026-12-16 | Fix | The database's check against made-up scores allows three times as many riders on cities from the city editor, which can start with more trains and have up to 90 stations, so real scores there aren't turned away. |
| 101 | 2026-12-16 | Fix | A city that is unpublished or sent back gives up its place in the menu order and goes last when published again, so two published cities never share a place. |
| 102 | 2026-12-16 | Feature | Editors and admins find the city editor as a City editor card after the cities in the main menu, in place of a button fixed at the bottom of the screen. |
| 103 | 2026-12-16 | Feature | Published cities from the city editor sit under a heading of their own, "Made by players", after the eight cities in the main menu. |
| 104 | 2026-12-16 | Feature | The city editor's Water step can show a reference image to paint the water over, with opacity, size, move, show and remove. It is kept on the device only, never saved with the city or uploaded. |
| 105 | 2026-12-16 | Feature | The city editor play-tests a city with the tuning bot (12 seeded games in a hidden copy of the game that keeps nothing) and shows a difficulty score from 1 to 10 in a Difficulty tab next to the checks, with the nearest of the eight cities and how many test games were still going each week. |
| 106 | 2026-12-16 | Feature | The checks warn when a city looks very hard, or when a week loses many test games, and say why where they can. Admins see each city's saved score on its card, and Details play-tests it again when they look through it. |
| 107 | 2026-12-16 | Fix | `tools/difficulty.js` works again: its bot still asked the game whether a line could cross the water in the way it did before the line rewrite. |
| 108 | 2026-12-18 | Feature | The site opens on a welcome screen, signed in or not: an animated logo of lines and trains saying Welcome to Underline, a Start the tutorial button and a quieter Skip to the main menu. Escape skips it, and it is left out on the way back from signing in. |
| 109 | 2026-12-18 | Feature | Four welcome animations of growing complexity, picked with `WELCOME_LOGO` in `game.js` or `?logo=` in the address: the logo's line drawing itself with a train (mark), a line under the name with stops and a train (underline), three lines sweeping in side by side under the name (bundle), and a whole network growing round the name over a river and a bay (city, the default). Reduced motion shows the finished picture. |
| 110 | 2026-12-18 | Feature | Settings can turn the welcome screen off, and has a Play the tutorial button. The controls in Settings are folded away. |
| 111 | 2026-12-18 | Feature | A tutorial: 13 short steps on a small made-up city with a river, each showing its move on the map with an animated hand and going on once it is made (or skipped): stations and riders, drawing, trains, extending, adding a stop between two, a second line, tunnels, pause and speed, overcrowding and a spare train, the weekly upgrade and placing it, a few more moves, then into London or the saved game. Nothing in it is saved, ranked, unlocked or counted in the lifetime stats, and no station can overflow. |
| 112 | 2026-12-18 | Feature | The tutorial can be played again any time: from the welcome screen, a Tutorial button next to Settings at the top of the main menu, and Settings. Its pause menu restarts or exits it. |
| 113 | 2026-12-18 | Feature | Fewer hints, now that the tutorial teaches the game: the pause card is just its buttons (no score line or controls list), the weekly card drops the upgrade descriptions, the results card drops the paragraph under its buttons, the menu drops its tagline and the line under Made by players, and the game no longer shows "Drag from one station to another" at the start. The in-game messages (no lines, crossings or room left, and the rest) stay. |
| 114 | 2026-12-18 | Fix | A test game from the city editor no longer stops to ask which saved game to keep when another tab saves: it never saves, so there is nothing to choose between. |
| 115 | 2026-12-18 | Fix | Line ends (the Ts) sit on the middle of their stations where a link runs dead straight between two stations a little off a straight run. The link's small offset, meant to hide under the stations, was carrying the Ts with it, so they stood a few pixels to one side. |
| 116 | 2026-12-18 | Feature | A signed-in player who has played a level before (a best or a saved game in this browser, a minute or more of play here, or a score on the account's leaderboards) gets a single Continue on the welcome screen instead of Start the tutorial and Skip. It shows straight away when the browser has a sign-in stored, and the screen's words don't move when it changes. |
| 117 | 2026-12-18 | Feature | The pause menu has a Leaderboard button (online, not in the tutorial or a test game) that opens the city's board over the paused game and closes back to the pause menu. The pause card widens to keep its four buttons on one row. |
| 118 | 2026-12-18 | Fix | The Continue screen (signed in, played before) no longer shows the line saying the welcome screen can be turned off in Settings. It still shows on the tutorial screen for players who have finished the tutorial. |
| 119 | 2026-12-18 | Feature | Three new welcome animations on Seattle's real water, between `bundle` and `city`. `sea1`: the bundle's three lines come in off Magnolia, bridge the corner of Elliott Bay into the lanes under the name, then cross Lake Washington and split for Bellevue, the east and Mercer Island. `sea2` adds a line from West Seattle over the Duwamish and onto I-90 beside the Mercer Island line. `sea3` adds lines from Ballard and over the 520 bridge, drawn one after another like `city`. Dotted stretches are bridges, stops land only on dry ground, and a line is left out where the screen has no room for it. Try them with `?logo=sea1`, `sea2` or `sea3`; `city` stays the default. |
| 120 | 2026-12-18 | Feature | The weekly upgrade card shows a line under Carriage ("Six more seats on any train.") and Interchange ("Holds 18 riders, who board and change lines faster.") again. New line and the crossings stay as just their names. |
| 121 | 2026-12-18 | Feature | Four more Seattle welcome animations, `sea4` to `sea7`: Seattle City with an I-5 line and an I-90 line, and without the line that crossed Lake Washington to Mercer Island. I-5 can't run straight down through the name, which spans the city from the bay to the lake, so it rides the bundle under the name through downtown and drops south at Beacon Hill, beside the buttons. `sea4` brings it from the University District over the Ship Canal Bridge and round the top of Lake Union, `sea5` from Fremont down the west side of Lake Union, and `sea6` from Ballard down the trunk's outer lane. `sea7` is `sea4` with the Ballard line kept. I-90 runs from West Seattle over the Duwamish, meets I-5 at Mount Baker and crosses to Mercer Island; 520 runs along the top. On a phone, where the button fills the width, I-5 ends downtown. |
| 122 | 2026-12-18 | Feature | The welcome screen is now `sea4`, Seattle City with the I-5 hook (I-5 from the University District over the Ship Canal Bridge and round the top of Lake Union), in place of `city`. The others stay one `?logo=` away. |
| 123 | 2026-12-18 | Feature | The Seattle city welcome animations (`sea4` to `sea7`) take their time: the trunk's two lines come in at the old speed, then each line after them takes half as long again as the one before and starts as the last slows to a stop, so the whole network is drawn about 20 seconds in (I-5 by 6 s, I-90 by 12 s, 520 at 20 s). No line takes over 9 seconds, so on a phone held sideways, with room for only I-5 after the trunk, it is done in about 11. |
