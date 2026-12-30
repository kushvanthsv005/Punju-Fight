# PUNJU FIGHT · పుంజు ఫైట్ · Festival update

A two-player Sankranti arcade game for the browser. The accounts, store, private rooms and online game require the included server. The offline edition is a complete unranked practice game against the computer.

Every character, clash and accessory is fictional. Coins stay inside the database. No payments, monetary value, withdrawals, transfers between wallets or real animal footage.

## Upgrading an existing game

Let active rounds finish, stop the server and back up your database and .env before replacing files. Extract this release into a separate folder. For SQLite, copy the stopped game's .env and punju.db into the new PunjuFight directory. If DATABASE_URL uses another path, keep it pointing to the existing database. For PostgreSQL keep the same connection settings. For Compose use the existing project name and volume. Start one server, and have both players close old tabs and reload the updated client. Log in with the existing accounts.

[Windows upgrade, Git commands and Vercel / EthioDeploy setup](docs/UPGRADE.md)

Install the updated requirements. The only new Python runtime package is tzdata for Asia/Kolkata on Windows. There are no new npm packages. Startup runs the additive 002_festival migration once. It adds a daily claim log, the match arena ID and a ledger index. Active effects live in the round. The account, wallet, ownership and match tables stay in place. Cosmetic gear gives no stat bonuses. The standalone HTML can be replaced directly. It never changes online profiles.

## Festival features

**Daily rewards** opens from Home. Claim once per calendar day, resetting at midnight in Asia/Kolkata. The next unopened gift waits if you miss a day. The schedule is 10,000, 20,000, 30,000, 40,000, 50,000, 60,000 and 70,000 virtual coins. The seventh claim also unlocks the permanent Festival Crown on the profile and in private rooms. The next eligible date starts a new cycle. The seven claims together add 280,000 coins. The server records each wallet credit once. Profile shows the most recent 50 ledger entries and 30 matches.

**Arenas** use one circular playable area with radius 5. Only the scenery, weather, lights and sound change. Each client generates the visible scenery on demand. The current choice stays loaded while you inspect the other cards.

| ID | Venue | Landmarks |
| --- | --- | --- |
| 0 | Godavari Village | Harvest fields, bamboo rail, kites and warm daylight |
| 1 | Konaseema | Coconut trees, boats, houses and riverbanks |
| 2 | Royal Palace | Arches, gold trim and a stone court |
| 3 | Desert Arena | Dunes, sandstone formations and drifting sand |
| 4 | Forest Arena | Waterfall, layered trees and mist |
| 5 | Rainy Arena | Storm clouds, moving rain and wet ground |
| 6 | Night Festival | Lanterns and distant fireworks |
| 7 | Mountain Arena | High platform, layered peaks and drifting clouds |

**Private match rewards** use the confirmed stake from each account. If both start at 100,000 and reserve 10,000 each, the winner receives the 20,000 pool and finishes with 110,000. The other account finishes with 90,000. The winner's displayed net gain is 10,000. The server stores the stake, result, stats and arena using a unique round ID. A rematch starts at Free and asks for fresh arena approval.

## Play immediately

To try the game without installing anything, open **frontend/Punju-Fight-Solo.html** in a recent WebGL 2 browser such as Chrome or Edge. On a phone, download the HTML and open it in a browser that permits local scripts. Choose one of 20 birds with the arrows, set Easy, Medium or Hard, open Arena selection to pick a venue, and start practice. Switch between English and Telugu in the header. Use the controls below the character to change graphics, toggle the joystick or expand the effects and key settings. Some mail and file preview apps block scripts. Open the actual file in your browser.

### Windows 11 with SQLite

1. Extract the whole ZIP. Install 64-bit Python 3.12 with the launcher or Add to PATH enabled.
2. Double-click **Play-Windows.cmd**. It creates a virtual environment, creates a private .env if missing, installs Python dependencies once and starts the server. The first install needs internet. The compiled frontend is included, so Node is optional for play.
3. Open [the local game](http://127.0.0.1:8000) in a WebGL 2 browser. Leave the terminal open. Stop with Ctrl+C.
4. Register a username with 3–18 English letters, digits or underscores, and a password of 8–128 characters. Names display in lowercase. The server grants 100,000 coins once to the new account.
5. Buy a rooster in Shop, then press Select. Buy accessories in Gear and press Equip. Inventory shows all purchases. Tap or drag across the model to turn it. You can select another owned rooster or change equipment before readying up.

For a manual start, run these commands in PowerShell in the extracted folder. No PowerShell activation script is required.

```powershell
py -3.12 -m venv .pf-venv
.\.pf-venv\Scripts\python.exe -m pip install -r requirements.txt
.\.pf-venv\Scripts\python.exe configure.py
.\.pf-venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1 --ws-max-size 2048 --no-access-log
```

On Linux or macOS use `python3 -m venv .pf-venv`, then substitute `.pf-venv/bin/python` for the Windows executable. Starting the server applies SQL migrations, seeds 29 shop items and refunds any unfinished locks left by a previous server process. Preserve `punju.db` and `.env` for return visits. The signup credit is per account, not per person.

### Two friends on the same private Wi-Fi

Run only one server. Stop the default localhost launcher and run the following on the host PC.

```powershell
ipconfig
.\.pf-venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --workers 1 --ws-max-size 2048 --no-access-log
```

Use the host's Wi-Fi IPv4 address on both devices. For example, if it is 192.168.1.25, open http://192.168.1.25:8000 on each. If Windows asks, allow the app only on your trusted private network. Use throwaway passwords for plain HTTP testing. Use HTTPS/WSS on shared or public networks. Two tabs in the same browser usually share a login. For one-computer tests, use two browser profiles or one normal and one private window.

1. Each player registers or logs in and selects their own purchased rooster.
2. One opens Online and chooses Create room. Send the eight-character code privately. The friend enters it and taps Join. On HTTP devices with clipboard restrictions, select the code manually.
3. Check both names, birds, cosmetics, coins and latency. The host opens Arena selection and proposes a location or picks Random. The guest can preview it in 3D, then selects Accept arena. Both clients must load that venue. Pick Free or matching whole-coin offers, using a preset or entering a custom amount and pressing Set. Changes to offers, loadouts or connections clear confirmations.
4. Press Confirm & ready on each device. Only then does the server lock coins and start the five-second introduction. A two-second face-off leads into 3, 2, 1.
5. Play the round. A disconnect freezes the simulation while the player reconnects. Refresh the game using the same session to resume. Single-player absence after the 25-second grace period during play is a loss. Both missing, countdown cancellation and interrupted matches refund the stake. Leaving an active round forfeits it.
6. A win returns both stakes to the winner. The result panel shows **net** changes. A draw returns each player's stake. Rematch needs both votes and resets stakes to Free. Match history is under Profile. Ranks sort by online wins, breaking ties by fewer losses.

### Controls and rules

Both fighters auto-face each other. The cyan ring marks your bird and the red ring marks the opponent. The upper meter is remaining health. Gold is stamina (SP). The purple bar shows power, which turns gold at 100%. Numbers on actions count down until the action is available.

| Input | Action | Effect |
| --- | --- | --- |
| WASD or arrows | Move | Move across the arena, using horizontal and depth axes |
| J | Attack | Costs 12 stamina. Strike within 2.55 units after a short windup |
| Space | Jump | Costs 12. Avoid contact in midair |
| K | Dodge | Costs 19. Move in the pressed direction or retreat if standing still |
| I | Block | Hold to absorb about 80% of incoming damage. Drains stamina |
| L | Special | Trigger your character’s signature. The shop and practice picker show cost and cooldown |
| F | Left Leg Attack | Fast leap, 18 stamina, 1.4 second cooldown |
| G | Right Leg Attack | Mirrored heavy leap, 22 stamina, 1.7 second cooldown |
| H | Jump Attack | Dedicated aerial command. Requires 24 stamina and both basic and jump cooldowns clear |
| Space + J | Air attack | Press J at takeoff or within seven ticks. Costs 24 in total. Meeting another aerial strike can trigger a clash |
| U | Combo | Three separately checked strikes, 28 stamina and a 2.7 second cooldown |
| V | Boost type | Cycle Speed, Power, Shield and Stamina. On touch, tap the selector above the joystick |
| B | Boost | Spend 35% power for four seconds. All boosts share a ten-second cooldown |
| O | Ultimate | Spend 100% power for a spinning burst. Block or evade its half-second windup. Twelve-second cooldown |

**Try this in practice.** Move close and press U. All three hits together build 45% power. Use V to choose a boost and B to activate it, or keep landing hits and blocking until O lights up. Attacking from too far away uses stamina without adding power. See the [guide to signatures, timing and counters](docs/COMBAT.md).

Hold Attack for repeated strikes. Rest or move between attacks to regain stamina. Try approaching, blocking a strong strike, then countering. The first fighter to zero health yields. Otherwise higher health wins at 60 seconds. There is no graphic injury. The timer is simulation time and stops on network recovery. Practice uses a local fixed-step clock and pauses when you open its leave confirmation.

On touch devices drag the joystick and use the labeled buttons. Landscape gives a larger view of the fighters. Settings allows key rebinding to an unused letter, digit or Space, a reset, touch override, mute, volume, Low or High graphics, high contrast, reduced motion, reduced flashes and impact intensity. Help contains the tutorial. Settings are stored per browser. Low graphics reduces resolution, mesh density, trail segments and the particle count. It turns shadow maps off. Flash and motion settings change presentation only.

## Catalog and balancing

The seed file is `frontend/src/catalog.json`. Dega costs 5,000 and Hamsa costs 50,000. The 20 characters each have 300 attribute points. Energy affects stamina recovery, agility affects speed, defense reduces incoming damage, and power increases outgoing damage. All start with 100 health and stamina. Rarity and price have no direct combat effect. Three fantasy blades, three guards and three skins use separate slots and are all cosmetic. No equipment attachment instructions are needed.

The practice opponent chooses approach, recover, circle, evade, guard, burst and strike states using delayed position and action observations. Hard shortens reaction delays and makes fewer intentional errors. The same local function processes both fighters. Solo never submits an outcome, records a ranked match or changes a wallet. The local rules mirror the Python engine. Keep both implementations in sync when tuning.

## Development and PostgreSQL

Use Node 22 LTS and npm for source edits. The server needs both frontend/src/catalog.json and frontend/src/signatures.json. Keep the backend and frontend in the same project folder.

```powershell
cd frontend
npm ci
npm run build
node solo.mjs
cd ..
```

Restart the Python server after the first build if the dist folder was missing. For development, keep Python running on 8000 and start `npm run dev` inside frontend. Open http://localhost:5173. Vite proxies the API and socket. Leave PUBLIC_ORIGIN empty for local development. The production service worker caches static files for return visits on HTTPS and localhost. Close old tabs after a rebuild to let an updated worker activate. Only the standalone file is designed for a first launch entirely offline.

For Compose, use Docker Desktop with Linux containers. From the project root run

```powershell
py -3.12 configure.py
docker compose up --build
```

The game listens on port 8000. Compose starts PostgreSQL 16 with a named volume and builds the UI from source. Stop with `docker compose down`. Keep the volume and .env. Compose uses its own database, so local SQLite accounts do not appear there automatically. For an existing PostgreSQL database set DATABASE_URL in .env to a SQLAlchemy psycopg URL. The account needs schema creation privileges for startup migrations.

| Setting | Meaning |
| --- | --- |
| DATABASE_URL | Defaults to sqlite:///./punju.db. PostgreSQL accepts postgresql+psycopg://user:password@host:5432/database |
| JWT_SECRET | Long random secret for signed 24-hour sessions. A missing value creates an ephemeral signing key. Use configure.py for persistence |
| POSTGRES_PASSWORD | URL-safe Compose database password generated by configure.py |
| PUBLIC_ORIGIN | Exact browser origin with scheme and optional port, no trailing slash. Leave blank locally to match the Host header |
| SECURE_COOKIE | Set true behind HTTPS. Local HTTP uses false |
| GAME_URL, CHROMIUM, CAPTURE | Optional browser-test base origin, Chromium executable and output directory |
| VITE_WS_URL | Frontend build setting for a separate socket host. Use wss://punju-fight.ethiodeploy.app on Vercel |
| TEST_DB | Optional disposable test database only. Defaults to an isolated temporary SQLite file |

Set the public origin, enable secure cookies and terminate TLS with a WebSocket-capable reverse proxy before exposing the server remotely. Restrict direct backend access and redact room paths from logs. Do not commit .env. Do not run a second worker or a separate migration process against live rooms. The package leaves deployed services and secrets untouched.

## Test commands

Use a disposable environment. The backend tests create accounts and rounds. Never use a production database for TEST_DB.

```powershell
.\.pf-venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.pf-venv\Scripts\python.exe -m pytest -q backend/tests
.\.pf-venv\Scripts\python.exe -m playwright install chromium
.\.pf-venv\Scripts\python.exe docs/mobile_flow.py
.\.pf-venv\Scripts\python.exe docs/browser_flow.py
```

The last command needs a running local server. It opens two isolated Chromium sessions, registers users, purchases different birds and the same cosmetic, creates a room, joins it, confirms stakes, sends real keys, checks results, balances and history. Its opening unauthenticated /api/me check can log a normal 401 before signup. The mobile test opens the standalone file in offline mode and exercises emulated touch. See [test notes](docs/TESTS.md) for two-client roster coverage, the offline rules comparison and the WebGL fixture.

## Project map

| Path | Purpose |
| --- | --- |
| backend/main.py | FastAPI, HTTP validation, JWT sessions, sockets and frontend serving |
| backend/db.py and backend/migrations | Transactions, numbered schema, catalog seed and restart recovery |
| backend/rooms.py and backend/combat.py | Room lifecycle, fixed-step simulation, input checks and settlement |
| backend/tests | Auth, economy, connection, combat and lifecycle tests |
| frontend/src/main.tsx and style.css | Menus, bilingual interface, room client, profiles and settings |
| frontend/src/Fight.tsx and Scene.tsx | Keyboard and touch controls, HUD, camera, effects and results |
| frontend/src/model.ts and catalog.json | Procedural 3D assets and parameter sets |
| frontend/src/game.ts and practice.ts | Types, input buffering, sound, local clock and bot logic |
| frontend/src/signatures.json and combat.ts | Shared move parameters and offline rules |
| frontend/src/motion.ts and Effects.tsx | Pose blending, ribbons, shields, flashes, sparks and feather particles |
| frontend/src/Festival.tsx and festival.css | Arena proposal, 3D preview UI, custom stakes and daily gifts |
| frontend/src/landscape.ts and Weather.tsx | Stage generation, sky and instanced particles |
| frontend/vercel.json | Same-origin API rewrite to EthioDeploy |
| frontend/src/arena.css | Responsive controls and combat overlay |
| frontend/public and dist | Source assets and precompiled production game |
| frontend/offline.mjs and solo.mjs | Static cache worker generator and offline edition packager |
| docs | Protocol, asset references, licenses, portrait renderer and browser tests |

## Scope and limitations

This is a single-process multiplayer MVP. PostgreSQL persists accounts, inventory, match records and transactions. Live simulation state stays in memory. An interrupted server refunds locked rounds at restart instead of resuming them. Match history displays the latest 30 online records and the rankings show the top 50. Settings stay local. Training is unranked. The code includes validation, rate limits and transaction guards, with no independent security audit or load test.

The fighters use original stylized, articulated meshes and procedural motion. The Godavari village includes a painted backdrop with spectators. The distant crowd is static. The eight scenes use procedural geometry and share some materials, animations and effects. The game uses arcade hitboxes, and extreme poses or camera angles may show some visual overlap. English and Telugu cover navigation and core controls. Some technical errors, rarity names and result reasons remain in English.

[API and socket details](docs/PROTOCOL.md) · [Asset notes and regional references](docs/ASSETS.md)
