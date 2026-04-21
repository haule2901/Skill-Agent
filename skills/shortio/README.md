# Short.io skill package

Public-safe Short.io skill extracted and generalized from An Nhiên's workspace.

## Included
- `SKILL.md`
- `scripts/config.mjs`
- `scripts/shortio.mjs`
- `data/courses.json`
- `data/utm-presets.json`
- `package.json`

## Config

Create:

```bash
~/.config/skill-agent/shortio.json
```

Example:

```json
{
  "apiKey": "YOUR_SHORT_IO_SECRET_KEY",
  "defaultDomain": "go.example.com"
}
```

## Run

```bash
node skills/shortio/scripts/shortio.mjs status
node skills/shortio/scripts/shortio.mjs catalog
```

## Safe packaging note

This package intentionally does **not** include:
- live API keys
- private brand domains
- private campaign mappings
- internal company course catalog
