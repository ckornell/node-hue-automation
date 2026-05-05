# node-hue-automation

Bathroom Hue lights are wired to a fan switch (rental constraint), so
they lose power between uses. This service listens to the Hue Bridge's
CLIP v2 SSE event stream and, when a bathroom bulb rejoins Zigbee
after power-on, activates a Hue scene chosen by current solar phase.

## Architecture

- **Trigger:** `zigbee_connectivity` events with `status: "connected"`
  whose `id` is in the bathroom bulb set (`src/bathroom.ts`). Not
  `light` on/off events — those don't fire on power-restore because
  the bulbs were unpowered, not "off."
- **Scene selection:** `suncalc` computes today's solar boundaries
  from lat/long; the current time maps to one of 5 phases, each
  bound to a Hue scene name pre-created in the Hue app.
- **Scene activation:** `PUT /clip/v2/resource/scene/{id}` with
  `{recall:{action:"active"}}`. Scene UUIDs are discovered once via
  `npm run discover` and pasted into `src/scenes.ts`.
- **Process model:** Long-lived Node process. Eventually launchd on a
  Mac mini with `KeepAlive` + plist log paths. Today: run by hand
  via `npm run dev`.

## Solar phase → scene mapping

| Phase | Scene |
|---|---|
| `now < sunrise` or `now ≥ sunset` | Nighttime |
| `sunrise ≤ now < goldenHourEnd` | Arise |
| `goldenHourEnd ≤ now < solarNoon` | Shine |
| `solarNoon ≤ now < goldenHour` | Storybook |
| `goldenHour ≤ now < sunset` | Unwind |

Scene brightness tracks the sun's position: dim at the edges,
brightest near solar noon.

## Standing rules

- **TypeScript strict.** No `any` (use `unknown` + narrowing). Both
  `noImplicitAny` (tsconfig) and `noExplicitAny` (Biome recommended)
  are enforced.
- **Linear complexity.** No nested iteration over independent
  collections. Use `Map`/`Set` for lookups (O(1)).
- **Biome handles lint + format.** No ESLint, no Prettier. Run
  `npm run check` before committing — it lints, formats, and
  organizes imports in one pass.
- **Secrets in `.env` only**, `chmod 600`. Never log the app key or
  bridge IP at info level.
- **Bridge TLS:** currently `rejectUnauthorized: false`. TODO before
  production: pin Signify's published Hue root CA.
- **LAN-only service.** Don't expose externally. If a UI is ever
  added, put it behind Tailscale.
- **Coding Conventions are outlined in biome.json** Always follow these conventions when adding new code

## Layout

```
src/
  index.ts            SSE listener + dispatch (entry point)
  bathroom.ts         Bathroom bulb zigbee_connectivity UUIDs (Set)
  scenes.ts           SceneName type + scene-name → scene-UUID Map
  solar.ts            suncalc wrapper → returns current SceneName
  hue.ts              Hue client: scene activation PUT
  log.ts              ISO-timestamped logger (console + logs/hue-sync.log)
  sse-parse.ts        SSE wire-format parser (parseSseBlock, parseSseBuffer)
  sse-parse.spec.ts   Unit tests for the parser (node:test)
  types.ts            Shared SSE event shapes
utilities/
  discover-scenes.ts   One-off: list scenes by room with UUIDs
  sse-raw.ts           Raw SSE chunk dumper for debugging the stream
```

## Operational notes

- Bathroom bulb IDs and a sample SSE payload live in
  `~/Desktop/hue-automation-notes.md` (design notes, kept out of repo).
- Logs go to stdout/stderr today; launchd will redirect to `logs/`
  when this moves to the Mac mini.
- The fan switch is the user-facing trigger. Test by toggling it.

## Status

Pre-hardware (Mac mini not yet purchased). Goal of current iteration:
verify SSE listener + scene activation work end-to-end against the
real bridge from this machine, so that when the Mac mini arrives only
the launchd plist remains.
