import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const CONFIG_PATH = process.env.SKILL_AGENT_SHORTIO_CONFIG
  ? path.resolve(process.env.SKILL_AGENT_SHORTIO_CONFIG)
  : path.join(os.homedir(), '.config', 'skill-agent', 'shortio.json');

async function readJsonFile(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

export async function readConfig({ required = false } = {}) {
  try {
    const config = await readJsonFile(CONFIG_PATH);
    return {
      apiKey: typeof config.apiKey === 'string' ? config.apiKey.trim() : '',
      defaultDomain: typeof config.defaultDomain === 'string' ? config.defaultDomain.trim() : '',
    };
  } catch (error) {
    if (required) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw new Error(`Missing Short.io config at ${CONFIG_PATH}`);
      }
      throw new Error(`Unable to read Short.io config at ${CONFIG_PATH}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return {
      apiKey: '',
      defaultDomain: '',
    };
  }
}

export async function getRequiredConfig() {
  const config = await readConfig({ required: true });
  if (!config.apiKey) {
    throw new Error(`Short.io apiKey is missing in ${CONFIG_PATH}`);
  }
  return config;
}
