# Arcade combat guide

A round lasts 60 simulation seconds. The nearest opponent is always the target. Move with WASD, arrows or the joystick. Distances below are measured between the ground rings in a circle of radius 5. Both fighters have 100 health and 100 stamina. Stamina recovers at rest, while moving freely and while jumping. Power starts at zero every round.

## Attack timing

- **J** starts a close strike. The server checks for contact at tick 5. Hold to repeat when the 19-tick cooldown clears.
- **U** spends 28 SP on a three-hit combo. The opening lunge, wing sweep and spinning leap check range independently at ticks 5, 13 and 23. Base damage is 6, 7 and 11. Move to stay close. The opponent can block or dodge between hits. A block or 34 ticks without a clean hit ends the streak.
- **F** is the left-leg leap. It spends 18 SP and checks at tick 7, with reach 2.79, base damage 14, 18 ticks of animation and 42 ticks of cooldown.
- **G** uses the other leg. It spends 22 SP and checks at tick 10, with reach 2.91, base damage 17, 21 ticks of animation and 51 ticks of cooldown. Neither leap grants automatic evasion. Both allow block, dodge and spacing as counters. Knockback moves the opponent without locking out their controls.
- **H** sends the dedicated Jump Attack. Both attack and jump must be ready. It has the same cost and timing as the manual input below.
- **Space + J** spends 12 SP on each part. Attack during the first seven ticks of a jump or at takeoff. Two aerial attacks timed within three ticks of each other at a distance of 2.95 or less rebound with no damage. Each player gains 14 power. A single air attack can tag a jumping rival.
- **K** dodges for ten ticks, then has to finish its 32-tick cooldown. It follows the movement input or retreats. Hold **I** to reduce incoming damage by roughly 80% while stamina lasts. Guarding drains stamina and a successful block costs another 9 SP.

## Signatures

Press **L** or tap **Special**. Each bird has one signature. Windup is the delay to its single contact check at 30 ticks per second. The graphics show anticipation and follow-through. Only the listed distance at contact can score. Guard, time a dodge, jump early enough to be between jump ticks 3 and 15 at contact, or retreat out of range. A signature's spin or lift does not grant jump evasion. Damage below precedes attribute, boost and defense adjustments.

| Character | Signature | SP | Windup (ticks) | Reach | Damage | Cooldown (s) | Counter to try |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Dega | Thunder Strike | 30 | 9 | 3.15 | 21 | 5.00 | Guard when the blue forks appear |
| Erra Dega | Fire Fury | 32 | 11 | 3.05 | 23 | 5.40 | Jump as the fire rises |
| Nalla Dega | Midnight Rift | 28 | 8 | 2.95 | 20 | 4.80 | Block the fast violet slash |
| Kaki Dega | Shadow Dash | 29 | 8 | 2.65 | 19 | 5.20 | Dodge the forward rush |
| Kodi Dega | Copper Comet | 31 | 11 | 3.3 | 21 | 5.37 | Step outside the copper trail early |
| Nemali | Royal Tornado | 30 | 10 | 3.3 | 21 | 5.27 | Jump as the colored bands rise |
| Tella Nemali | Frost Halo | 27 | 9 | 3.05 | 19 | 4.67 | Guard the pale ring |
| Kodi Nemali | Harvest Spiral | 29 | 10 | 3.12 | 21 | 4.97 | Back out during the gold spiral |
| Kaki Nemali | Peacock Eclipse | 33 | 12 | 3.25 | 23 | 5.53 | Delay a dodge until the rings gather |
| Pacha Nemali | Jade Tempest | 32 | 10 | 3.22 | 22 | 5.33 | Guard the green funnel |
| Pacha Kaki | Emerald Surge | 28 | 9 | 2.65 | 18 | 4.87 | Dodge the short rush |
| Tella Kaki | Silver Echo | 27 | 8 | 3.08 | 18 | 4.60 | Raise guard as the silver waves appear |
| Kokkirayi | Cyclone Leap | 31 | 12 | 3.08 | 23 | 5.47 | Jump as the spin starts |
| Setuva | Pearl Rain | 30 | 11 | 3.45 | 20 | 5.17 | Guard its long reach |
| Hamsa | Divine Shield | 33 | 12 | 2.9 | 17 | 5.80 | Evade the pulse and wait for the ward to fade |
| Rasangi | Honey Flare | 26 | 8 | 2.9 | 19 | 4.50 | Block early and counter during recovery |
| Nalla Kakkera | Obsidian Wave | 32 | 11 | 3.38 | 22 | 5.43 | Jump as the purple pulse spreads |
| Nemali Kakkera | Prism Wheel | 31 | 10 | 3.1 | 22 | 5.23 | Dodge across the turning bands |
| Pingala | Dawn Arc | 28 | 9 | 3.22 | 19 | 4.77 | Guard the rising gold arc |
| Savala | Dusk Pulse | 30 | 9 | 3.04 | 21 | 5.03 | Evade the pink pulse |

Shadow Dash and Emerald Surge pull the fighter forward during ticks 2–6. Divine Shield adds a 40-tick ward that reduces damage by 40%. Its protection does not stack with Shield Boost. Every signature recovers for 12 ticks after the check. Its cooldown begins on activation, even on a miss.

## Boost or save

Clean hits grant 21 power, except the first two parts of a combo grant 12 each and the ultimate grants none. A successful guard earns 13 and taking an unblocked hit earns 7. The meter caps at 100. The fourth button in the top touch row is Combo. Tap the boost selector above the joystick, or press **V**, to change the selected type. This costs nothing. Only **B** or tapping Boost activates it.

| Boost | Effect for four seconds |
| --- | --- |
| Speed | 30% faster movement except fixed-speed dash and dodge |
| Power | 22% more damage before defensive modifiers |
| Shield | 40% less damage before blocking, minimum one on contact |
| Stamina | Recover an extra 19.5 SP per second, up to 100 |

All four spend 35 power and share one ten-second cooldown. Changing the selector while boosted only changes the next selection. The badge beside the signature shows remaining time. A number on a button counts down its cooldown.

**O** activates Ultimate at 100 power. The character's signature colors, movement and sound shape the burst. All 20 use the same hit window and base damage. It empties the meter, has a 12-second cooldown and checks for a 32-base-damage strike at tick 15 within 3.65 units. A clean hit briefly slows the simulation for both players together. A finishing hit settles immediately. Blocking, dodging, jumping and spacing remain valid. Waiting for a miss creates a recovery window before the next action.

## Visual settings

Low quality simplifies the feather meshes and caps each fighter’s reusable spark pool at 30 instead of 72. Reduce motion turns off camera kicks, zoom impulses, full spins, dust and confetti, and cuts effect density. Reduce flashes suppresses the edge flash and additive impact light and dims trails. Impact intensity adjusts shake, zoom and particle strength. None of these settings changes hit timing or input processing. Keyboard actions are rebindable. WASD and arrows stay reserved for movement.
