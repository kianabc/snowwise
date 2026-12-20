import { Hourly } from './forecast';

export type Factor = { label: string; delta: number };

export type DayScore = {
  date: string; // YYYY-MM-DD
  score: number; // 0–10
  rating: 'Epic' | 'Great' | 'Good' | 'Fair' | 'Poor';
  verdict: 'Prime ski day' | 'Good day' | 'Okay day' | 'Not great';
  snowQuality: string; // plain-words surface, e.g. "Fresh powder"
  summary: string; // one or two plain sentences
  newSnow: number; // inches from the night before through closing
  freshSnow: number; // inches in the 24h before 9am
  snowDuringDay: number; // inches 9am–4pm
  stormTotal: number; // inches in the 72h before 9am
  highF: number; // ski-hours high
  lowF: number; // ski-hours low
  maxGust: number; // mph, ski hours
  avgCloud: number; // %, ski hours
  factors: Factor[];
};

const SKI_START = 9;
const SKI_END = 16; // exclusive

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

function ratingFor(score: number): DayScore['rating'] {
  if (score >= 8.5) return 'Epic';
  if (score >= 7) return 'Great';
  if (score >= 5.5) return 'Good';
  if (score >= 4) return 'Fair';
  return 'Poor';
}

/**
 * Scores one ski day from hourly weather. The model is a heuristic:
 * base 5, plus fresh snow, minus things that ruin snow surface or the day
 * (rain, warmth, refreeze crust, wind, flat light, deep cold).
 */
export function scoreDay(h: Hourly, date: string): DayScore | null {
  const open = h.time.indexOf(`${date}T${String(SKI_START).padStart(2, '0')}:00`);
  if (open < 0 || open + (SKI_END - SKI_START) > h.time.length) return null;
  const skiIdx = Array.from({ length: SKI_END - SKI_START }, (_, i) => open + i);
  const pick = (a: number[], idx: number[]) => idx.map((i) => a[i]);
  const window = (fromHrsBefore: number, toHrsBefore: number) => {
    const idx: number[] = [];
    for (let i = open - fromHrsBefore; i < open - toHrsBefore; i++) if (i >= 0) idx.push(i);
    return idx;
  };

  const last24 = window(24, 0);
  const prior24to72 = window(72, 24);
  const last48 = window(48, 0);

  const freshSnow = sum(pick(h.snow, last24));
  const olderSnow = sum(pick(h.snow, prior24to72));
  const snowDuringDay = sum(pick(h.snow, skiIdx));
  const rain48 = sum(pick(h.rain, last48));
  const rainDay = sum(pick(h.rain, skiIdx));
  const temps = pick(h.temp, skiIdx);
  const highF = Math.max(...temps);
  const lowF = Math.min(...temps);
  const maxGust = Math.max(...pick(h.gust, skiIdx));
  const avgCloud = sum(pick(h.cloud, skiIdx)) / skiIdx.length;
  const prevMax = Math.max(...pick(h.temp, last48));
  const overnightMin = Math.min(...pick(h.temp, window(14, 0)));

  const factors: Factor[] = [];
  const add = (label: string, delta: number) => {
    if (Math.abs(delta) >= 0.05) factors.push({ label, delta: round1(delta) });
  };

  // Snow: fresh counts most, older storm snow still helps, snowing all day refills.
  const effectiveSnow = freshSnow + 0.4 * olderSnow + 0.6 * snowDuringDay;
  add(`${round1(freshSnow)}" new overnight`, Math.min(4, freshSnow * 0.35));
  add(`${round1(olderSnow)}" in the days before`, Math.min(1.5, olderSnow * 0.12));
  add(`${round1(snowDuringDay)}" falling while you ski`, Math.min(1.5, snowDuringDay * 0.2));

  // New snow on top buries a bad surface, so it softens the crust penalties.
  const buried = Math.max(0.3, 1 - freshSnow / 8);

  // Rain ruins the surface, before or during the day.
  if (rain48 > 0.05) add('Rain in the last 48h (crust/ice)', -Math.min(3, 1 + rain48 * 6) * buried);
  if (rainDay > 0.02) add('Rain during ski hours', -Math.min(3, 1.5 + rainDay * 8));

  // Warmth: heavy wet snow; warm then refrozen = crust.
  if (highF > 38) add(`Warm (${Math.round(highF)}°F) — slush`, -Math.min(2.5, (highF - 38) * 0.25));
  else if (highF > 33 && effectiveSnow > 2) add('Near freezing — heavy new snow', -0.7);
  if (prevMax > 34 && overnightMin < 28 && freshSnow < 3)
    add('Thaw then refreeze — firm morning crust', -1.5 * buried);

  // Cold: great for snow, hard on people.
  if (highF < 0) add(`Bitter cold (${Math.round(highF)}°F)`, -Math.min(2, (0 - highF) * 0.15));
  else if (highF >= 10 && highF <= 28 && effectiveSnow > 1) add('Cold enough to keep it light', 0.4);

  // Wind: lift holds and wind-scoured or wind-loaded snow.
  if (maxGust > 50) add(`Gusts ${Math.round(maxGust)} mph — likely lift holds`, -2.5);
  else if (maxGust > 35) add(`Gusts ${Math.round(maxGust)} mph — wind-affected snow`, -1);

  // Light.
  if (avgCloud < 25) add('Bluebird skies', effectiveSnow > 2 ? 1 : 0.5);
  else if (avgCloud > 85 && snowDuringDay < 0.5) add('Flat light', -0.6);

  // No new snow in 3 days means groomers and hardpack.
  if (effectiveSnow < 0.5 && rain48 <= 0.05) add('No new snow — groomers and packed', -0.8);

  const raw = 5 + sum(factors.map((f) => f.delta));
  const score = round1(Math.max(0, Math.min(10, raw)));

  // Plain-words snow surface.
  const crusty = prevMax > 34 && overnightMin < 28 && freshSnow < 3;
  let snowQuality: string;
  if (rainDay > 0.02) snowQuality = 'Wet and rained-on';
  else if (highF > 38) snowQuality = 'Soft and slushy';
  else if (rain48 > 0.05 && freshSnow < 3) snowQuality = 'Icy crust';
  else if (freshSnow + snowDuringDay < 1 && effectiveSnow >= 2)
    snowQuality = highF <= 32 ? 'Soft packed powder' : 'Soft, a bit heavy';
  else if (effectiveSnow >= 6 && highF <= 28) snowQuality = 'Deep powder';
  else if (effectiveSnow >= 2 && highF <= 28) snowQuality = 'Fresh powder';
  else if (effectiveSnow >= 2) snowQuality = 'Heavy, wet new snow';
  else if (crusty) snowQuality = 'Firm and icy early, softer later';
  else snowQuality = 'Packed and groomed';

  const newSnow = round1(freshSnow + snowDuringDay);
  const says: string[] = [];
  if (freshSnow >= 1 && snowDuringDay >= 1)
    says.push(`${round1(freshSnow)}" overnight and it keeps snowing all day`);
  else if (freshSnow >= 1) says.push(`${round1(freshSnow)}" of new snow overnight`);
  else if (snowDuringDay >= 1) says.push(`Snow arrives during the day (${round1(snowDuringDay)}")`);
  else if (olderSnow >= 3) says.push(`No new snow, but ${round1(olderSnow)}" fell in the last few days`);
  else says.push('No new snow');
  if (maxGust > 50) says.push('Very windy, lifts may close');
  else if (maxGust > 35) says.push('Windy up top');
  if (avgCloud < 25) says.push('Sunny');
  else if (snowDuringDay >= 1) says.push('Low visibility');
  else if (avgCloud > 85) says.push('Overcast, flat light');
  if (highF < 5) says.push(`Very cold (${Math.round(highF)}°F)`);
  else if (highF > 38) says.push(`Warm (${Math.round(highF)}°F)`);
  const summary = says.join('. ') + '.';
  const verdict: DayScore['verdict'] =
    score >= 7 ? 'Prime ski day' : score >= 5.5 ? 'Good day' : score >= 4 ? 'Okay day' : 'Not great';
  return {
    date,
    score,
    rating: ratingFor(score),
    verdict,
    snowQuality,
    summary,
    newSnow,
    freshSnow: round1(freshSnow),
    snowDuringDay: round1(snowDuringDay),
    stormTotal: round1(freshSnow + olderSnow),
    highF: Math.round(highF),
    lowF: Math.round(lowF),
    maxGust: Math.round(maxGust),
    avgCloud: Math.round(avgCloud),
    factors: factors.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
  };
}

/** Scores today and every following day the forecast covers. */
export function scoreForecast(h: Hourly, today: string): DayScore[] {
  const dates = [...new Set(h.time.map((t) => t.slice(0, 10)))].filter((d) => d >= today);
  return dates.map((d) => scoreDay(h, d)).filter((d): d is DayScore => d !== null);
}

export const VERDICT_COLORS: Record<DayScore['verdict'], string> = {
  'Prime ski day': '#1D4ED8',
  'Good day': '#0F766E',
  'Okay day': '#B45309',
  'Not great': '#6B7280',
};
