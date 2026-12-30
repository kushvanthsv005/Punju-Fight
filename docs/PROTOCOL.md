# Network contract

HTTP uses relative /api URLs. WebSockets can use the same origin or a dedicated backend, as described below. Vite proxies the two server paths during development. FastAPI exposes the HTTP schema at `/docs`. Send JSON with `Content-Type: application/json` and `X-Game: punju` on POST. Include the session cookie. There is no API to set prices, balances, health, winners or payouts.

| Method and route | Request body | Successful response |
| --- | --- | --- |
| POST /api/register | `{"name":"player_one","password":"your private password"}` | Profile plus a new HttpOnly cookie. Username is case-insensitive. |
| POST /api/login | Same fields | Profile and a new session. No reward. |
| POST /api/logout | `{}` | Session revoked, cookie cleared |
| GET /api/me | — | Name, owned IDs, loadout, balance, W/L/D, rank, daily status, last 50 wallet entries, last 30 online matches and current room code if playing |
| GET /api/leaders | — | Up to 50 public names, ranks and W/L/D ordered by wins, then fewer losses |
| POST /api/buy | `{"item":"r0"}` | Updated profile. Repeats return existing ownership. |
| POST /api/equip | `{"item":"r0"}` | Updated profile. Select a bird, or toggle one owned cosmetic by slot. |
| POST /api/daily | `{}` | `{amount, profile}` for the next eligible reward. Duplicate claims return 409 |
| POST /api/ws-ticket | `{"code":"ABCD2345"}` | `{ticket}` for an authenticated member with the correct origin |
| POST /api/rooms | `{}` | Private eight-character code |
| POST /api/join | `{"code":"ABCD2345"}` | Code on admission or existing membership |

Unauthorized requests return 401. Disallowed origins return 403. Invalid state and economy operations return 409. Fields are validated before processing, with 422 for invalid input. HTTP throttles return 429. The shared item and move tables live in `frontend/src/catalog.json` and `frontend/src/signatures.json`. Both programs read them. Rebuild and restart both together after catalog changes.

## Private socket

Connect to `/ws/{code}` over ws for local HTTP or wss for HTTPS. The server checks Origin, session and membership before accepting. One live socket controls each seat. A new connection replaces its old socket. Only the room's two members can see its snapshots. Room codes are bearer invitations before the second seat is filled. Send the code privately. The connection URL can appear in server or proxy logs, so disable or redact access logs on this path.

For split hosting, POST through the same-origin API rewrite for a ticket, then open the socket with subprotocols `["punju", "pf." + ticket]`. The server selects `punju`. The proof expires after 20 seconds, binds to one origin, room and existing session, and is consumed at handshake. Reconnects obtain a fresh ticket. Keep subprotocol headers out of logs. A first-party connection may use the existing HttpOnly cookie directly. Session revocation is rechecked during play. The deployment needs a single server process because rooms and outstanding tickets live in memory.

Incoming `state` objects carry round `id`, proposal `version`, `arena` (0–7), guest acceptance `accepted`, `state`, `code`, `stake`, `pause` in remaining grace seconds, `frames`, ordered `people`, `f` for the matching fighters, and `result` or null. Each person carries public name, kit, available coin balance, badge, loaded, readiness, individual offer, online status, rematch vote and measured round-trip milliseconds. Each fighter carries x/z, hp, sp, action name in move, age, damage, hits, blocks, flash and ten cooldown counters in ticks. Snapshot match IDs are unique even on a rematch. Use the **latest** ID and proposal version for the following messages.

| Client event | Additional fields and semantics |
| --- | --- |
| arena | id, version, value 0–7. Host only. −1 draws a server-selected arena. Clears both loads, readiness and acceptance |
| loaded | id, version, value equal to the current arena after loading. A late ack from an old revision is ignored |
| accept | id, version, value equal to the proposed arena. Only the guest can accept after loading |
| stake | id, version, value in whole coins from 0 through the available balance, capped at 2,147,483,647. Clears both ready flags |
| ready | id, version, boolean value. Both connected players must have loaded the accepted arena and agree to the same amount. |
| input | id, seq, x, z, buttons, optional mode. Increasing seq per socket. Finite axes between −1 and +1. |
| leave | id. Cancels before play or forfeits an active round. |
| rematch | id. Both connected players must opt in. Starts a new proposal at zero. |
| pong | nonce copied from the server's ping. No round ID required. |

Example input frame

```json
{"type":"input","id":"the-current-round-id","seq":42,"x":1,"z":0,"buttons":64,"mode":2}
```

The example asks for Shield Boost. The server validates the match, controlling connection, integer sequence, axes and inputs. Only integers 0 through 2047 are accepted for `buttons`. Combine flags with bitwise OR. The optional integer `mode` is 0 Speed, 1 Power, 2 Shield or 3 Stamina. Omitting it selects Speed. Only an accepted boost samples the selection. No mode field can change an active buff.

| Bit | Button | cd index | Initial cooldown in ticks |
| ---: | --- | ---: | ---: |
| 1 | Attack | 0 | 19 |
| 2 | Jump | 1 | 30 |
| 4 | Dodge | 2 | 32 |
| 8 | Special | 3 | From signatures.json |
| 16 | Block | 4 | 0, held |
| 32 | Combo | 5 | 81 |
| 64 | Boost | 6 | 300 |
| 128 | Ultimate | 7 | 360 |
| 256 | Left Leg Attack | 8 | 42 |
| 512 | Right Leg Attack | 9 | 51 |
| 1024 | Jump Attack | 0 and 1 | 19 and 30, jointly required |

For simultaneous requests the first valid choice wins in order of Dodge, Ultimate, Boost, Jump, Special, Combo, Left Leg, Right Leg, Attack, Block. Attack may combine with Jump during takeoff. An active action must finish first. A held input retries on subsequent ticks. Repeated input cannot bypass stamina, power, recovery, range, dodge windows or cooldown checks.

### Fighter snapshots

| Fields | Interpretation |
| --- | --- |
| bird, move, age, air | Roster ID, current animation, elapsed ticks and whether an aerial attack is armed |
| x, z, dx, dz, knock, recoil, flash | World position, dodge vector, remaining push, reaction ticks and hit flash ticks |
| hp, sp, meter, cd | Health, stamina, 0–100 charge and the ten remaining cooldowns |
| boost, buff, ward | Active boost name or empty string, boost ticks left, Divine Shield ticks left |
| chain, window, best | Streak, ticks until expiry, highest streak this round |
| damage, hits, blocks | Cumulative match statistics, also stored with best at settlement |
| serial, events | Last event number and up to seven recent event objects per fighter |
| slow | Remaining shared impact sequence steps |

Each event has a per-fighter increasing `id`, `kind`, numeric `value` (damage or zero) and `life` (up to 18 ticks). Starts use the lowercase move names. Additional signals include `air`, `land`, `clash`, `miss`, `guard`, `blocked`, `impact`, `strike`, `aerial`, `leftHit`, `rightHit`, `first`, `second`, `third`, `signature` and `finish`. Deduplicate by round, seat and event ID. A delayed client can drop a cosmetic event. The latest fighter state always includes the current move and timers.

On an unblocked ultimate the server schedules a common 12-step slowdown. It holds both fighters, cooldowns and round time at remaining steps 12, 11, 9, 8, 6 and 4. Buffered presses survive those holds. Repeated frame numbers with decreasing `slow` are expected. A terminal result settles immediately and ends the simulation. Camera shake, screen flashes, sound and confetti run locally and never change attack resolution.

### Transport

The client buffers short taps and transmits held inputs at 25 Hz. The simulation steps at 30 Hz. Stale controls clear after 330 ms. Newest snapshots replace old frames when a connection stalls. The renderer interpolates towards received positions. The server reports rule faults with an error event and a detail string. It closes over-budget connections. Size limits are 512 text characters at the application and 2048 bytes with the provided server command. Limits include 70 packets per second per seat account, 15 joins per minute per account and 24 authentication attempts per minute per source IP. They are process-local.

## Lifecycle and recovery

1. Waiting starts when the owner creates the room. Joining fills the second seat and enters ready. Loadout changes, stakes and connection changes clear approvals. Waiting and ready expire after ten minutes total.
2. Both confirmations trigger one database transaction that creates a locked match and posts a debit for each account. Insufficient funds roll back both debits. Countdown runs from frame −150 to 0, including two seconds of introductions.
3. Active covers up to 1,800 ticks. Only server movement, stamina, windups, collisions, blocks and hits decide the outcome. A timer tie is a draw. No input event can name a victim, damage value or winner.
4. Link loss pauses simulation. The client retries the same socket, and refreshing the page recovers live room membership through /api/me. The heartbeat marks an unresponsive connection missing after eight seconds. A lone missing player forfeits after 25 additional seconds of active-round disconnection. Two missing players, pre-play expiry, invalidation and process restart void a locked match. The server refunds each stake on a void or draw.
5. Completed results carry a zero-based winner index or null and a reason. The payout credits twice the stake to the winner. Net change is plus or minus one stake. Voids are cancelled and do not affect rank. Completed and cancelled room objects expire after three minutes. Settled history stays in the database.
6. Session tokens use HS256, a 24-hour expiry, a database session ID and HttpOnly SameSite Strict cookies. Passwords use Argon2id. Run one authoritative process per database. Starting a second process against the same database would interpret the first process's unfinished matches as interrupted.

## Storage

Migration 002 adds the arena to each round. IDs in order from 0 through 7 are Godavari Village, Konaseema, Royal Palace, Desert Arena, Forest Arena, Rainy Arena, Night Festival and Mountain Arena. Old matches default to Godavari. The new `daily_claims` table is append-only in gameplay. Calendar dates use Asia/Kolkata on the server. The (uid, local_date) primary key limits the account to one claim per day. A row lock serializes the claim number and a unique (uid, claim_no) guards cycle progress. The insertion, `daily:YYYY-MM-DD` ledger entry and wallet credit commit together. Claim number 7 permanently grants a cosmetic crown. The profile exposes day 1–7, available, badge, claimed count, calendar date, serverTime and reset (Unix seconds). Missing a day leaves the count unchanged.

The numbered SQL migrations define users, catalog, ownership, matches, sessions and ledger. Startup applies unseen files once and upserts the catalog. A unique ownership pair protects each purchase. Each ledger posting includes the affected account and a unique event key for welcome, purchase, match lock or settlement. The database rejects negative balances. SQLite reserves the write transaction with BEGIN IMMEDIATE. PostgreSQL locks rows and orders account updates consistently. A settlement locks the match and only transitions it from locked once. Earnings and counters commit together. Back up the database before future migrations.

Security design references include [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [OWASP WebSocket security](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).
