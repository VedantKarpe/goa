// Goa's weather by its seasons, worked out on the device with no network call: the same for every player at the same
// hour, changing every three hours. The monsoon (June to September) is cloudy and wet in spells, with thunder in its
// heavy bursts and most at its start and end; October brings the last showers and evening storms; the cool months
// (December to February) are clear with misty mornings; spring (March to May) is hazy, May's evening storms coming
// from world/storm.ts. The wind is the south-west monsoon wind in the rains, the sea breeze or the land breeze otherwise.

export interface WeatherNow {
  /** Cloud cover, 0 to 1. */ cloud: number;
  /** Rain now, mm an hour. */ rain: number;
  /** A thunderstorm. */ thunder: boolean;
  /** Wind, metres a second, and the way it blows towards (radians, game x east / z south). */ wind: number; windTo: number;
  /** How far you can see, metres. */ vis: number;
}

/** Where a wind from compass bearing `deg` blows towards, in the game's angle (x east, z south). */
const towards = (deg: number) => { const f = deg * Math.PI / 180; return Math.atan2(Math.cos(f), -Math.sin(f)); };
/** A number from 0 to 1, the same for everyone for the same inputs. */
const roll = (a: number, b: number) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/** The season's weather at a moment, by Goa's date and hour (India Standard Time, whatever the device's own zone). */
export function seasonal(now = new Date()): WeatherNow {
  const g = new Date(now.getTime() + 330 * 60000), m = g.getUTCMonth() + 1, hr = g.getUTCHours();
  const dayN = Math.floor(g.getTime() / 86400000), block = Math.floor(hr / 3), r = (k: number) => roll(dayN * 8 + block, k);
  const day = r(1) * 0.5 + roll(dayN, 2) * 0.5;   // how wet or clear this day is, eased through its spells
  if (m >= 6 && m <= 9) {   // the monsoon: wet spells and breaks
    const edge = m === 6 || m === 9, wet = r(3) < (m === 7 ? 0.7 : 0.55);
    const rain = wet ? 1.5 + day * (m === 7 ? 14 : 9) : 0;
    return { cloud: 0.78 + 0.2 * day, rain, thunder: rain > 6 && r(4) < (edge ? 0.5 : 0.2), wind: 5 + 4 * r(5), windTo: towards(240 + 20 * r(6)), vis: wet ? 4000 + 3000 * (1 - day) : 9000 };
  }
  const sea = hr >= 12 && hr < 19, breeze = sea ? towards(285 + 20 * r(6)) : towards(60 + 30 * r(6)), wind = sea ? 4 + 2 * r(5) : 1.5 + 1.5 * r(5);
  if (m === 10 || m === 11) {   // after the monsoon: the last showers, storms on October evenings
    const wet = r(3) < (m === 10 ? 0.25 : 0.07), rain = wet ? 1 + 5 * day : 0;
    return { cloud: (m === 10 ? 0.45 : 0.3) + 0.3 * day + (wet ? 0.25 : 0), rain, thunder: wet && m === 10 && hr >= 15 && r(4) < 0.45, wind, windTo: breeze, vis: 12000 };
  }
  const misty = hr >= 5 && hr < 9;
  if (m === 12 || m <= 2) return { cloud: 0.08 + 0.2 * day, rain: 0, thunder: false, wind, windTo: breeze, vis: misty ? 4500 + 3000 * day : 15000 };   // the cool, clear months
  return { cloud: 0.2 + 0.25 * day, rain: 0, thunder: false, wind, windTo: breeze, vis: misty ? 7000 : 9000 + 2000 * day };   // spring's haze
}

export class Weather {
  now: WeatherNow;
  /** Called whenever the season's weather turns. */
  onChange: (w: WeatherNow) => void = () => {};
  private flash: HTMLDivElement;

  constructor() {
    this.now = seasonal();
    this.flash = document.createElement('div');
    this.flash.style.cssText = 'position:fixed;inset:0;background:#e8f0ff;opacity:0;pointer-events:none;z-index:5;mix-blend-mode:screen';
    document.body.appendChild(this.flash);
  }

  /** Looks again every minute (the weather itself turns every three hours). No network. */
  start() { setInterval(() => { const w = seasonal(), o = this.now; if (w.rain !== o.rain || w.cloud !== o.cloud || w.vis !== o.vis || w.windTo !== o.windTo) { this.now = w; this.onChange(w); } }, 60000); }

  /** Is it raining (by the season)? */
  get raining() { return this.now.rain >= 0.1; }

  /** The lightning's flash over the screen (world/storm.ts makes the strikes, the bolts and the thunder). */
  setFlash(f: number) { this.flash.style.opacity = f > 0.01 ? String(Math.min(0.6, f * 0.6)) : '0'; }
  update(_dt: number) { /* (the storms are world/storm.ts's now) */ }
}

/** Goa's time of day now, in minutes after midnight (India Standard Time, whatever the device's own zone). */
export function goaMinutes(now = new Date()) {
  const utc = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
  return (utc + 330) % 1440;
}
