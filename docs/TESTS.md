# Validation report

A production frontend build passed TypeScript checks and Vite bundling. The single JavaScript bundle triggers a size advisory at roughly 1 MB before compression. All assets are supplied locally. The test environment used Python 3.12, Node 24 and headless Chromium with software WebGL.

## Browser checks

Two separate Chromium contexts with independent session cookies connected to one local FastAPI and SQLite instance. The browser test used the normal account forms, shop buttons, invitation code, stake proposals, ready confirmations and keyboard controls. Neither player submitted a result. The two clients used directional input. The first activated Combo, Special and Attack against a controlled rival. The check compared server fighter snapshots for both clients, verified the eleven desktop controls did not overlap at 960 × 620, and checked Victory, Defeat, settlement and history. The scene showed the winner pose, confetti and the defeated character yielding.

| Wallet step | First player | Second player |
| --- | ---: | ---: |
| Registration | 100,000 | 100,000 |
| Dega or Erra Dega plus Sun Fang | 92,500 | 85,000 |
| Stake per player | 10,000 | 10,000 |
| Net result | +10,000 | −10,000 |
| Verified final balance | 102,500 | 75,000 |

The combined balance after purchases was 177,500 both before and after settlement. The test asserts both ending balances and both profile records. The test uses a controlled opponent to give a reproducible result. It does not measure competitive balance.

The interactive clients agreed on Royal Palace. The split-host test used localhost:5173 as the frontend, proxied /api over HTTP and opened sockets on 127.0.0.1:8000 with one-use tickets. Both clients saw Night Festival for a free rematch. The online browser checks use disposable credentials. The initial /api/me request returned 401 until signup as expected.

In a separate pair of Chromium contexts, the server rejected a 95,001 offer against a 95,000 balance, reserved 12,345 each and paused the clock when one player disconnected in Konaseema. After a new ticket and reconnection the players reached a full 60-second draw. Both wallets returned to 95,000. A 10,000 rematch in Night Festival ended by forfeit. The test sent two leave requests and verified one settlement and final balances of 105,000 and 85,000.

The rendered mobile client claimed Day 1, reopened the dashboard and checked the new balance. It used emulated touch input against an authenticated sparring partner. The partner's browser observed movement, block, dodge, jump, a guarded basic strike, boost, both independent leg hits, jump attack, the combo finisher, signature and ultimate. A separate offline test verified an unavailable ultimate, boost type selector, persisted remapping and accessibility settings.

In two authenticated Chromium sessions for the same account, simultaneous claim requests yielded one success and one rejection on every eligible date. The test advanced a temporary server clock, skipped three calendar days and checked Day 7 at 380,000 including signup. On the next date the crown persisted and Day 1 brought the balance to 390,000. The test has no route to change time on the game server.

In 240 seeded practice rounds the Easy, Medium and Hard opponents each used the basic strike, left and right attacks, jump attack, block, dodge, combo, signature, boost and ultimate. Every round stayed inside the arena and completed without network calls or stakes.

The standalone HTML passed with Chromium networking disabled. Emulated touch viewports were 390 × 844 and 844 × 390. The test chose another rooster, switched to Hard, changed graphics quality, switched Telugu on and off, selected Forest Arena, started the round, found the joystick and tapped Attack, verified the cooldown and checked the return to practice. This is browser emulation. Physical Android devices were not tested.

## Automated backend checks

All 49 tests passed on each of temporary SQLite and PostgreSQL 16.2 databases. There were two dependency warnings concerning pytest and FastAPI's HTTP test client. See `backend/tests/test_game.py`, `backend/tests/test_abilities.py` and `backend/tests/test_festival.py` for executable assertions.

- Signup, login, session revocation, duplicate names and ownership checks
- Simultaneous requests for one item, overspending rollback
- Full room, single active membership and simultaneous settlement requests
- Atomic failed lock, startup recovery and repeated restart
- Cancellation, timer draw, refunds, rematch and expired match IDs
- Disconnect pause, single timeout and double disconnect
- Malformed input, forged results, old sequences and end by yield
- Blocking, jumping, dodging and attack cooldowns
- WebSocket synchronization, unauthorized access, origin validation and rejoin
- Mismatched stakes, withdrawal of consent and stale ready messages
- Catalog counts, distinct shapes, stat budgets, equipping and removing gear

- Seven sequential rewards, midnight boundary, missed days, cycle restart, badge, 16 concurrent requests for a single daily credit, second login, cross-origin denial and persistence
- The 110,000 / 90,000 payout example, custom amount bounds, arena consent, late load acknowledgements, one-use ticket, mirrored attack costs, cooldown and counters
- All 20 signatures, including their stamina threshold, startup, expiry, attempted reuse, guard and jump counter
- Combo timing, streak timeout, missed actions and interruptions
- All four boosts, costs, expiration, reuse and stat effects
- Divine Shield, aerial attack and clash, shared ultimate timing and wall collision

An upgrade check created a disposable user in the earlier release, bought and equipped a rooster and accessory, then started the new release against the same SQLite file. The existing cookie, login, purchases and 92,500 coins remained valid. After claiming Day 1 the next process read 102,500, one welcome entry and one daily entry.

## Reproducing the extra combat checks

Complete the README test setup and run `npm ci` in frontend. Use the project root for the following commands. Use a fresh local game server for each multiplayer script to avoid combining rate limits or saved matches. Keep access logs disabled. Each online test uses disposable accounts.

| Command | What it verifies |
| --- | --- |
| `python docs/reward_sessions.py` | Starts a temporary server on loopback for competing claims from two browser contexts across eight claim dates |
| `python docs/practice_check.py` | Exercises 80 local rounds on each difficulty, rotating across all eight arenas |
| `python docs/check_parity.py` | Runs 330 input ticks per bird, 6,600 total, in Python and in the compiled offline TypeScript engine. Compares numeric state, hits, commands, cooldowns and event streams, ignoring the server-only max metadata field |
| `python docs/browser_flow.py` | Exercises the interactive two-account journey with keyboard controls and a virtual stake |
| `python docs/roster_sessions.py` | Uses two authenticated Chromium contexts with normal API and WebSocket clients. Buys and equips all birds across ten free-play pairings, then checks aerial combat, block and dodge in an extra round. Compares fighter data at shared simulation ticks, cooldowns, meter use, boost types and ultimate timing |
| `python docs/render_checks.py` | With Vite on 127.0.0.1 port 5173, opens two render fixtures, Low and High. Checks for browser and WebGL errors during 20 special poses, combo, boost, ultimate and each leg strike. Set CAPTURE to save stills |
| `python docs/upgrade_check.py PATH_TO_OLD_GAME` | Runs old and new local code against a temporary database. Use a trusted copy of the earlier release |
| `python docs/festival_sessions.py` | Ticketed socket recovery, full timed draw, two arenas, custom stakes, refund and repeated forfeit |
| `python docs/touch_round.py` | Day 1 claim, mobile game controls against a second connected browser, free match and victory |
| `python docs/settings_check.py` | Offline key remap, contrast, reduced motion and flashes, unavailable actions and boost selector |
| `python docs/mobile_flow.py` | Opens the standalone file with networking disabled, exercises touch and both orientations |

The roster script validates network events separately from the interactive path. It sends inputs via the browser socket and does not synthesize a winner. Two nearly simultaneous ultimates may trade or one may end play during the other’s windup. The check requires a confirmed ultimate hit and accepts an interrupted ultimate only if the recipient actually reached zero HP before tick 15. Fights still running after the assertions end by an explicit leave. The rendering fixture uses fixed poses and contains no gameplay or wallet endpoint. It is excluded from the production build.

No public hosting, physical multi-device network, Docker runtime, native Windows execution, independent security audit or real-world latency/load test was part of this run. Compose was syntax-checked. Browser checks used the Low graphics option in combat. Functional results are not a frame-rate guarantee.
