// PROTOTYPE, throwaway: simple pictures for the sample files, drawn here. Nobody and nothing real is in them.

const SIZES = [[960, 640], [960, 640], [720, 720], [960, 540], [600, 900]] as const;

/** A scene, always the same for the same numbers. */
export function drawScene(scene: number, seed: number, type: string): Promise<Blob> {
  const [width, height] = SIZES[(seed * 7) % SIZES.length]!;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas');
  let state = seed * 2654435761 + 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  for (let i = 0; i < 5; i++) random();
  (SCENES[scene] ?? field)({ c: context, w: width, h: height, random, hue: Math.floor(random() * 360) });
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), type, 0.85),
  );
}

interface Scene {
  readonly c: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  readonly random: () => number;
  readonly hue: number;
}

function backdrop({ c, w, h }: Scene, from: string, to: string): void {
  const gradient = c.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
}

function disc(c: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string): void {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

/** A meadow with flowers. */
function field(scene: Scene): void {
  const { c, w, h, random, hue } = scene;
  backdrop(scene, `hsl(${hue} 60% 88%)`, 'hsl(95 45% 62%)');
  for (let i = 0; i < 90; i++) {
    const y = h * (0.45 + random() * 0.55);
    const size = ((y / h) ** 3) * 26;
    const x = random() * w;
    for (let petal = 0; petal < 5; petal++) {
      disc(c, x + Math.cos(petal * 1.26) * size, y + Math.sin(petal * 1.26) * size, size * 0.6, `hsl(${(hue + random() * 50) % 360} 75% 70%)`);
    }
    disc(c, x, y, size * 0.5, 'hsl(48 90% 60%)');
  }
}

function hills(scene: Scene): void {
  const { c, w, h, random, hue } = scene;
  backdrop(scene, `hsl(${hue} 55% 55%)`, `hsl(${(hue + 40) % 360} 80% 84%)`);
  disc(c, w * (0.2 + random() * 0.6), h * 0.32, h * 0.09, 'hsl(45 95% 88%)');
  for (let ridge = 0; ridge < 4; ridge++) {
    const base = h * (0.45 + ridge * 0.14);
    const phase = random() * 6;
    c.fillStyle = `hsl(${(hue + 90) % 360} ${20 + ridge * 6}% ${58 - ridge * 11}%)`;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) c.lineTo(x, base + Math.sin(x / (110 + ridge * 25) + phase) * h * 0.06);
    c.lineTo(w, h);
    c.fill();
  }
}

function bottle(scene: Scene): void {
  const { c, w, h, hue } = scene;
  backdrop(scene, 'hsl(35 25% 94%)', 'hsl(32 22% 80%)');
  const size = h * 0.3;
  c.fillStyle = 'rgb(0 0 0 / 0.14)';
  c.beginPath();
  c.ellipse(w / 2, h * 0.87, size * 0.75, size * 0.12, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = `hsl(${hue} 42% 34%)`;
  c.beginPath();
  c.roundRect(w / 2 - size * 0.38, h * 0.36, size * 0.76, h * 0.5, size * 0.14);
  c.roundRect(w / 2 - size * 0.13, h * 0.14, size * 0.26, h * 0.28, size * 0.06);
  c.fill();
  c.fillStyle = 'hsl(42 40% 92%)';
  c.fillRect(w / 2 - size * 0.38, h * 0.52, size * 0.76, h * 0.2);
  c.fillStyle = `hsl(${hue} 42% 34%)`;
  c.fillRect(w / 2 - size * 0.22, h * 0.57, size * 0.44, h * 0.02);
  c.fillRect(w / 2 - size * 0.15, h * 0.62, size * 0.3, h * 0.015);
}

/** A cup and plates on a table, from above. */
function table(scene: Scene): void {
  const { c, w, h, random, hue } = scene;
  backdrop(scene, 'hsl(28 38% 58%)', 'hsl(24 38% 46%)');
  c.strokeStyle = 'rgb(0 0 0 / 0.12)';
  c.lineWidth = 3;
  for (let y = 0; y < h; y += h / 6) c.strokeRect(-5, y, w + 10, h / 6);
  for (const [x, y, radius] of [[0.38, 0.52, 0.27], [0.74, 0.3, 0.15], [0.78, 0.76, 0.12]] as const) {
    const r = Math.min(w, h) * radius;
    disc(c, x * w + 6, y * h + 10, r, 'rgb(0 0 0 / 0.2)');
    disc(c, x * w, y * h, r, 'hsl(40 30% 95%)');
    disc(c, x * w, y * h, r * 0.72, `hsl(${(hue + random() * 70) % 360} 45% 52%)`);
    disc(c, x * w, y * h, r * 0.55, `hsl(${(hue + random() * 70) % 360} 42% 38%)`);
  }
}

function poster(scene: Scene): void {
  const { c, w, h, random, hue } = scene;
  backdrop(scene, `hsl(${hue} 65% 93%)`, `hsl(${hue} 65% 93%)`);
  disc(c, w * 0.72, h * 0.3, Math.min(w, h) * 0.22, `hsl(${(hue + 160) % 360} 60% 58%)`);
  c.fillStyle = `hsl(${hue} 55% 30%)`;
  for (let line = 0; line < 3; line++) c.fillRect(w * 0.08, h * (0.55 + line * 0.11), w * (0.35 + random() * 0.4), h * 0.065);
  c.fillRect(w * 0.08, h * 0.9, w * 0.2, h * 0.02);
}

function abstract(scene: Scene): void {
  const { c, w, h, random, hue } = scene;
  backdrop(scene, `hsl(${hue} 60% 30%)`, `hsl(${(hue + 60) % 360} 60% 50%)`);
  for (let i = 0; i < 22; i++) disc(c, random() * w, random() * h, random() * h * 0.28, `hsl(${(hue + random() * 110) % 360} 75% 65% / 0.3)`);
}

function city(scene: Scene): void {
  const { c, w, h, random, hue } = scene;
  backdrop(scene, `hsl(${hue} 45% 78%)`, 'hsl(30 60% 90%)');
  for (let x = -20; x < w; ) {
    const width = 50 + random() * 90;
    const top = h * (0.25 + random() * 0.4);
    c.fillStyle = `hsl(${15 + random() * 25} 35% ${50 + random() * 25}%)`;
    c.fillRect(x, top, width, h - top);
    c.fillStyle = 'rgb(255 250 220 / 0.7)';
    for (let y = top + 18; y < h * 0.86; y += 38) for (let at = x + 12; at < x + width - 16; at += 26) c.fillRect(at, y, 11, 18);
    x += width + 3;
  }
  c.fillStyle = 'hsl(30 10% 45%)';
  c.fillRect(0, h * 0.9, w, h * 0.1);
}

const SCENES = [field, hills, bottle, table, poster, abstract, city];
