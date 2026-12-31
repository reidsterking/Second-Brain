// On-device AI (Apple Intelligence through the native shell). Free, private, works offline.
// It's a small model: keep prompts short and specific, ask for tiny JSON, and validate everything it returns.
// Anything shown to the user from here is labeled as Apple Intelligence, never as Claude.
import { call, capabilities } from './native.js';

export async function status() {
  if (localStorage.getItem('brain.ai') === '0') return 'off';
  const c = await capabilities();
  if (!c.shell) return 'unsupported';
  try { return (await call('ai.status')) || c.ai || 'unsupported'; } catch { return c.ai || 'unsupported'; } // live: the model may finish downloading while Brain is open
}
export const statusText = s => ({
  available: 'Apple Intelligence is on',
  off: 'Turned off in Brain Settings',
  notEnabled: 'Turn on Apple Intelligence in iPhone Settings',
  modelNotReady: 'Apple Intelligence is still downloading',
  deviceNotEligible: 'This device does not support Apple Intelligence',
  unsupported: 'Open the Brain iPhone app to use on-device AI',
}[s] || 'AI is unavailable');

export async function available() { return (await status()) === 'available'; }

export async function text(prompt, { instructions, temperature = 0.5 } = {}) {
  if (!(await available())) throw new Error(statusText(await status()));
  return call('ai.respond', { prompt, instructions: instructions || DEFAULT, temperature });
}

/** Ask for JSON and parse it. `example` is a literal example object shown to the model. Retries once. */
export async function json(prompt, { instructions, example, temperature = 0.2 } = {}) {
  const ins = (instructions || DEFAULT) + '\nReply with ONLY valid JSON, no prose, no code fences.' +
    (example ? '\nUse exactly this shape: ' + JSON.stringify(example) : '');
  let last;
  for (let i = 0; i < 2; i++) {
    const out = await text(prompt, { instructions: ins, temperature: temperature + i * 0.2 });
    try { return parseLoose(out); } catch (e) { last = e; }
  }
  throw last;
}
export function parseLoose(s) {
  const t = String(s).replace(/```(?:json)?/gi, '').trim();
  const start = t.search(/[[{]/); if (start < 0) throw new Error('No JSON in reply');
  const open = t[start], close = open === '{' ? '}' : ']';
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === open) depth++; else if (c === close && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  throw new Error('Unfinished JSON in reply');
}
const DEFAULT = 'You are the assistant inside Brain, a personal second-brain app. Be concise, warm and practical. Never invent facts about the user.';
