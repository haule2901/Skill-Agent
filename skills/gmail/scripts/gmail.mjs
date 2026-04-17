#!/usr/bin/env node
import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import { simpleParser } from 'mailparser';
import { CONFIG_PATH, readConfig, resolveAccount } from './config.mjs';

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function fail(message, extra = {}) {
  printJson({ ok: false, error: message, ...extra });
  process.exitCode = 1;
}

function parseJsonArg(raw) {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON argument: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function normalizeAddressList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(value).split(',').map((item) => item.trim()).filter(Boolean);
}

function buildTransporter(config) {
  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    auth: { user: config.senderEmail, pass: config.appPassword },
  });
}

function buildImapClient(config) {
  return new ImapFlow({
    host: config.imapHost,
    port: config.imapPort,
    secure: true,
    logger: false,
    auth: { user: config.senderEmail, pass: config.appPassword },
  });
}

async function commandStatus() {
  const config = await readConfig();
  const activeAccount = resolveAccount(config);
  printJson({
    ok: true,
    configured: Boolean(activeAccount.senderEmail && activeAccount.appPassword),
    configPath: CONFIG_PATH,
    defaultAccount: config.defaultAccount || null,
    activeAccount: activeAccount.accountKey,
    senderEmail: activeAccount.senderEmail || null,
    senderName: activeAccount.senderName,
    imapHost: activeAccount.imapHost,
    imapPort: activeAccount.imapPort,
    smtpHost: activeAccount.smtpHost,
    smtpPort: activeAccount.smtpPort,
    defaultMailbox: activeAccount.defaultMailbox,
    accounts: Object.entries(config.accounts || {}).map(([key, account]) => ({
      key,
      senderEmail: account.senderEmail || null,
      senderName: account.senderName,
      defaultMailbox: account.defaultMailbox,
    })),
  });
}

async function commandListAccounts() {
  const config = await readConfig();
  printJson({
    ok: true,
    configPath: CONFIG_PATH,
    defaultAccount: config.defaultAccount || null,
    accounts: Object.entries(config.accounts || {}).map(([key, account]) => ({
      key,
      senderEmail: account.senderEmail || null,
      senderName: account.senderName,
      defaultMailbox: account.defaultMailbox,
    })),
  });
}

async function commandListInbox(rawArg) {
  const input = parseJsonArg(rawArg);
  const config = await readConfig({ required: true });
  const account = resolveAccount(config, input.account);
  if (!account.senderEmail || !account.appPassword) {
    throw new Error(`Gmail config at ${CONFIG_PATH} is missing senderEmail or appPassword`);
  }

  const mailbox = typeof input.mailbox === 'string' && input.mailbox.trim() ? input.mailbox.trim() : account.defaultMailbox;
  const limit = Number.isFinite(Number(input.limit)) ? Math.max(1, Math.min(50, Number(input.limit))) : 10;
  const unseenOnly = Boolean(input.unseenOnly);
  const sinceDays = Number.isFinite(Number(input.sinceDays)) ? Math.max(1, Math.min(90, Number(input.sinceDays))) : null;

  const client = buildImapClient(account);
  await client.connect();

  try {
    await client.mailboxOpen(mailbox);
    const searchCriteria = {};
    if (unseenOnly) searchCriteria.seen = false;
    if (sinceDays) searchCriteria.since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

    const uids = await client.search(searchCriteria);
    const selected = [...uids].sort((a, b) => b - a).slice(0, limit);

    const items = [];
    for await (const message of client.fetch(selected, {
      uid: true,
      envelope: true,
      source: true,
      flags: true,
      internalDate: true,
    })) {
      const parsed = await simpleParser(message.source);
      const previewSource = parsed.text || parsed.html || '';
      const preview = String(previewSource).replace(/\s+/g, ' ').trim().slice(0, 220);

      items.push({
        uid: message.uid,
        subject: message.envelope?.subject || '',
        from: parsed.from?.text || '',
        to: parsed.to?.text || '',
        date: message.internalDate ? new Date(message.internalDate).toISOString() : null,
        seen: Array.isArray(message.flags) ? message.flags.includes('\\Seen') : false,
        preview,
      });
    }

    items.sort((a, b) => (a.uid < b.uid ? 1 : -1));

    printJson({
      ok: true,
      account: account.accountKey,
      senderEmail: account.senderEmail,
      mailbox,
      count: items.length,
      emails: items,
    });
  } finally {
    await client.logout().catch(() => {});
  }
}

async function commandReadMessage(rawArg) {
  const input = parseJsonArg(rawArg);
  const config = await readConfig({ required: true });
  const account = resolveAccount(config, input.account);
  if (!account.senderEmail || !account.appPassword) {
    throw new Error(`Gmail config at ${CONFIG_PATH} is missing senderEmail or appPassword`);
  }

  const mailbox = typeof input.mailbox === 'string' && input.mailbox.trim() ? input.mailbox.trim() : account.defaultMailbox;
  const uid = Number(input.uid);
  if (!Number.isFinite(uid) || uid <= 0) throw new Error('read-message requires a numeric uid');

  const client = buildImapClient(account);
  await client.connect();

  try {
    await client.mailboxOpen(mailbox);
    for await (const message of client.fetch([uid], {
      uid: true,
      envelope: true,
      source: true,
      flags: true,
      internalDate: true,
    })) {
      const parsed = await simpleParser(message.source);
      printJson({
        ok: true,
        account: account.accountKey,
        senderEmail: account.senderEmail,
        mailbox,
        email: {
          uid: message.uid,
          subject: message.envelope?.subject || '',
          from: parsed.from?.text || '',
          to: parsed.to?.text || '',
          cc: parsed.cc?.text || '',
          date: message.internalDate ? new Date(message.internalDate).toISOString() : null,
          seen: Array.isArray(message.flags) ? message.flags.includes('\\Seen') : false,
          text: parsed.text || '',
          html: parsed.html || '',
        },
      });
      return;
    }

    throw new Error(`No email found with uid ${uid} in ${mailbox}`);
  } finally {
    await client.logout().catch(() => {});
  }
}

async function commandSendEmail(rawArg) {
  const input = parseJsonArg(rawArg);
  const config = await readConfig({ required: true });
  const account = resolveAccount(config, input.account);
  if (!account.senderEmail || !account.appPassword) {
    throw new Error(`Gmail config at ${CONFIG_PATH} is missing senderEmail or appPassword`);
  }

  const to = normalizeAddressList(input.to);
  const cc = normalizeAddressList(input.cc);
  const bcc = normalizeAddressList(input.bcc);
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const text = typeof input.text === 'string' ? input.text : '';
  const html = typeof input.html === 'string' ? input.html : '';

  if (to.length === 0) throw new Error('send-email requires at least one recipient in "to"');
  if (!subject) throw new Error('send-email requires "subject"');
  if (!text && !html) throw new Error('send-email requires at least one of "text" or "html"');

  const transporter = buildTransporter(account);
  const info = await transporter.sendMail({
    from: account.senderName ? `${account.senderName} <${account.senderEmail}>` : account.senderEmail,
    to: to.join(', '),
    cc: cc.length ? cc.join(', ') : undefined,
    bcc: bcc.length ? bcc.join(', ') : undefined,
    subject,
    text: text || undefined,
    html: html || undefined,
    replyTo: typeof input.replyTo === 'string' && input.replyTo.trim() ? input.replyTo.trim() : undefined,
  });

  printJson({
    ok: true,
    account: account.accountKey,
    from: account.senderEmail,
    to,
    cc,
    bcc,
    subject,
    messageId: info.messageId || null,
    accepted: Array.isArray(info.accepted) ? info.accepted : [],
    rejected: Array.isArray(info.rejected) ? info.rejected : [],
  });
}

async function main() {
  const [, , command, rawArg] = process.argv;

  if (!command || ['-h', '--help', 'help'].includes(command)) {
    printJson({
      ok: true,
      usage: [
        'node skills/gmail/scripts/gmail.mjs status',
        'node skills/gmail/scripts/gmail.mjs list-accounts',
        'node skills/gmail/scripts/gmail.mjs list-inbox \'{"limit":10,"unseenOnly":true}\'',
        'node skills/gmail/scripts/gmail.mjs read-message \'{"uid":1234}\'',
        'node skills/gmail/scripts/gmail.mjs send-email \'{"account":"main","to":"customer@example.com","subject":"Hello","text":"Body"}\'',
      ],
    });
    return;
  }

  switch (command) {
    case 'status':
      await commandStatus();
      return;
    case 'list-accounts':
      await commandListAccounts();
      return;
    case 'list-inbox':
      await commandListInbox(rawArg);
      return;
    case 'read-message':
      await commandReadMessage(rawArg);
      return;
    case 'send-email':
      await commandSendEmail(rawArg);
      return;
    default:
      throw new Error(`Unknown command: ${command}`);
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
