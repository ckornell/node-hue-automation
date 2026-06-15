# node-hue-automation

[![CI](https://github.com/ckornell/node-hue-automation/actions/workflows/ci.yml/badge.svg)](https://github.com/ckornell/node-hue-automation/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)](./tsconfig.json)
[![Biome](https://img.shields.io/badge/Biome-lint%20%2B%20format-60a5fa.svg)](./biome.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

A small, single-purpose Node service that watches the Philips Hue Bridge event
stream and re-activates a bathroom **smart scene** the moment a bulb powers
back on — so lights wired to a rental fan switch still come up at the right
brightness and colour for the time of day.

> This repo doubles as a worked example of **AI-native development**: it was
> built with [Claude Code](https://claude.com/claude-code), and the conventions,
> guardrails, and review automation that drove that collaboration are committed
> alongside the source. See [AI-native development](#ai-native-development).

---

## The problem

In a rental, the bathroom Hue bulbs are wired to a **fan switch** — there's no
neutral-only smart switch I'm allowed to install, so the bulbs lose power
entirely between uses. Every time the fan switch goes off, the bulbs are dead;
every time it comes back on, they boot to their default "power-on" state rather
than the warm, dim scene I actually want at night (or the bright one in the
morning).

Hue's own *smart scenes* rotate child scenes by time of day, but they don't
re-trigger on a power-cycle on their own. So the bulbs would come back at full
cold white at 2am.

**This service closes that gap.** It listens for a bulb rejoining the network
after power-on and immediately recalls the bathroom smart scene, which snaps the
lights to the time-appropriate child scene. All the phase/brightness tuning
lives in the Hue app — this codebase only listens and activates.

## How it works

The service holds a long-lived connection to the bridge's CLIP v2
Server-Sent-Events stream and reacts to a very specific signal.

```text
  fan switch ON
       │
       ▼
  bulb rejoins Zigbee
       │
       ▼                       ┌─────────────────────────────┐
  Hue Bridge  ──SSE──────────▶ │  node-hue-automation         │
  /eventstream/clip/v2         │                              │
                               │  zigbee_connectivity event?  │
                               │  status === "connected"?     │
                               │  id ∈ bathroom bulb set?     │
                               └───────────────┬──────────────┘
                                               │ yes
                                               ▼
                          PUT /clip/v2/resource/smart_scene/{id}
                               { recall: { action: "activate" } }
                                               │
                                               ▼
                              bulbs snap to the time-of-day scene
```

The key design insight: the trigger is a **`zigbee_connectivity`** event with
`status: "connected"`, **not** a `light` on/off event. Light on/off events
don't fire on power-restore, because the bulbs weren't "off" in Hue's model —
they were *unpowered* and had dropped off the Zigbee mesh entirely. Watching for
the bulb rejoining the mesh is the only reliable power-on signal.

A second subtlety lives in the activation verb: smart scenes are recalled with
`action: "activate"` (regular scenes use `"active"`). Getting that wrong is a
silent no-op.

## AI-native development

The interesting artifact here isn't just the running service — it's *how it was
built*. This repo is driven with Claude Code, and the collaboration scaffolding
is committed, not hidden:

- **[`CLAUDE.md`](./CLAUDE.md)** — a committed agent spec. It captures the
  domain context (why the fan-switch constraint exists), the architecture
  decisions, and a set of standing engineering rules the assistant is held to:
  TypeScript strict / no `any`, linear-complexity (no nested iteration over
  independent collections — use `Map`/`Set`), Biome for lint + format, secrets
  in `.env` only. The rules live in the repo so the human and the AI stay
  consistent across sessions.

- **Committed automation hooks** —
  [`.claude/settings.json`](./.claude/settings.json) wires two guardrails into
  the editing loop:
  - a **PostToolUse** hook that runs `npm run check` (Biome lint + format +
    import-organize) automatically after every file write, so the tree never
    drifts out of style;
  - a **Stop** hook that gates the end of a change behind a security review,
    so edits don't ship un-audited.

- **Encoded conventions** — [`biome.json`](./biome.json) tightens the Biome
  recommended set (cognitive-complexity cap, no barrel files, naming
  conventions) so quality bars are machine-enforced rather than relying on
  reviewer memory.

The point: the same discipline you'd want from a senior engineer is written
down as machine-checkable rules, so an AI collaborator produces code that holds
the line on quality.

## Tech stack & design decisions

- **TypeScript, strict** — `strict: true` plus `noUncheckedIndexedAccess`,
  `noImplicitOverride`, and friends ([`tsconfig.json`](./tsconfig.json)).
- **No `any`, anywhere** — SSE payloads arrive as `unknown` and are narrowed
  through hand-written type guards (`isRecord`, `isBathroomConnected` in
  [`src/types.ts`](./src/types.ts)) rather than cast.
- **A small, pure SSE parser** — the wire-format parsing
  ([`src/sse-parse.ts`](./src/sse-parse.ts)) is isolated from all I/O so it can
  be exhaustively unit-tested with `node:test`
  ([`src/sse-parse.spec.ts`](./src/sse-parse.spec.ts)).
- **Linear complexity** — bathroom bulb IDs are an O(1) `Set` lookup
  ([`src/bathroom.ts`](./src/bathroom.ts)); no nested scans over independent
  collections.
- **`undici`** for the scene-activation `fetch`, Node's built-in `https` for the
  long-lived event stream with automatic reconnect/backoff.
- **Biome** for lint + format + import-organizing — no ESLint, no Prettier.

## Project layout

```text
src/
  index.ts            SSE listener + smart-scene activation (entry point)
  bathroom.ts         Bathroom bulb zigbee_connectivity UUIDs (Set)
  hue.ts              Hue client: smart_scene activation PUT
  log.ts              ISO-timestamped logger (console + logs/hue-sync.log)
  sse-parse.ts        SSE wire-format parser (parseSseBlock, parseSseBuffer)
  sse-parse.spec.ts   Unit tests for the parser (node:test)
  types.ts            Shared SSE event shapes + type guards
utilities/
  discover-scenes.ts  One-off: list smart scenes by room with UUIDs
  sse-raw.ts          Raw SSE chunk dumper for debugging the stream
```

## Getting started

**Prerequisites:** Node.js ≥ 22 (an [`.nvmrc`](./.nvmrc) is provided — run
`nvm use`) and a Philips Hue Bridge reachable on your LAN.

```bash
# 1. Install
npm install

# 2. Configure secrets (never committed)
cp .env.example .env
chmod 600 .env
#   HUE_BRIDGE_IP          your bridge's LAN IP
#   HUE_APP_KEY            a Hue application key (press the bridge link button)
#   HUE_BATHROOM_SCENE_ID  filled in by the discover step below

# 3. Find your bathroom smart-scene UUID and paste it into .env
npm run discover

# 4. Build and run
npm run build && npm start
```

`npm run dev` (`tsx watch`) is for development reload only — it is **not** how
the service is run in production.

> **Note:** the bridge currently uses `rejectUnauthorized: false` for its
> self-signed certificate. Pinning Signify's published Hue root CA is a tracked
> hardening item (see [Status & roadmap](#status--roadmap)). Keep the service
> LAN-only.

## Testing & quality

```bash
npm test         # node:test unit tests for the SSE parser
npm run typecheck # tsc --noEmit, strict
npm run check    # Biome: lint + format + organize imports (writes fixes)
npm run ci:check # Biome in CI mode (read-only) — what CI runs
```

CI ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)) runs typecheck,
tests, and the read-only Biome check on every push and pull request.

## Status & roadmap

Pre-hardware. The service is verified end-to-end against the real bridge from a
development machine; the remaining work is purely deployment:

- [ ] Run under **launchd** on an always-on Mac mini (`KeepAlive` + log redirection to `logs/`).
- [ ] Pin Signify's published **Hue root CA** instead of `rejectUnauthorized: false`.
- [ ] Keep it **LAN-only**; if a UI is ever added, put it behind Tailscale.

## License

[MIT](./LICENSE) © Christos Kornell
