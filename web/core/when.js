// Natural-language dates, deterministic (no AI): "tomorrow at 5pm", "in 20 minutes", "friday 9", "every day at 8am",
// "next week", "dec 12 at 3:30pm", "tonight", "every monday at 7". Returns { at: Date|null, repeat|null, rest } where
// rest is the text with the time phrase removed.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dayRe = '(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|rsday|urday|sday)?';

function parseTime(s) {
  let m = s.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b/i) || s.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/i)
    || s.match(/\b(\d{1,2}):(\d{2})\b/);
  if (m) {
    let h = +m[1], min = +(m[2] || 0); const ap = (m[3] || '').toLowerCase();
    if (ap.startsWith('p') && h < 12) h += 12; if (ap.startsWith('a') && h === 12) h = 0;
    if (!ap && h < 7) h += 12; // "at 5" means 5pm
    return { h, min, match: m[0], ap: !!ap };
  }
  for (const [w, h] of [['noon', 12], ['midnight', 0], ['morning', 9], ['afternoon', 15], ['evening', 18], ['tonight', 20]]) {
    const r = new RegExp('\\b(?:this\\s+|in the\\s+)?' + w + '\\b', 'i'); const mm = s.match(r);
    if (mm) return { h, min: 0, match: mm[0], soft: true };
  }
  return null;
}

export function parseWhen(text, now = new Date()) {
  let s = ' ' + text + ' ';
  const cut = frag => { s = s.replace(frag, ' '); };
  let repeat = null, date = null, tonight = false;

  // Repeats
  let m = s.match(new RegExp('\\bevery\\s+(day|morning|evening|night|weekday|' + dayRe + ')\\b', 'i'));
  if (m) {
    const w = m[1].toLowerCase(); cut(m[0]);
    const t = parseTime(s); if (t) cut(t.match);
    const hour = t ? t.h : w === 'morning' ? 8 : w === 'evening' || w === 'night' ? 20 : 9;
    const minute = t ? t.min : 0;
    if (w === 'day' || w === 'morning' || w === 'evening' || w === 'night') repeat = { hour, minute };
    else if (w === 'weekday') repeat = { hour, minute, weekdays: [2, 3, 4, 5, 6] };
    else repeat = { hour, minute, weekday: DAYS.findIndex(d => d.startsWith(w.slice(0, 3))) + 1 };
    return { at: null, repeat, rest: tidy(s) };
  }

  // Relative "in 20 minutes / in 2 hours / in 3 days"
  m = s.match(/\bin\s+(\d+|an?|half an?)\s*(min|minute|minutes|mins|hour|hours|hr|hrs|day|days|week|weeks)\b/i);
  if (m) {
    const n = /half/i.test(m[1]) ? 0.5 : /^an?$/i.test(m[1]) ? 1 : +m[1];
    const u = m[2].toLowerCase(); const ms = u.startsWith('min') ? 6e4 : u.startsWith('h') ? 36e5 : u.startsWith('d') ? 864e5 : 6048e5;
    cut(m[0]); return { at: new Date(now.getTime() + n * ms), repeat: null, rest: tidy(s) };
  }

  // Day words
  const base = new Date(now); base.setSeconds(0, 0);
  if ((m = s.match(/\btoday\b/i))) { date = new Date(base); cut(m[0]); }
  else if ((m = s.match(/\btonight\b/i))) { date = new Date(base); cut(m[0]); tonight = true; }
  else if ((m = s.match(/\btomorrow\b|\btmrw\b|\btmr\b/i))) { date = new Date(base); date.setDate(date.getDate() + 1); cut(m[0]); }
  else if ((m = s.match(/\bnext week\b/i))) { date = new Date(base); date.setDate(date.getDate() + ((8 - date.getDay()) % 7 || 7)); cut(m[0]); }
  else if ((m = s.match(new RegExp('\\b(?:on\\s+)?(next\\s+)?' + dayRe + '\\b', 'i')))) {
    const idx = DAYS.findIndex(d => d.startsWith(m[2].toLowerCase().slice(0, 3)));
    date = new Date(base); let diff = (idx - date.getDay() + 7) % 7; if (diff === 0 || m[1]) diff += diff === 0 ? 7 : 0;
    date.setDate(date.getDate() + diff); cut(m[0]);
    const bare = s.match(/^\s*(\d{1,2})(?::(\d{2}))?\b(?!\s*(?:min|hour|day|week|%|lb|kg|cal))/i) || s.match(new RegExp('\\s(\\d{1,2})(?::(\\d{2}))?\\s*$'));
    if (bare && !/am|pm/i.test(s) && +bare[1] <= 12) { s = s.replace(bare[0], ' at ' + bare[1] + (bare[2] ? ':' + bare[2] : '') + ' '); }
  } else if ((m = s.match(/\b(?:on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i))) {
    date = new Date(base); date.setMonth(MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)), +m[2]);
    if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) date.setFullYear(date.getFullYear() + 1);
    cut(m[0]);
  } else if ((m = s.match(/\b(\d{1,2})\/(\d{1,2})\b/))) {
    date = new Date(base); date.setMonth(+m[1] - 1, +m[2]); if (date < base) date.setFullYear(date.getFullYear() + 1); cut(m[0]);
  }

  const t = parseTime(s);
  if (t) {
    cut(t.match);
    const sameDay = !date || date.toDateString() === now.toDateString();
    if (!date) { date = new Date(base); }
    let hh = t.h;
    // "at 8" with no am/pm: tonight/evening means pm; later today means the next 8 that hasn't passed.
    if (!t.ap && !t.soft && hh >= 7 && hh <= 11) {
      if (tonight || /\b(evening|night)\b/i.test(text)) hh += 12;
      else if (sameDay && new Date(date).setHours(hh, t.min, 0, 0) <= +now && new Date(date).setHours(hh + 12, t.min, 0, 0) > +now) hh += 12;
    }
    date.setHours(hh, t.min, 0, 0);
    if (date <= now && !/\btoday\b/i.test(text)) date.setDate(date.getDate() + 1); // "at 9am" later today, else tomorrow
  } else if (tonight) {
    date.setHours(20, 0, 0, 0);
    if (date <= now) date = new Date(now.getTime() + 36e5);
  } else if (date) {
    date.setHours(9, 0, 0, 0); // a day with no time: 9am
    date.allDay = true;
  }
  return { at: date, repeat: null, rest: tidy(s) };
}
const tidy = s => s.replace(/\s+(at|on|by)\s*$/i, '').replace(/^\s*(remind me( to)?|reminder( to)?|to)\s+/i, '').replace(/\s{2,}/g, ' ').trim();

export function describeRepeat(r) {
  if (!r) return '';
  const t = new Date(2000, 0, 1, r.hour, r.minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (r.weekday) return `Every ${DAYS[r.weekday - 1][0].toUpperCase() + DAYS[r.weekday - 1].slice(1)} at ${t}`;
  if (r.weekdays) return `Weekdays at ${t}`;
  return `Every day at ${t}`;
}
export function describeAt(d) {
  if (!d) return '';
  const x = new Date(d), now = new Date();
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  const tm = x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay(x, now)) return `Today, ${tm}`;
  const tmw = new Date(now); tmw.setDate(now.getDate() + 1);
  if (sameDay(x, tmw)) return `Tomorrow, ${tm}`;
  return x.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + tm;
}
