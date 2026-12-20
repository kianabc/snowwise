import { Resort } from './resorts';

/** Hourly weather at mid-mountain, imperial units. */
export type Hourly = {
  time: string[]; // local ISO, e.g. 2026-12-20T09:00
  temp: number[]; // °F
  snow: number[]; // inches of snowfall in the hour
  rain: number[]; // inches of rain in the hour
  gust: number[]; // mph
  cloud: number[]; // %
};

export const PAST_DAYS = 3;
export const FORECAST_DAYS = 7;

/** One request for every resort; Open-Meteo rate-limits a burst of separate calls. */
export async function fetchHourlyAll(resorts: Resort[]): Promise<Hourly[]> {
  const params = new URLSearchParams({
    latitude: resorts.map((r) => r.lat).join(','),
    longitude: resorts.map((r) => r.lon).join(','),
    elevation: resorts.map((r) => r.elevationM).join(','),
    hourly: 'temperature_2m,snowfall,rain,wind_gusts_10m,cloud_cover',
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
    timezone: 'auto',
    temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph',
    precipitation_unit: 'inch',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(`Forecast request failed (${res.status})`);
  const j = await res.json();
  const list: any[] = Array.isArray(j) ? j : [j];
  const num = (a: (number | null)[]) => a.map((v) => v ?? 0);
  return list.map(({ hourly: h }) => ({
    time: h.time,
    temp: num(h.temperature_2m),
    snow: num(h.snowfall),
    rain: num(h.rain),
    gust: num(h.wind_gusts_10m),
    cloud: num(h.cloud_cover),
  }));
}
