#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { CONFIG_PATH, getRequiredConfig, readConfig } from './config.mjs';

const API_BASE = 'https://api.short.io';
const STATS_BASE = 'https://statistics.short.io';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const COURSES_PATH = path.join(DATA_DIR, 'courses.json');
const UTM_PRESETS_PATH = path.join(DATA_DIR, 'utm-presets.json');
const ALLOWED_PERIODS = new Set(['today', 'yesterday', 'total', 'week', 'month', 'lastmonth', 'last7', 'last30', 'custom']);

function usage() {
  console.error('Usage: node skills/shortio/scripts/shortio.mjs <status|list-domains|catalog|prepare-link|check-path|create-link|create-smart-link|link-analytics> [jsonPayload]');
  process.exit(1);
}

function parsePayload(raw) {
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (error) {
    throw new Error(`Invalid JSON payload: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function requestJson({ baseUrl, method, pathname, apiKey, body, query }) {
  const url = new URL(pathname, baseUrl);
  if (query && typeof query === 'object') {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url, {
    method,
    headers: {
      accept: 'application/json',
      authorization: apiKey,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }

  if (!response.ok) {
    const detail = data && typeof data === 'object'
      ? data.error || data.message || JSON.stringify(data)
      : String(data ?? text ?? 'Unknown error');
    throw new Error(`Short.io API ${response.status}: ${detail}`);
  }

  return data;
}

const shortIoRequest = (args) => requestJson({ baseUrl: API_BASE, ...args });
const shortIoStatsRequest = (args) => requestJson({ baseUrl: STATS_BASE, ...args });

function normalizeLookup(value) {
  return String(value ?? '').trim().toLowerCase();
}

function normalizeOptionalString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function slugify(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/\.+/g, '.')
    .replace(/^-|-$/g, '')
    .replace(/^\.+|\.+$/g, '');
}

function readDataFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadCourses() {
  const data = readDataFile(COURSES_PATH);
  return Array.isArray(data) ? data : [];
}

function loadPresets() {
  const data = readDataFile(UTM_PRESETS_PATH);
  return Array.isArray(data) ? data : [];
}

function findCourse(courses, value) {
  const needle = normalizeLookup(value);
  if (!needle) return null;
  return courses.find((course) => {
    const candidates = [course.key, course.name, ...(Array.isArray(course.aliases) ? course.aliases : [])];
    return candidates.some((candidate) => normalizeLookup(candidate) === needle);
  }) ?? null;
}

function findPreset(presets, value) {
  const needle = normalizeLookup(value);
  if (!needle) return null;
  return presets.find((preset) => {
    const candidates = [preset.key, preset.name, ...(Array.isArray(preset.aliases) ? preset.aliases : [])];
    return candidates.some((candidate) => normalizeLookup(candidate) === needle);
  }) ?? null;
}

function withUtmParams(originalURL, extraUtm = {}) {
  const url = new URL(originalURL);
  for (const [key, value] of Object.entries(extraUtm)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function buildDateSlug(courseKey, date = new Date()) {
  const courseSlug = slugify(courseKey || 'link');
  return `${courseSlug}-${date.getDate()}.${date.getMonth() + 1}`;
}

function buildSlugSuggestions(base) {
  const slugBase = slugify(base || 'link');
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return Array.from(new Set([slugBase, `${slugBase}-2`, `${slugBase}-${stamp}`]));
}

function parseShortUrl(value) {
  const parsed = new URL(String(value).trim());
  return { domain: parsed.hostname, path: parsed.pathname.replace(/^\/+/, '') };
}

function normalizePeriod(value) {
  const period = normalizeLookup(value || 'total');
  if (!ALLOWED_PERIODS.has(period)) throw new Error(`Unsupported period: ${value}`);
  return period;
}

function normalizeEpochMs(value, fieldName) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) return parsed;
  }
  throw new Error(`Invalid ${fieldName}. Use epoch milliseconds or an ISO date string.`);
}

function buildSmartPlan(payload, config) {
  const courses = loadCourses();
  const presets = loadPresets();
  const course = findCourse(courses, payload.course);
  const preset = findPreset(presets, payload.preset);

  const originalURL = normalizeOptionalString(payload.originalURL || course?.url);
  const source = normalizeOptionalString(payload.source || preset?.utm_source);
  const medium = normalizeOptionalString(payload.medium);
  const campaign = normalizeOptionalString(payload.campaign);
  const content = normalizeOptionalString(payload.content);
  const term = normalizeOptionalString(payload.term);
  const domain = normalizeOptionalString(payload.domain || config.defaultDomain || '');
  const slug = normalizeOptionalString(payload.slug || buildDateSlug(course?.key || payload.course || 'link'));

  const extraUtm = {
    ...(source ? { utm_source: source } : {}),
    ...(medium ? { utm_medium: medium } : {}),
    ...(campaign ? { utm_campaign: campaign } : {}),
    ...(content ? { utm_content: content } : {}),
    ...(term ? { utm_term: term } : {}),
  };

  const longURL = originalURL ? withUtmParams(originalURL, extraUtm) : '';
  const missing = [];
  if (!originalURL) missing.push('originalURL');
  if (!domain) missing.push('domain');
  if (!source) missing.push('source');
  if (!medium) missing.push('medium');
  if (!campaign) missing.push('campaign');

  return {
    course: course ? { key: course.key, name: course.name, url: course.url } : null,
    preset: preset ? { key: preset.key, name: preset.name, utm_source: preset.utm_source } : null,
    domain,
    originalURL,
    longURL,
    source,
    medium,
    campaign,
    content,
    term,
    slug,
    slugSuggestions: buildSlugSuggestions(slug),
    missing,
  };
}

async function commandStatus() {
  const config = await readConfig();
  console.log(JSON.stringify({
    ok: true,
    configPath: CONFIG_PATH,
    configured: Boolean(config.apiKey),
    defaultDomain: config.defaultDomain || null,
  }, null, 2));
}

async function commandListDomains() {
  const config = await getRequiredConfig();
  const data = await shortIoRequest({ method: 'GET', pathname: '/domains', apiKey: config.apiKey });
  console.log(JSON.stringify({ ok: true, domains: data }, null, 2));
}

async function commandCatalog() {
  console.log(JSON.stringify({ ok: true, courses: loadCourses(), presets: loadPresets() }, null, 2));
}

async function commandPrepareLink(rawPayload) {
  const payload = parsePayload(rawPayload);
  const config = await readConfig();
  console.log(JSON.stringify({ ok: true, plan: buildSmartPlan(payload, config) }, null, 2));
}

async function commandCheckPath(rawPayload) {
  const payload = parsePayload(rawPayload);
  const config = await getRequiredConfig();
  const domain = normalizeOptionalString(payload.domain || config.defaultDomain);
  const pathValue = normalizeOptionalString(payload.path);
  if (!domain || !pathValue) throw new Error('check-path requires domain and path');

  const data = await shortIoRequest({
    method: 'GET',
    pathname: '/links/expand',
    apiKey: config.apiKey,
    query: { domain, path: pathValue },
  }).catch((error) => {
    if (String(error.message).includes('404')) return null;
    throw error;
  });

  console.log(JSON.stringify({ ok: true, domain, path: pathValue, available: !data, existing: data || null }, null, 2));
}

async function commandCreateLink(rawPayload) {
  const payload = parsePayload(rawPayload);
  const config = await getRequiredConfig();
  const domain = normalizeOptionalString(payload.domain || config.defaultDomain);
  const originalURL = normalizeOptionalString(payload.originalURL);
  if (!domain || !originalURL) throw new Error('create-link requires domain and originalURL');

  const body = {
    domain,
    originalURL,
    ...(payload.path ? { path: String(payload.path).trim() } : {}),
    ...(payload.title ? { title: String(payload.title).trim() } : {}),
    ...(payload.tags ? { tags: payload.tags } : {}),
    ...(payload.allowDuplicates !== undefined ? { allowDuplicates: Boolean(payload.allowDuplicates) } : {}),
  };

  const data = await shortIoRequest({ method: 'POST', pathname: '/links', apiKey: config.apiKey, body });
  console.log(JSON.stringify({ ok: true, link: data }, null, 2));
}

async function commandCreateSmartLink(rawPayload) {
  const payload = parsePayload(rawPayload);
  const config = await getRequiredConfig();
  const plan = buildSmartPlan(payload, config);
  if (plan.missing.length) throw new Error(`Missing fields for smart link: ${plan.missing.join(', ')}`);

  const body = {
    domain: plan.domain,
    originalURL: plan.longURL,
    path: plan.slug,
    ...(payload.title ? { title: String(payload.title).trim() } : {}),
    ...(payload.tags ? { tags: payload.tags } : {}),
    ...(payload.allowDuplicates !== undefined ? { allowDuplicates: Boolean(payload.allowDuplicates) } : {}),
  };

  const data = await shortIoRequest({ method: 'POST', pathname: '/links', apiKey: config.apiKey, body });
  console.log(JSON.stringify({ ok: true, plan, link: data }, null, 2));
}

async function commandLinkAnalytics(rawPayload) {
  const payload = parsePayload(rawPayload);
  const config = await getRequiredConfig();
  const period = normalizePeriod(payload.period);
  const from = normalizeEpochMs(payload.from, 'from');
  const to = normalizeEpochMs(payload.to, 'to');

  let domain = normalizeOptionalString(payload.domain);
  let pathValue = normalizeOptionalString(payload.path);
  if (payload.shortURL) {
    const parsed = parseShortUrl(payload.shortURL);
    domain = domain || parsed.domain;
    pathValue = pathValue || parsed.path;
  }
  if (!domain || !pathValue) throw new Error('link-analytics requires shortURL or domain + path');

  const data = await shortIoStatsRequest({
    method: 'GET',
    pathname: '/links',
    apiKey: config.apiKey,
    query: { domain, path: pathValue, period, ...(from ? { from } : {}), ...(to ? { to } : {}) },
  });

  console.log(JSON.stringify({ ok: true, domain, path: pathValue, period, analytics: data }, null, 2));
}

async function main() {
  const [, , command, rawPayload] = process.argv;
  if (!command || ['-h', '--help', 'help'].includes(command)) usage();

  switch (command) {
    case 'status': return commandStatus();
    case 'list-domains': return commandListDomains();
    case 'catalog': return commandCatalog();
    case 'prepare-link': return commandPrepareLink(rawPayload);
    case 'check-path': return commandCheckPath(rawPayload);
    case 'create-link': return commandCreateLink(rawPayload);
    case 'create-smart-link': return commandCreateSmartLink(rawPayload);
    case 'link-analytics': return commandLinkAnalytics(rawPayload);
    default: throw new Error(`Unknown command: ${command}`);
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }, null, 2));
  process.exit(1);
});
