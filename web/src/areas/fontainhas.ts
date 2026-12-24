// Fontainhas, Panjim's Latin quarter: every house gets a balcão (the raised front porch with built-in seats, two white
// pillars and a little tiled roof) on its street side, a white band under the eaves, and here and there a blue-and-
// white azulejo name plate. By St. Sebastian Chapel stands a white wayside cross. Uncle Agnelo sits out on his balcão:
// talk to him and he sends you looking for one particular azulejo.
import * as THREE from 'three';
import { mergeStepped, room, slicer } from '../world/slice';
import type { Building } from '../world/buildings';
import type { Seg } from '../world/roads';
import { T, type Ground } from '../world/data';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';
import { dressSteps, louvreTexture, litPanes, type KitOut } from './fontainhasKit';
import { windowsLit } from '../world/buildings';
import { STREET_DETAIL, buildStreetDetail, detailHouses, DETAIL_FRONTS, reach } from './streetDetail';
import { buildHighDetail } from './highDetail';
import { CENTRE } from './panjimCentre';

const NAMES = ['Casa Rosa', 'Casa Lourdes', 'Vila Fernandes', 'Casa Azul', 'Casa de Sousa', 'Vila Maria', 'Casa Menezes', 'Casa Pinto', 'Vila Gracia', 'Casa Dias'];
const TARGET = 'Casa Lourdes';
const CELL = 60, SHOW = 130;   // the house kit's squares, and how near they are drawn

export class Fontainhas {
  readonly group = new THREE.Group();
  private uncle = { x: 0, z: 0 };
  private uncleRot = 0;
  /** The house kit, square by square (shown near the child only). */
  readonly kitCells: THREE.Group[] = [];

  /** The kit is built a few milliseconds a frame (in one go it held a frame half a second as you came near the quarter). */
  private steps: Generator<void, void> | null = null;
  /** Still building the kit? */
  get building() { return this.steps !== null; }
  /** Each frame: build a little more of the kit, and show its squares near the child. */
  near(px: number, pz: number) { if (this.steps && room.credit > 0 && this.steps.next().done) this.steps = null; const R = STREET_DETAIL ? reach(SHOW) : SHOW; for (const c of this.kitCells) { const [x, z] = c.userData.at as [number, number]; c.visible = Math.hypot(x - px, z - pz) < R; } }   // (?detail=street: out to the edge of the high view)
  private plates: { name: string; x: number; z: number; wall: string }[] = [];
  task: 'none' | 'seek' | 'done' = 'none';
  private target: { x: number; z: number; wall: string } | null = null;

  constructor(houses: Building[], segs: Seg[], g: Ground, chapel: { x: number; z: number } | null, pilot?: () => Set<Building>) {
    this.group.name = 'fontainhas';
    this.steps = this.build(houses, segs, g, chapel, pilot);
  }

  private *build(houses: Building[], segs: Seg[], g: Ground, chapel: { x: number; z: number } | null, detail?: () => Set<Building>): Generator<void, void> {
    yield; const pilot = detail?.();   // (the houses by the detailed streets: worked out on a frame of its own)
    const due = slicer(3);
    const quarter: Building[] = [];
    for (let i = 0; i < houses.length; i++) { if ((i & 4095) === 4095 && due()) yield; if (houses[i].quarter) quarter.push(houses[i]); }
    const tileTex = (name: string) => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d')!;
      c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, 256, 128);
      c.strokeStyle = '#1f4fa0'; c.lineWidth = 8; c.strokeRect(6, 6, 244, 116);
      c.strokeStyle = '#1f4fa0'; c.lineWidth = 2; for (let x = 32; x < 256; x += 32) { c.beginPath(); c.moveTo(x, 6); c.lineTo(x, 122); c.stroke(); }   // the tile joins
      c.fillStyle = '#1f4fa0'; c.font = 'italic 700 34px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 128, 66);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const colourName = (hex: number) => { const c = new THREE.Color(hex), hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl); const h = hsl.h * 360; return h < 20 || h > 330 ? (hsl.s > 0.5 && hsl.l > 0.55 ? 'pink' : 'red') : h < 65 ? 'yellow' : h < 170 ? 'green' : 'blue'; };
    // every house of the quarter dressed in the house kit (areas/fontainhasKit.ts), and every third one's azulejo name
    // plate beside its front door; Uncle Agnelo sits on a bench by the door nearest the chapel
    // (in squares of CELL metres, each its own mesh, drawn only within SHOW metres of the child: the kit's detail is lost
    // further off, and phones need the triangles)
    const cells = new Map<string, KitOut>();
    // is a spot open ground (no building on it)? the houses near the quarter, by 20 m square
    const near = new Map<string, Building[]>(), key = (x: number, z: number) => Math.floor(x / 20) + ',' + Math.floor(z / 20);
    const q0 = quarter.reduce((m, h) => [Math.min(m[0], h.bb[0]), Math.min(m[1], h.bb[1]), Math.max(m[2], h.bb[2]), Math.max(m[3], h.bb[3])], [1e9, 1e9, -1e9, -1e9]);
    for (let n = 0; n < houses.length; n++) {
      if ((n & 4095) === 4095 && due()) yield;
      const h = houses[n];
      if (h.bb[2] < q0[0] - 20 || h.bb[0] > q0[2] + 20 || h.bb[3] < q0[1] - 20 || h.bb[1] > q0[3] + 20) continue;
      for (let x = Math.floor(h.bb[0] / 20); x <= Math.floor(h.bb[2] / 20); x++) for (let z = Math.floor(h.bb[1] / 20); z <= Math.floor(h.bb[3] / 20); z++) { const k = x + ',' + z; let l = near.get(k); if (!l) near.set(k, l = []); l.push(h); }
    }
    const open = (x: number, z: number) => {
      for (const h of near.get(key(x, z)) ?? []) {
        if (x < h.bb[0] || x > h.bb[2] || z < h.bb[1] || z > h.bb[3]) continue;
        let inside = false; const p = h.p;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
        if (inside) return false;
      }
      return true;
    };
    let k = 0;
    for (let i = 0; i < quarter.length; i++) {
      if (due()) yield;
      const h = quarter[i], ck = Math.floor((h.bb[0] + h.bb[2]) / 2 / CELL) + ',' + Math.floor((h.bb[1] + h.bb[3]) / 2 / CELL);
      let kit = cells.get(ck); if (!kit) cells.set(ck, kit = { solid: [], shutters: [], doors: [] });
      const before = kit.doors.length;
      yield* dressSteps(h, segs, i + 1, kit, (x, z) => g.heightAt(x, z), open, 9, pilot?.has(h) ? DETAIL_FRONTS : 2, due);
      if (kit.doors.length === before) continue;
      const d = kit.doors[before], ux = -d.nz, uz = d.nx;   // along the wall
      if (k % 3 === 0) {
        const name = NAMES[(k / 3) % NAMES.length], wall = quarter[i].wall ?? 0xffffff;
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: tileTex(name) }));
        plate.position.set(d.x + ux * 1.4 + d.nx * 0.1, d.y + 1.7, d.z + uz * 1.4 + d.nz * 0.1); plate.rotation.y = Math.atan2(d.nx, d.nz); this.group.add(plate);
        this.plates.push({ name, x: plate.position.x, z: plate.position.z, wall: colourName(wall) });
      }
      const u = { x: d.x - ux * 1.6 + d.nx * 0.9, z: d.z - uz * 1.6 + d.nz * 0.9 };
      if (chapel && (this.uncle.x === 0 || Math.hypot(u.x - chapel.x, u.z - chapel.z) < Math.hypot(this.uncle.x - chapel.x, this.uncle.z - chapel.z))) { this.uncle = u; this.uncleRot = Math.atan2(d.nx, d.nz); }
      k++;
    }
    const kitMat = litPanes(new THREE.MeshLambertMaterial({ vertexColors: true }), windowsLit), shutMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: louvreTexture(), side: THREE.DoubleSide });
    for (const [ck, kit] of cells) {
      if (due()) yield;   // (each square's own merge is short: the yield is between squares)
      const [cx, cz] = ck.split(',').map(v => (Number(v) + 0.5) * CELL), cell = new THREE.Group(); cell.name = 'house kit'; cell.userData.at = [cx, cz];
      if (kit.solid.length) { const geo = yield* mergeStepped(kit.solid); if (geo) { const m = new THREE.Mesh(geo, kitMat); m.castShadow = m.receiveShadow = true; cell.add(m); } }
      if (kit.shutters.length) { const geo = yield* mergeStepped(kit.shutters); if (geo) { const m = new THREE.Mesh(geo, shutMat); m.receiveShadow = true; cell.add(m); } }
      this.kitCells.push(cell); this.group.add(cell);
    }
    const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    // the uncle: white shirt, grey trousers, a hat, sitting
    if (this.uncle.x) {
      const o = new THREE.Group(), y = g.heightAt(this.uncle.x, this.uncle.z);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 1.0, 8), mat(0xf4f4f0)); body.position.y = 0.9; o.add(body);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.6), mat(0x6a6a72)); legs.position.set(0, 0.4, 0.3); o.add(legs);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0xa06a48)); head.position.y = 1.65; o.add(head);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), mat(0xd8c890)); hat.position.y = 1.9; o.add(hat);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.22, 10), mat(0xd8c890)); top.position.y = 2.0; o.add(top);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.5), mat(0x6a4428)); bench.position.set(0, 0.5, 0.1); o.add(bench);
      for (const sx of [-0.8, 0.8]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.45), mat(0x4a2e1c)); lg.position.set(sx, 0.25, 0.1); o.add(lg); }
      o.rotation.y = this.uncleRot;
      o.position.set(this.uncle.x, y, this.uncle.z); o.traverse(m => { m.castShadow = true; }); this.group.add(o);
    }
    // the wayside cross by the chapel: a white cross on a stepped pedestal
    if (chapel) {
      const x = chapel.x + 14, z = chapel.z + 6;
      const o = new THREE.Group(), w2 = mat(0xfaf8f2);
      for (const [s, hh, y0] of [[3, 0.5, 0.25], [2.2, 0.5, 0.75], [1.2, 1.6, 1.8]] as [number, number, number][]) { const m = new THREE.Mesh(new THREE.BoxGeometry(s, hh, s), w2); m.position.y = y0; o.add(m); }
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 0.35), w2); up.position.y = 4.2; o.add(up);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 0.35), w2); bar.position.y = 4.9; o.add(bar);
      o.position.set(x, g.heightAt(x, z), z); o.traverse(m => { m.castShadow = true; }); this.group.add(o);
    }
    const tgt = this.plates.find(q => q.name === TARGET) ?? this.plates[0];
    this.target = tgt ? { x: tgt.x, z: tgt.z, wall: tgt.wall } : null;
  }

  /** Is the child by Uncle Agnelo? */
  nearUncle(x: number, z: number) { return this.uncle.x !== 0 && Math.hypot(this.uncle.x - x, this.uncle.z - z) < 6; }

  /** Talk to the uncle: he sets the azulejo task, or asks how it is going. */
  talk(): string {
    if (this.task === 'none' && this.target) {
      this.task = 'seek';
      return `Uncle Agnelo, on his balcão: "Bom dia, bhurgea! You know, my sister lived in ${TARGET}. A ${this.target.wall} house, blue azulejo by the door, not far from here only. Go find it and tell me it is still standing, no?"`;
    }
    if (this.task === 'seek') return `Uncle Agnelo: "${TARGET}, patrao. A ${this.target!.wall} house with the name in blue tiles. Look at every door, slowly, slowly."`;
    return 'Uncle Agnelo: "Obrigado, patrao! You made an old man happy. Sit, sit, take some bebinca."';
  }

  /** While looking: has the child found the plate? Returns the line to show. */
  update(x: number, z: number): string | null {
    if (this.task !== 'seek' || !this.target) return null;
    if (Math.hypot(this.target.x - x, this.target.z - z) < 5) { this.task = 'done'; return `${TARGET}! The blue tiles are a bit faded, but there it is. Go and tell Uncle Agnelo.`; }
    return null;
  }

  /** For the minimap: the uncle's spot. */
  get uncleAt() { return this.uncle; }
}

/** Load Fontainhas: balcões, azulejos, the wayside cross, and Uncle Agnelo with his task. */
export function build(ctx: AreaContext): AreaInstance {
  const seb = ctx.d.lm.find(l => l.name === 'sebastian');
  const chapel = seb ? { x: seb.at[0][0] * T, z: seb.at[0][1] * T } : null;
  const f = new Fontainhas(ctx.houses, ctx.segs, ctx.g, chapel, STREET_DETAIL ? () => detailHouses(ctx.d, ctx.houses) : undefined);
  const street = STREET_DETAIL ? buildStreetDetail(ctx.d, ctx.g, ctx.houses, ctx.free) : null;   // the close-up detail on the quarter's streets (?detail=street)
  if (street) f.group.add(street.group);
  // and what the high view sees of every house round here: roofs, ledges, shade, yards (the houses nearer Panjim's centre are its)
  const fx = 9266, fz = 7300, outside = (x: number, z: number) => Math.hypot(x - CENTRE.x, z - CENTRE.z) > CENTRE.R;
  const high = STREET_DETAIL ? buildHighDetail(ctx.d, ctx.g, ctx.houses, ctx.free, h => { const x = (h.bb[0] + h.bb[2]) / 2, z = (h.bb[1] + h.bb[3]) / 2; return !!h.quarter || (Math.hypot(x - fx, z - fz) < 260 && outside(x, z)); }, 61, { x: fx, z: fz, R: 240, keep: outside }) : null;
  if (high) f.group.add(high.group);
  const here = chapel ?? f.uncleAt, at = (dx: number, dz: number) => ({ x: here.x + dx, z: here.z + dz });
  // the people of Fontainhas
  const cast: Cast[] = [
    { name: 'Dona Filomena Sequeira', job: 'azulejo painter', outfit: 'frock', top: 0x2a5fb0, bottom: 0x2a5fb0, hair: 'grey', skin: 0, prop: 'bag', old: true, hint: 'precise', workAt: at(40, -30),
      lines: ['Every tile by hand, filho. Cobalt blue, the way my mother taught me.', 'Bring me your house name, I will paint it. Six weeks only.', 'The machine tiles from Bombay have no soul, I tell you.'] },
    { name: 'Ramesh', job: 'waiter at a Fontainhas café', outfit: 'shirt', top: 0xf6f4ee, bottom: 0x2b2b33, hair: 'black', skin: 2, prop: 'none', hint: 'chatty', workAt: at(-50, 20),
      lines: ['Table for one, sir? Ha ha, just joking, bhurgea.', 'Our prawn curry rice is famous, all the tourists come for it.', 'You know the lane with the blue door? My cousin lives there.'] },
    { name: 'Senhor Mascarenhas', job: 'retired, speaks Portuguese', outfit: 'shirt', top: 0xf6edd2, bottom: 0x6a6a72, hair: 'straw', skin: 0, prop: 'cane', old: true, hint: 'vague', workAt: at(10, 40),
      lines: ['Bom dia! Como está? ...Ah, you do not speak Portuguese. Pity, pity.', 'In 1961 I was twenty-two. Everything changed overnight.', 'This street had gas lamps once. Beautiful.'] },
    { name: 'Tanya', job: 'photographer', outfit: 'tee', top: 0xf2c230, bottom: 0x2b2b33, hair: 'long', skin: 1, prop: 'camera', hint: 'precise', workAt: at(-20, -50),
      lines: ['Stand still, the light on this wall is perfect!', 'Fontainhas at 5 pm is the best. Golden, everything golden.', 'I have ten thousand photos of these houses and I am still not done.'] },
  ];
  return {
    group: f.group, cast,
    update: (_dt, _t, px, pz) => { f.near(px, pz); street?.near(px, pz, !f.building); high?.near(px, pz, !f.building); },   // (the street detail waits for the kit to finish building: one at a time)
    talk: (px, pz) => (f.nearUncle(px, pz) ? f.talk() : null),
    tick: (px, pz) => { const m = f.update(px, pz); return m ? { msg: m, pts: 40 } : null; },
  };
}
