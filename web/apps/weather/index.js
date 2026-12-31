// Weather via Open-Meteo (free, no API key). Location saved in meta/weather { lat, lon, place }.
// Writes a small summary to localStorage 'brain.weather' for the home screen widget.
const CODES = { 0: 'Clear', 1: 'Mostly Clear', 2: 'Partly Cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy Rain',
  71: 'Snow', 73: 'Snow', 75: 'Heavy Snow', 77: 'Snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy Showers', 85: 'Snow Showers', 86: 'Snow Showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
export const cond = c => CODES[c] || '—';
export async function fetchWeather(loc, unit = 'F') {
  const u = unit === 'C' ? '' : '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch';
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=7${u}`);
  if (!r.ok) throw new Error('Weather unavailable');
  const w = await r.json();
  localStorage.setItem('brain.weather', JSON.stringify({ temp: w.current.temperature_2m, cond: cond(w.current.weather_code), place: loc.place, at: Date.now(),
    hi: w.daily.temperature_2m_max[0], lo: w.daily.temperature_2m_min[0] }));
  try { localStorage.setItem('brain.weather.full', JSON.stringify({ at: Date.now(), lat: loc.lat, lon: loc.lon, unit, w })); } catch {}
  return w;
}
/** The next rain (50%+ chance) in the coming 12 hours, between 6 AM and 10 PM: { at: Date, chance } or null. */
export function nextRain(w) {
  const now = Date.now();
  for (let i = 0; i < w.hourly.time.length; i++) {
    const t = new Date(w.hourly.time[i]), pr = w.hourly.precipitation_probability[i], code = w.hourly.weather_code[i];
    if (t < now - 30 * 6e4 || t - now > 12 * 3600e3) continue;
    if (t.getHours() < 6 || t.getHours() > 22) continue;
    if (pr >= 50 && code >= 51) return { at: t, chance: pr, snow: code >= 71 && code <= 86 };
  }
  return null;
}
export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const meta = db.meta('weather');
  const prof = await db.meta('profile').get();
  let loc = await meta.get();

  async function show() {
    if (!loc.lat) return pick();
    const p = ui.page(el, { title: loc.place || 'Weather', large: false, actions: [{ label: 'Change', onclick: pick }] });
    p.content.append(h('div.empty', 'Loading…'));
    // No signal? Show the last forecast we got (up to two days old) and say when it's from.
    let w, stale = null;
    try { w = await fetchWeather(loc, prof.unit); } catch (e) {
      const c = JSON.parse(localStorage.getItem('brain.weather.full') || 'null');
      if (c && c.lat === loc.lat && c.lon === loc.lon && Date.now() - c.at < 2 * 864e5) { w = c.w; stale = c.at; }
      else { p.content.innerHTML = ''; p.content.append(ui.empty('Weather unavailable', navigator.onLine ? 'Couldn’t reach the forecast. Try again in a minute.' : 'You’re offline. Weather comes back when you’re connected.', 'cloud')); return; }
    }
    p.content.innerHTML = '';
    if (stale) p.content.append(h('div', { style: { textAlign: 'center', color: 'var(--label-2)', fontSize: '.8125rem', paddingTop: '8px' } }, `Offline · Updated ${ui.ago(stale).replace(/^Just/, "just")}`));
    const c = w.current;
    p.content.append(h('div', { style: { textAlign: 'center', padding: '18px 0 26px' } }, [
      h('div', { style: { fontSize: '28px' } }, loc.place),
      h('div', { style: { fontSize: '96px', fontWeight: 200, lineHeight: 1 } }, Math.round(c.temperature_2m) + '°'),
      h('div', { style: { fontSize: '20px', color: 'var(--label2)' } }, cond(c.weather_code)),
      h('div', { style: { fontSize: '17px', marginTop: '4px' } }, `H:${Math.round(w.daily.temperature_2m_max[0])}°  L:${Math.round(w.daily.temperature_2m_min[0])}°`)]));
    const now = new Date(); const start = Math.max(0, w.hourly.time.findIndex(t => new Date(t) >= new Date(now.getTime() - 3600e3)));
    const hours = w.hourly.time.slice(start, start + 24).map((t, i) => h('div', { style: { minWidth: '52px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '15px' } }, [
      h('span', { style: { color: 'var(--label2)', fontSize: '13px', fontWeight: 600 } }, i === 0 ? 'Now' : new Date(t).toLocaleTimeString([], { hour: 'numeric' })),
      h('span', { style: { fontSize: '12px', color: 'var(--teal)', minHeight: '15px' } }, w.hourly.precipitation_probability[start + i] >= 20 ? w.hourly.precipitation_probability[start + i] + '%' : ''),
      h('b', Math.round(w.hourly.temperature_2m[start + i]) + '°')]));
    const rain = nextRain(w);
    if (rain) p.content.append(ui.section(null, [ui.row({ left: ui.glyph('#30b0c7', 'info'), title: `${rain.snow ? 'Snow' : 'Rain'} likely around ${rain.at.toLocaleTimeString([], { hour: 'numeric' })}`, sub: `${rain.chance}% chance. Brain sends a heads-up about an hour before.`, clamp: false })]));
    p.content.append(ui.section('Hourly · ' + cond(c.weather_code), [h('div', { style: { display: 'flex', overflowX: 'auto', padding: '14px 8px', gap: '4px' } }, hours)]));
    const lo = Math.min(...w.daily.temperature_2m_min), hi = Math.max(...w.daily.temperature_2m_max);
    p.content.append(ui.section('7-day forecast', w.daily.time.map((d, i) => {
      const a = (w.daily.temperature_2m_min[i] - lo) / (hi - lo) * 100, b = (w.daily.temperature_2m_max[i] - lo) / (hi - lo) * 100;
      return h('div.row', [h('span', { style: { width: '54px', fontWeight: 500 } }, i === 0 ? 'Today' : new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })),
        h('span', { style: { width: '96px', fontSize: '14px', color: 'var(--label2)' } }, cond(w.daily.weather_code[i])),
        h('span', { style: { width: '34px', textAlign: 'right', color: 'var(--label2)' } }, Math.round(w.daily.temperature_2m_min[i]) + '°'),
        h('div.progress', { style: { flex: 1, margin: '0 8px', position: 'relative' } }, h('i', { style: { position: 'absolute', left: a + '%', width: (b - a) + '%', background: 'linear-gradient(90deg, var(--teal), var(--orange))' } })),
        h('span', { style: { width: '34px' } }, Math.round(w.daily.temperature_2m_max[i]) + '°')]);
    })));
    p.content.append(h('div.stat-grid', [
      h('div.stat', [h('div.k', 'Feels like'), h('div.v', Math.round(c.apparent_temperature) + '°')]),
      h('div.stat', [h('div.k', 'Humidity'), h('div.v', c.relative_humidity_2m + '%')]),
      h('div.stat', [h('div.k', 'Wind'), h('div.v', [String(Math.round(c.wind_speed_10m)), h('small', prof.unit === 'C' ? ' km/h' : ' mph')])]),
      h('div.stat', [h('div.k', 'Sunset'), h('div.v', { style: { fontSize: '22px' } }, new Date(w.daily.sunset[0]).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))])]),
      h('div', { style: { textAlign: 'center', fontSize: '12px', color: 'var(--label3)' } }, 'Weather data by Open-Meteo.com'));
  }
  function pick() {
    const p = ui.page(el, { title: 'Location', large: false, actions: loc.lat ? [{ label: 'Done', bold: true, onclick: show }] : [] });
    const q = h('input', { type: 'search', placeholder: 'Search city', enterkeyhint: 'search' });
    const res = h('div');
    const choose = async l => { loc = l; await meta.set(l); show(); };
    q.onkeydown = async e => {
      if (e.key !== 'Enter' || !q.value.trim()) return;
      const r = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.value.trim())}&count=8`)).json().catch(() => ({}));
      res.innerHTML = '';
      res.append(r.results?.length ? ui.section('Results', r.results.map(x => ui.row({ title: x.name, sub: [x.admin1, x.country].filter(Boolean).join(', '), onclick: () => choose({ lat: x.latitude, lon: x.longitude, place: x.name }) }))) : ui.empty('No matches', 'Try another spelling.'));
    };
    p.content.append(h('div', { style: { height: '10px' } }), h('label.search', [h('span', { html: ui.icons.search }), q]),
      ui.section(null, [ui.row({ title: 'Use My Current Location', tint: true, onclick: () => navigator.geolocation.getCurrentPosition(
        pos => choose({ lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), place: 'My Location' }),
        () => ui.toast('Location permission denied'), { timeout: 10000 }) })]), res);
  }
  show();
}
