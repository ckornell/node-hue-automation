# node-hue-automation

Bathroom Hue lights are wired to a fan switch (rental constraint), so
they lose power between uses. This service listens to the Hue Bridge's
CLIP v2 SSE event stream and, when a bathroom bulb rejoins Zigbee
after power-on, activates the bathroom's Hue **smart scene** — which
internally rotates child scenes by time of day. All phase/brightness
tuning lives in the Hue app, not in this codebase.

## Architecture

- **Trigger:** `zigbee_connectivity` events with `status: "connected"`
  whose `id` is in the bathroom bulb set (`src/bathroom.ts`). Not
  `light` on/off events — those don't fire on power-restore because
  the bulbs were unpowered, not "off."
- **Scene activation:** `PUT /clip/v2/resource/smart_scene/{id}` with
  `{recall:{action:"activate"}}`. Note the verb is `activate` (not
  `active`, which is the regular-scene verb). Smart scenes don't
  re-trigger on power-cycle on their own, but recalling one
  immediately sets the bulbs to the time-appropriate child scene.
  The smart-scene UUID is discovered once via `npm run discover`
  and pasted into `.env` as `HUE_BATHROOM_SCENE_ID`.
- **Process model:** Long-lived Node process. Eventually launchd on a
  Mac mini with `KeepAlive` + plist log paths. Today: run by hand
  via `npm run build && npm start`. (`npm run dev` is `tsx watch` for
  development reload — not how the service is actually started.)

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

```text
src/
  index.ts            SSE listener + smart-scene activation (entry point)
  bathroom.ts         Bathroom bulb zigbee_connectivity UUIDs (Set)
  hue.ts              Hue client: smart_scene activation PUT
  log.ts              ISO-timestamped logger (console + logs/hue-sync.log)
  sse-parse.ts        SSE wire-format parser (parseSseBlock, parseSseBuffer)
  sse-parse.spec.ts   Unit tests for the parser (node:test)
  types.ts            Shared SSE event shapes
utilities/
  discover-scenes.ts   One-off: list smart scenes by room with UUIDs
  sse-raw.ts           Raw SSE chunk dumper for debugging the stream
```

## Operational notes

- Bathroom bulb IDs and a sample SSE payload live in
  `~/Desktop/hue-automation-notes.md` (design notes, kept out of repo).
- Phase/brightness tuning happens in the Hue app (edit the smart
  scene's child scenes and timing). This repo only activates.
- Logs go to stdout/stderr today; launchd will redirect to `logs/`
  when this moves to the Mac mini.
- The fan switch is the user-facing trigger. Test by toggling it.

## Status

Pre-hardware (Mac mini not yet purchased). Goal of current iteration:
verify SSE listener + scene activation work end-to-end against the
real bridge from this machine, so that when the Mac mini arrives only
the launchd plist remains.
