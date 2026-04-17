# Gmail skill package

Public-safe Gmail skill extracted from An Nhiên's workspace.

## Included
- `SKILL.md`
- `scripts/config.mjs`
- `scripts/gmail.mjs`
- `package.json`

## Install

```bash
cd skills/gmail
npm install
```

## Config

Create:

```bash
~/.config/skill-agent/gmail.json
```

Then run:

```bash
node skills/gmail/scripts/gmail.mjs status
```

## Safe packaging note

This package intentionally does **not** include:
- live account config
- app passwords
- tokens
- private mailbox data
