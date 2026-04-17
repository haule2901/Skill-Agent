---
name: gmail
description: Read Gmail inbox and send emails through Gmail using IMAP + SMTP. Public-safe skill package for reusable agent setups.
---

# Gmail

Use this skill when an agent needs to:
- check Gmail inbox
- read new emails
- inspect one email in detail
- send or reply to emails

This package is designed to be reusable in other agent workspaces.

## What it does

Current version supports:
- `status` — verify Gmail config exists
- `list-accounts` — list configured Gmail accounts
- `list-inbox` — list recent inbox emails with previews
- `read-message` — read one email by UID
- `send-email` — send plain-text or HTML emails

## Setup

Create a config file outside git:

- `~/.config/skill-agent/gmail.json`

Example:

```json
{
  "defaultAccount": "main",
  "accounts": {
    "main": {
      "senderEmail": "you@gmail.com",
      "senderName": "Your Name",
      "appPassword": "xxxx xxxx xxxx xxxx",
      "imapHost": "imap.gmail.com",
      "imapPort": 993,
      "smtpHost": "smtp.gmail.com",
      "smtpPort": 465,
      "defaultMailbox": "INBOX"
    }
  }
}
```

Recommended auth model:
- Gmail with 2FA enabled
- create a Gmail App Password
- use the same account for IMAP reading and SMTP sending

Optional override:

```bash
export SKILL_AGENT_GMAIL_CONFIG=/absolute/path/to/gmail.json
```

## Default workflow

1. Run `status` if Gmail access is uncertain.
2. Run `list-accounts` if multiple mailboxes may exist.
3. For inbox checks:
   - use `list-inbox` first
   - only use `read-message` when one specific email needs detail
4. For sending:
   - draft content first
   - require explicit confirmation for important emails

## Commands

### Check status

```bash
node skills/gmail/scripts/gmail.mjs status
```

### List accounts

```bash
node skills/gmail/scripts/gmail.mjs list-accounts
```

### List inbox

```bash
node skills/gmail/scripts/gmail.mjs list-inbox '{"limit":10,"mailbox":"INBOX","unseenOnly":true,"sinceDays":7}'
```

### Read one message

```bash
node skills/gmail/scripts/gmail.mjs read-message '{"account":"main","uid":1234,"mailbox":"INBOX"}'
```

### Send email

```bash
node skills/gmail/scripts/gmail.mjs send-email '{"account":"main","to":["customer@example.com"],"subject":"Hello","text":"Body here"}'
```

## Notes

- This package does **not** include secrets or auth files.
- Keep config outside git.
- For inbox summaries, prefer compact output first:
  - UID
  - subject
  - from
  - date
  - seen/unseen
  - preview
