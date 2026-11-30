// Interactive 3D house concept viewer (Three.js). 1 unit = 1 foot.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { dimText, type Layout, type PlacedRoom, type Rect } from '@ghartrack/core';

type XF = (v: number) => number;
export interface ViewMode { floor: 'all' | number; walls: 'cut' | 'full' }

const FLOOR_H = 10;
const COLORS: Record<string, number> = {
  living: 0xece9e4, dining: 0xe9e5df, kitchen: 0xe3e7ee, pooja: 0xf3e2c3, bath: 0xd8e6f6, bedroom: 0xdfe1f3,
  lounge: 0xece9e4, study: 0xdcebdf, store: 0xe4e4e7, utility: 0xe4e4e7, stairs: 0xd4d4d8, lobby: 0xf0efed, balcony: 0xe8e1d6,
};

export class HouseScene {
  container: HTMLElement;
  onSelect?: (r: PlacedRoom) => void;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  house: THREE.Group;
  pickables: THREE.Mesh[];
  highlight: Set<string>;
  mode: ViewMode;
  raycaster: THREE.Raycaster;
  pointer: THREE.Vector2;
  layout: Layout | null = null;
  private _down: [number, number] | null;
  private _ft?: ReturnType<typeof setTimeout>;
  private _raf = 0;
  private _ro: ResizeObserver;
  private _disposed = false;

  constructor(container: HTMLElement, { onSelect }: { onSelect?: (r: PlacedRoom) => void } = {}) {
    this.container = container;
    this.onSelect = onSelect;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4f4f5);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.5, 2000);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 15;
    this.controls.maxDistance = 220;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f6a, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(40, 80, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 250 });
    this.scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0xe7e7e3 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.house = new THREE.Group();
    this.scene.add(this.house);
    this.pickables = [];
    this.highlight = new Set();
    this.mode = { floor: 'all', walls: 'cut' };
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._down = null;
    this.renderer.domElement.addEventListener('pointerdown', (e: PointerEvent) => (this._down = [e.clientX, e.clientY]));
    this.renderer.domElement.addEventListener('pointerup', (e: PointerEvent) => this._click(e));
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.resize();
    const loop = (t: number) => {
      if (this._disposed) return;
      this.controls.update();
      this._pulse(t);
      this.renderer.render(this.scene, this.camera);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  resize() {
    const w = this.container.clientWidth || 300, h = this.container.clientHeight || 300;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._ro.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  _click(e: PointerEvent) {
    if (!this._down || Math.hypot(e.clientX - this._down[0], e.clientY - this._down[1]) > 6) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    if (hit && this.onSelect) this.onSelect(hit.object.userData.room as PlacedRoom);
  }

  _pulse(t: number) {
    for (const m of this.pickables) {
      const on = this.highlight.has(m.userData.room.id);
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(on ? 0x2563eb : 0x000000);
      mat.emissiveIntensity = on ? 0.35 + 0.25 * Math.sin(t / 220) : 0;
    }
  }

  flash(ids: string[], ms = 4000) {
    ids.forEach((id) => this.highlight.add(id));
    clearTimeout(this._ft);
    this._ft = setTimeout(() => this.highlight.clear(), ms);
  }

  select(id: string | null) { this.highlight.clear(); if (id) this.highlight.add(id); }

  setMode(mode: Partial<ViewMode>) { Object.assign(this.mode, mode); if (this.layout) this.build(this.layout, false); }

  resetView(top = false) {
    if (!this.layout) return;
    const { w, d } = this.layout.plot;
    const s = Math.max(w, d);
    const ty = this.mode.floor === 'all' ? (this.layout.floors.length * FLOOR_H) / 2 : 0;
    this.controls.target.set(0, ty * 0.6, 0);
    if (top) this.camera.position.set(0.01, s * 1.9, 0.01);
    else this.camera.position.set(s * 0.95, s * 1.05, s * 1.25);
    this.controls.update();
  }

  build(layout: Layout, resetCam = true) {
    this.layout = layout;
    const g = this.house;
    g.clear();
    this.pickables = [];
    const { plot } = layout;
    const X: XF = (x) => x - plot.w / 2;
    const Z: XF = (y) => plot.d / 2 - y; // front (road) = +Z
    const mat = (c: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
    const box = (w: number, h: number, d: number, c: number | THREE.Material, x: number, y: number, z: number, o?: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'number' ? mat(c, o) : c);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };

    // plot base, road and compound wall
    box(plot.w, 0.3, plot.d, 0xcbbd9f, 0, 0.15, 0);
    box(plot.w + 20, 0.1, 10, 0x5d6468, 0, 0.05, plot.d / 2 + 6);
    for (let i = -plot.w / 2 - 8; i < plot.w / 2 + 10; i += 6) box(2.5, 0.12, 0.3, 0xffffff, i, 0.12, plot.d / 2 + 6);
    const cw = 0xe6dfd2;
    box(plot.w, 3, 0.5, cw, 0, 1.5, -plot.d / 2);
    box(0.5, 3, plot.d, cw, -plot.w / 2, 1.5, 0);
    box(0.5, 3, plot.d, cw, plot.w / 2, 1.5, 0);
    const gate = 8;
    const fl = (plot.w - gate) / 2;
    box(fl - 2, 3, 0.5, cw, -plot.w / 2 + (fl - 2) / 2, 1.5, plot.d / 2);
    box(fl + 2, 3, 0.5, cw, plot.w / 2 - (fl + 2) / 2, 1.5, plot.d / 2);
    box(gate, 4, 0.2, mat(0x3c3c3c, { metalness: 0.6 }), -plot.w / 2 + fl - 2 + gate / 2, 2, plot.d / 2 + 0.2);

    // outdoor
    for (const o of layout.outdoor) {
      const cx = X(o.x + o.w / 2), cz = Z(o.y + o.d / 2);
      if (o.type === 'garden') {
        const lawn = box(o.w, 0.2, o.d, 0x7fb85e, cx, 0.35, cz);
        lawn.userData.room = o; this.pickables.push(lawn as THREE.Mesh);
        const n = Math.max(1, Math.floor(o.w / 7));
        for (let i = 0; i < n; i++) this._tree(g, X(o.x + (i + 0.5) * (o.w / n)), Z(o.y + o.d * 0.45));
      } else if (o.type === 'parking') {
        const pad = box(o.w, 0.2, o.d, 0xb7b2a8, cx, 0.35, cz);
        pad.userData.room = o; this.pickables.push(pad);
        this._car(g, cx, cz);
      }
    }
    // entrance path
    const fp = layout.footprint;
    box(4, 0.22, fp.y, 0xd9cdb3, X(fp.x + fp.w * 0.15), 0.36, Z(fp.y / 2));

    const floorsToShow = this.mode.floor === 'all' ? layout.floors.map((f) => f.index) : [Number(this.mode.floor)];
    const top = Math.max(...floorsToShow);
    for (const f of layout.floors) {
      if (!floorsToShow.includes(f.index)) continue;
      const y0 = this.mode.floor === 'all' ? f.index * FLOOR_H + 0.3 : 0.3;
      const isTop = f.index === top;
      const wallH = this.mode.walls === 'full' ? 9 : isTop ? 3.2 : 9;
      // slab
      box(fp.w + 0.6, 0.5, fp.d + 0.6, 0xd7d2c8, X(fp.x + fp.w / 2), y0 + 0.25, Z(fp.y + fp.d / 2));
      for (const r of f.rooms) {
        const cx = X(r.x + r.w / 2), cz = Z(r.y + r.d / 2);
        const fm = box(r.w - 0.15, 0.12, r.d - 0.15, COLORS[r.type] || 0xeeeeee, cx, y0 + 0.56, cz);
        fm.userData.room = r; this.pickables.push(fm);
        if (r.type === 'balcony') {
          box(r.w, 0.5, r.d, 0xd7d2c8, cx, y0 + 0.25, cz);
          this._railing(g, r, X, Z, y0 + 0.6);
          this._plant(g, X(r.x + 1), y0 + 0.6, Z(r.y + r.d / 2));
          this._plant(g, X(r.x + r.w - 1), y0 + 0.6, Z(r.y + r.d / 2));
        } else {
          this._walls(g, r, X, Z, y0 + 0.6, wallH, fp);
          this._furnish(g, r, X, Z, y0 + 0.62);
        }
        if (isTop || this.mode.floor !== 'all') this._label(g, r, cx, y0 + wallH + 2.2, cz);
      }
    }
    if (resetCam) this.resetView();
  }

  _walls(g: THREE.Group, r: PlacedRoom, X: XF, Z: XF, y: number, h: number, fp: Rect) {
    const t = 0.35;
    const ext = 0xf4efe6, int = 0xfbf8f2;
    const onB = (v: number, edge: number) => Math.abs(v - edge) < 0.3;
    const edges = [
      { x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y, ext: onB(r.y, fp.y) },
      { x1: r.x, y1: r.y + r.d, x2: r.x + r.w, y2: r.y + r.d, ext: onB(r.y + r.d, fp.y + fp.d) },
      { x1: r.x, y1: r.y, x2: r.x, y2: r.y + r.d, ext: onB(r.x, fp.x) },
      { x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.d, ext: onB(r.x + r.w, fp.x + fp.w) },
    ];
    for (const e of edges) {
      if (r.open && !e.ext) continue; // open-plan: no interior partitions
      const horiz = e.y1 === e.y2;
      const len = horiz ? e.x2 - e.x1 : e.y2 - e.y1;
      const cx = X((e.x1 + e.x2) / 2), cz = Z((e.y1 + e.y2) / 2);
      const m = new THREE.MeshStandardMaterial({ color: e.ext ? ext : int, roughness: 0.9 });
      // door / window opening in the middle of the wall
      const gap = Math.min(e.ext ? 4 : 3, len * 0.4);
      const seg = (len - gap) / 2;
      const winH = e.ext && h > 6 ? 3.5 : 0; // window: lower + upper parts
      for (const s of [-1, 1]) {
        const off = s * (gap / 2 + seg / 2);
        const geo = horiz ? new THREE.BoxGeometry(seg, h, t) : new THREE.BoxGeometry(t, h, seg);
        const w = new THREE.Mesh(geo, m);
        w.position.set(cx + (horiz ? off : 0), y + h / 2, cz + (horiz ? 0 : -off));
        w.castShadow = true; w.receiveShadow = true; g.add(w);
      }
      if (e.ext && h > 6) {
        // sill below and lintel above the window
        for (const [hh, yy] of [[3, y + 1.5], [h - 3 - winH, y + 3 + winH + (h - 3 - winH) / 2]]) {
          if (hh <= 0) continue;
          const geo = horiz ? new THREE.BoxGeometry(gap, hh, t) : new THREE.BoxGeometry(t, hh, gap);
          const w = new THREE.Mesh(geo, m); w.position.set(cx, yy, cz); w.castShadow = true; g.add(w);
        }
        const glass = new THREE.Mesh(horiz ? new THREE.BoxGeometry(gap, winH, 0.1) : new THREE.BoxGeometry(0.1, winH, gap),
          new THREE.MeshStandardMaterial({ color: 0x9fc7dd, transparent: true, opacity: 0.55, metalness: 0.3, roughness: 0.1 }));
        glass.position.set(cx, y + 3 + winH / 2, cz); g.add(glass);
      } else if (!e.ext && h > 6) {
        const geo = horiz ? new THREE.BoxGeometry(gap, h - 7, t) : new THREE.BoxGeometry(t, h - 7, gap);
        const w = new THREE.Mesh(geo, m); w.position.set(cx, y + 7 + (h - 7) / 2, cz); g.add(w);
      }
    }
  }

  _railing(g: THREE.Group, r: PlacedRoom, X: XF, Z: XF, y: number) {
    const m = new THREE.MeshStandardMaterial({ color: 0x5a5148, metalness: 0.4 });
    const add = (w: number, d: number, x: number, z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), m); b.position.set(x, y + 1.5, z); g.add(b); };
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe0ee, transparent: true, opacity: 0.35 });
    const cx = X(r.x + r.w / 2), cz = Z(r.y + r.d / 2);
    const s = r.side;
    const panes: [number, number, number, number][] = [];
    if (s === 'front') panes.push([r.w, 0.1, cx, Z(r.y)]);
    if (s === 'back') panes.push([r.w, 0.1, cx, Z(r.y + r.d)]);
    if (s === 'left') panes.push([0.1, r.d, X(r.x), cz]);
    if (s === 'right') panes.push([0.1, r.d, X(r.x + r.w), cz]);
    if (s === 'front' || s === 'back') { panes.push([0.1, r.d, X(r.x), cz]); panes.push([0.1, r.d, X(r.x + r.w), cz]); }
    else { panes.push([r.w, 0.1, cx, Z(r.y)]); panes.push([r.w, 0.1, cx, Z(r.y + r.d)]); }
    for (const [w, d, x, z] of panes) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), glass); p.position.set(x, y + 1.5, z); g.add(p);
      const top = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.25), 0.2, Math.max(d, 0.25)), m); top.position.set(x, y + 3, z); g.add(top);
    }
    void add;
  }

  _tree(g: THREE.Group, x: number, z: number) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3), new THREE.MeshStandardMaterial({ color: 0x7a5533 }));
    trunk.position.set(x, 1.8, z); trunk.castShadow = true; g.add(trunk);
    const top = new THREE.Mesh(new THREE.SphereGeometry(2, 14, 10), new THREE.MeshStandardMaterial({ color: 0x4f9a45, roughness: 1 }));
    top.position.set(x, 4.5, z); top.castShadow = true; g.add(top);
  }

  _plant(g: THREE.Group, x: number, y: number, z: number) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.9), new THREE.MeshStandardMaterial({ color: 0xb5643c }));
    pot.position.set(x, y + 0.45, z); g.add(pot);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4f9a45 }));
    leaf.position.set(x, y + 1.5, z); g.add(leaf);
  }

  _car(g: THREE.Group, x: number, z: number) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.8, 12), new THREE.MeshStandardMaterial({ color: 0xb8322a, metalness: 0.4, roughness: 0.4 }));
    body.position.set(x, 1.5, z); body.castShadow = true; g.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(5, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x2b3740, metalness: 0.5, roughness: 0.2 }));
    cab.position.set(x, 3.1, z - 0.5); g.add(cab);
    for (const [dx, dz] of [[-2.7, 3.5], [2.7, 3.5], [-2.7, -3.5], [2.7, -3.5]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.6, 14), new THREE.MeshStandardMaterial({ color: 0x1b1b1b }));
      w.rotation.z = Math.PI / 2; w.position.set(x + dx, 1, z + dz); g.add(w);
    }
  }

  _furnish(g: THREE.Group, r: PlacedRoom, X: XF, Z: XF, y: number) {
    const m = (c: number, o?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
    const put = (w: number, h: number, d: number, c: number, fx: number, fz: number, yy = 0, o?: THREE.MeshStandardMaterialParameters) => {
      // fx, fz are fractions inside the room (0..1), fz=0 is the front edge
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m(c, o));
      b.position.set(X(r.x + r.w * fx), y + yy + h / 2, Z(r.y + r.d * fz)); b.castShadow = true; g.add(b); return b;
    };
    const minD = Math.min(r.w, r.d);
    switch (r.type) {
      case 'bedroom': {
        if (minD < 7) break;
        const bw = r.master ? 6 : 5, bl = 6.5;
        put(bw, 1.6, bl, 0xf7f3ea, 0.45, 1 - (bl / 2 + 0.4) / r.d);
        put(bw + 0.3, 3.2, 0.4, 0x8a5a3b, 0.45, 1 - 0.25 / r.d);
        put(bw - 1, 0.6, 1.2, 0xffffff, 0.45, 1 - 1.3 / r.d, 1.6);
        put(bw, 0.3, bl * 0.5, r.master ? 0x7a5fc0 : 0x4a8fc0, 0.45, 1 - (bl * 0.7) / r.d, 1.6);
        if (r.w > 9) put(2, 7, Math.min(5, r.d * 0.4), 0xa07850, 1 - 1.2 / r.w, 0.3);
        break;
      }
      case 'living': case 'lounge': {
        if (minD < 7) break;
        put(Math.min(7, r.w * 0.6), 2.4, 2.8, 0x6d8fa6, 0.5, 0.78);
        put(3.5, 1.3, 2, 0x9b7653, 0.5, 0.5);
        put(Math.min(6, r.w * 0.5), 1.8, 1.3, 0x4e4038, 0.5, 0.1);
        put(3.6, 2.2, 0.2, 0x111111, 0.5, 0.1, 1.8);
        break;
      }
      case 'kitchen': {
        put(r.w - 0.6, 3, 2, 0x8f8f8f, 0.5, 1 - 1.2 / r.d);
        put(r.w - 0.6, 0.15, 2.1, 0x2b2b2b, 0.5, 1 - 1.2 / r.d, 3);
        if (r.d > 7) put(2, 3, r.d * 0.55, 0x8f8f8f, 1 - 1.2 / r.w, 0.55);
        put(2.2, 6, 2.2, 0xdedede, 0.12, 1 - 1.4 / r.d, 0, { metalness: 0.4 });
        break;
      }
      case 'dining': {
        if (minD < 5) break;
        put(4.5, 2.5, 3, 0x8b5e3c, 0.5, 0.5);
        for (const [fx, fz] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) put(1.4, 1.5, 1.4, 0x6b4a2f, fx, fz);
        break;
      }
      case 'pooja': {
        put(Math.min(3, r.w * 0.6), 2.5, 1.5, 0xd9a441, 0.5, 1 - 1 / r.d);
        put(1.2, 1.6, 0.8, 0xffb300, 0.5, 1 - 1 / r.d, 2.5, { emissive: 0xff8c00, emissiveIntensity: 0.6 });
        break;
      }
      case 'bath': {
        put(1.5, 1.4, 2.2, 0xffffff, 0.3, 1 - 1.3 / r.d);
        put(1.8, 0.5, 1.2, 0xffffff, 0.75, 0.15, 2.4);
        break;
      }
      case 'study': {
        put(4, 2.5, 2, 0x8b6a4c, 0.5, 1 - 1.2 / r.d);
        put(1.5, 1.6, 1.5, 0x333333, 0.5, 1 - 3 / r.d);
        break;
      }
      case 'stairs': {
        const steps = 14;
        const run = (r.d - 1) / steps;
        for (let i = 0; i < steps; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.6, (i + 1) * 0.7, run), m(0xb9ad9b));
          b.position.set(X(r.x + r.w / 2), y + ((i + 1) * 0.7) / 2, Z(r.y + 0.5 + run * (i + 0.5)));
          b.castShadow = true; g.add(b);
        }
        break;
      }
      default: break;
    }
  }

  _label(g: THREE.Group, r: PlacedRoom, x: number, y: number, z: number) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    const rr = 28;
    ctx.beginPath(); ctx.roundRect(8, 8, 496, 144, rr); ctx.fill();
    ctx.fillStyle = '#18181b'; ctx.font = '600 50px "Inter Tight Variable", system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(r.name, 256, 72);
    ctx.fillStyle = '#71717a'; ctx.font = '38px "JetBrains Mono Variable", monospace';
    ctx.fillText(r.type === 'garden' ? '' : dimText(r), 256, 126);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    const scale = Math.max(4.5, Math.min(7, Math.min(r.w, r.d) * 0.9));
    s.scale.set(scale, scale * 0.31, 1);
    s.position.set(x, y, z);
    s.renderOrder = 10;
    g.add(s);
  }

  snapshot() { return this.renderer.domElement.toDataURL('image/jpeg', 0.8); }
}
