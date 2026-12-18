// Goa's weather, live: every 15 minutes the game asks Open-Meteo (free, no key; https://open-meteo.com, CC BY 4.0) what
// it is like over Goa right now, and the world follows: how much of the sky is cloud, rain (and the thunder and
// lightning of a storm), the wind that drives the clouds, and the haze when the air is thick. If it cannot be reached,
// the monsoon calendar stands in (rain from June to September).

export interface WeatherNow {
  /** Cloud cover, 0 to 1. */ cloud: number;
  /** Rain now, mm an hour. */ rain: number;
  /** A thunderstorm. */ thunder: boolean;
  /** Wind, metres a second, and the way it blows towards (radians, game x east / z south). */ wind: number; windTo: number;
  /** How far you can see, metres. */ vis: number;
  /** WMO weather code (what Open-Meteo says it is). */ code: number;
  /** Whether this came from the live weather (false: the calendar's guess). */ live: boolean;
}

const URL_NOW = 'https://api.open-meteo.com/v1/forecast?latitude=15.45&longitude=73.95&current=cloud_cover,precipitation,rain,showers,weather_code,wind_speed_10m,wind_direction_10m,visibility&timezone=Asia%2FKolkata';

export class Weather {
  now: WeatherNow;
  /** Called whenever a new reading comes in. */
  onChange: (w: WeatherNow) => void = () => {};
  private flash: HTMLDivElement;

  constructor() {
    const m = new Date().getMonth() + 1, mon = m >= 6 && m <= 9;
    this.now = { cloud: mon ? 0.85 : 0.35, rain: mon ? 2 : 0, thunder: false, wind: mon ? 6 : 3, windTo: Math.PI * 0.75, vis: mon ? 6000 : 14000, code: mon ? 61 : 2, live: false };
    this.flash = document.createElement('div');
    this.flash.style.cssText = 'position:fixed;inset:0;background:#e8f0ff;opacity:0;pointer-events:none;z-index:5;mix-blend-mode:screen';
    document.body.appendChild(this.flash);
  }

  start() { void this.fetch(); setInterval(() => void this.fetch(), 15 * 60 * 1000); }

  private async fetch() {
    try {
      const r = await fetch(URL_NOW); if (!r.ok) return;
      const c = (await r.json()).current;
      const code = c.weather_code ?? 0, rain = Math.max(c.rain ?? 0, c.showers ?? 0, c.precipitation ?? 0);
      const from = (c.wind_direction_10m ?? 0) * Math.PI / 180;   // where it blows from, compass degrees
      this.now = {
        cloud: Math.max(0, Math.min(1, (c.cloud_cover ?? 40) / 100)), rain, thunder: code >= 95,
        wind: (c.wind_speed_10m ?? 10) / 3.6, windTo: Math.atan2(Math.cos(from), -Math.sin(from)),   // towards (the opposite of where it comes from): x east, z south
        vis: c.visibility ?? 15000, code, live: true,
      };
      this.onChange(this.now);
    } catch { /* offline: keep the last reading */ }
  }

  /** Is it raining (by the live reading, or the calendar's guess)? */
  get raining() { return this.now.rain >= 0.1 || (this.now.code >= 51 && this.now.code <= 67) || (this.now.code >= 80 && this.now.code <= 99); }

  /** The lightning's flash over the screen (world/storm.ts makes the strikes, the bolts and the thunder). */
  setFlash(f: number) { this.flash.style.opacity = f > 0.01 ? String(Math.min(0.6, f * 0.6)) : '0'; }
  update(_dt: number) { /* (the storms are world/storm.ts's now) */ }
}

/** Goa's time of day now, in minutes after midnight (India Standard Time, whatever the device's own zone). */
export function goaMinutes(now = new Date()) {
  const utc = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
  return (utc + 330) % 1440;
}
