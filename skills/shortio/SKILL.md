---
name: shortio
description: Create branded short links with Short.io, apply UTM presets, and inspect analytics. Public-safe reusable skill package.
---

# Short.io

Use this skill when an agent needs to:
- shorten URLs with Short.io
- apply branded domains
- attach UTM params
- suggest slugs
- check analytics for an existing short link

## What it does

Current version supports:
- `status`
- `list-domains`
- `catalog`
- `prepare-link`
- `check-path`
- `create-link`
- `create-smart-link`
- `link-analytics`

## Setup

Create config outside git:

- `~/.config/skill-agent/shortio.json`

Example:

```json
{
  "apiKey": "YOUR_SHORT_IO_SECRET_KEY",
  "defaultDomain": "go.example.com"
}
```

Optional override:

```bash
export SKILL_AGENT_SHORTIO_CONFIG=/absolute/path/to/shortio.json
```

## Data files

This public package ships with generic starter files:
- `data/courses.json`
- `data/utm-presets.json`

Customize them for your own brand, courses, and UTM logic.

## Commands

### Check status

```bash
node skills/shortio/scripts/shortio.mjs status
```

### List domains

```bash
node skills/shortio/scripts/shortio.mjs list-domains
```

### List local catalog

```bash
node skills/shortio/scripts/shortio.mjs catalog
```

### Prepare a smart link

```bash
node skills/shortio/scripts/shortio.mjs prepare-link '{"course":"PS","preset":"facebook-main","campaign":"launch","medium":"video-long"}'
```

### Check whether a slug is free

```bash
node skills/shortio/scripts/shortio.mjs check-path '{"domain":"go.example.com","path":"ps-21.4"}'
```

### Create a short link directly

```bash
node skills/shortio/scripts/shortio.mjs create-link '{"originalURL":"https://example.com/landing?utm_source=facebook","path":"ps-21.4","title":"PS launch"}'
```

### Create a smart link

```bash
node skills/shortio/scripts/shortio.mjs create-smart-link '{"course":"PS","preset":"facebook-main","campaign":"launch","medium":"video-long","slug":"ps-21.4"}'
```

### Analytics

```bash
node skills/shortio/scripts/shortio.mjs link-analytics '{"shortURL":"https://go.example.com/ps-21.4","period":"last7"}'
```

## Safe packaging note

This package intentionally does **not** include:
- live Short.io API keys
- private brand data
- private course catalog from An Nhiên's workspace
- production domains or internal tracking secrets
