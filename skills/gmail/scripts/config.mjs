import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const CONFIG_PATH = process.env.SKILL_AGENT_GMAIL_CONFIG
  ? path.resolve(process.env.SKILL_AGENT_GMAIL_CONFIG)
  : path.join(os.homedir(), '.config', 'skill-agent', 'gmail.json');

async function readJsonFile(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

function normalizeAccount(account) {
  if (!account || typeof account !== 'object') {
    return null;
  }

  return {
    senderEmail: typeof account.senderEmail === 'string' ? account.senderEmail.trim() : '',
    senderName: typeof account.senderName === 'string' ? account.senderName.trim() : 'Skill Agent',
    appPassword: typeof account.appPassword === 'string' ? account.appPassword.trim() : '',
    imapHost: typeof account.imapHost === 'string' && account.imapHost.trim() ? account.imapHost.trim() : 'imap.gmail.com',
    imapPort: Number.isFinite(Number(account.imapPort)) ? Number(account.imapPort) : 993,
    smtpHost: typeof account.smtpHost === 'string' && account.smtpHost.trim() ? account.smtpHost.trim() : 'smtp.gmail.com',
    smtpPort: Number.isFinite(Number(account.smtpPort)) ? Number(account.smtpPort) : 465,
    defaultMailbox: typeof account.defaultMailbox === 'string' && account.defaultMailbox.trim() ? account.defaultMailbox.trim() : 'INBOX',
  };
}

export async function readConfig({ required = false } = {}) {
  try {
    const config = await readJsonFile(CONFIG_PATH);
    const rawAccounts = config && typeof config === 'object' && config.accounts && typeof config.accounts === 'object'
      ? config.accounts
      : {};

    const accounts = Object.fromEntries(
      Object.entries(rawAccounts)
        .map(([key, value]) => [key, normalizeAccount(value)])
        .filter(([, value]) => Boolean(value))
    );

    return {
      defaultAccount: typeof config.defaultAccount === 'string' ? config.defaultAccount.trim() : '',
      accounts,
    };
  } catch (error) {
    if (required) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw new Error(`Missing Gmail config at ${CONFIG_PATH}`);
      }
      throw new Error(`Unable to read Gmail config at ${CONFIG_PATH}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return {
      defaultAccount: '',
      accounts: {},
    };
  }
}

export function resolveAccount(config, accountKey = '') {
  const requestedKey = typeof accountKey === 'string' ? accountKey.trim() : '';

  if (requestedKey) {
    const selected = config.accounts?.[requestedKey];
    if (!selected) {
      throw new Error(`Unknown Gmail account: ${requestedKey}`);
    }
    return { accountKey: requestedKey, ...selected };
  }

  if (config.defaultAccount && config.accounts?.[config.defaultAccount]) {
    return { accountKey: config.defaultAccount, ...config.accounts[config.defaultAccount] };
  }

  const firstKey = Object.keys(config.accounts || {})[0];
  if (firstKey) {
    return { accountKey: firstKey, ...config.accounts[firstKey] };
  }

  return {
    accountKey: null,
    senderEmail: '',
    senderName: 'Skill Agent',
    appPassword: '',
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    defaultMailbox: 'INBOX',
  };
}
