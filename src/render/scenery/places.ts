import type { ThemeId } from '../../data/tracks/types';
import { HUD_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../../data/world';
import * as b from './buildings';
import { between, blob, boxShadow, fill, Pen, pick, shade } from './draw';
import * as n from './nature';
import type { Point, Site } from './site';

/** Composes the surroundings of the tracks with this theme: landmarks first, then what fills the gaps. */
export type Place = (site: Site) => void;

interface StreetPlan {
  lot: Point;
  street: number;
  color: number;
  line: number;
  /** Draws a building in a lot, given its centre. */
  build: (x: number, y: number) => void;
  /** Something parked or driving along the street. */
  traffic: (x: number, y: number, angle: number) => void;
}

/** Blocks are three houses wide and two deep. */
function blocks({ lot: [w, h], street }: StreetPlan): { blockW: number; blockH: number; rows: number; cols: number } {
  const [blockW, blockH] = [w * 3 + street, h * 2 + street];
  return { blockW, blockH, rows: Math.ceil((WORLD_HEIGHT - HUD_HEIGHT) / blockH), cols: Math.ceil(WORLD_WIDTH / blockW) };
}

/** Parallel streets over the whole map: the track, and what is drawn later, cuts through them. */
function streets(site: Site, plan: StreetPlan): void {
  const { ground } = site;
  const { street, color, line } = plan;
  const { blockW, blockH, rows, cols } = blocks(plan);
  const road = (x: number, y: number, along: number, across: number): void => {
    ground.rect(x, y, along, across).fill(color);
    const horizontal = along > across;
    for (let d = 10; d < Math.max(along, across); d += 26) {
      if (horizontal) ground.rect(x + d, y + across / 2 - 0.8, 12, 1.6).fill(line);
      else ground.rect(x + along / 2 - 0.8, y + d, 1.6, 12).fill(line);
    }
  };
  for (let r = 0; r <= rows; r++) road(0, HUD_HEIGHT + r * blockH - street, WORLD_WIDTH, street);
  for (let c = 0; c <= cols; c++) road(c * blockW - street, 0, street, WORLD_HEIGHT);
}

/** Buildings and traffic, wherever there is still room. */
function city(site: Site, plan: StreetPlan): void {
  const { rng } = site;
  const { lot: [w, h], street, build, traffic } = plan;
  const { blockW, blockH, rows, cols } = blocks(plan);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x, y] = [c * blockW, HUD_HEIGHT + r * blockH];
      for (let i = 0; i < 6; i++) {
        const [cx, cy] = [x + ((i % 3) + 0.5) * w, y + (Math.floor(i / 3) + 0.5) * h];
        if (site.take({ x: cx, y: cy, w: w - 8, h: h - 8 })) build(cx, cy);
      }
      for (let i = 0; i < 3; i++) {
        const [tx, ty] = [x + between(0.1, 0.9, rng) * w * 3, y + blockH - street * (i % 2 === 0 ? 0.76 : 0.24)];
        if (site.take({ x: tx, y: ty, w: 18, h: 4 })) traffic(tx, ty, i % 2 === 0 ? 0 : Math.PI);
      }
    }
  }
}

const desert: Place = (site) => {
  const { rng, ground } = site;
  // Wind ripples on the dunes
  for (let i = 0; i < 60; i++) {
    const [x, y, w] = [rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, between(50, 130, rng)];
    for (let k = 0; k < 4; k++) {
      new Pen(ground, x + k * 5, y + k * 9).line([[-w / 2, 5], [-w / 4, 0], [0, -2], [w / 4, 0], [w / 2, 6]], k % 2 === 0 ? 0xc48f52 : 0xf0c78f, 2.4, 0.4);
    }
  }
  b.stand(site, 960, 842, 300, 0);
  const oasis = blob(960, 610, 190, 72, 0.1, rng);
  fill(ground, oasis.map(([x, y]) => [960 + (x - 960) * 1.3, 610 + (y - 610) * 1.5]), 0x8fae58, 0.55);
  n.water(site, oasis, [960, 610], { shore: 0x9fb765, shallow: 0x63c6c4, deep: 0x2489a3 });
  n.waves(site, 14);
  site.scatter(26, 13, (x, y) => n.palm(site, x, y, between(17, 25, rng)), 'land', { x: 960, y: 610, w: 520, h: 230 });
  for (const [x, y, r] of [[450, 450, 105], [1490, 420, 92], [960, 150, 74], [310, 690, 58], [60, 120, 46], [1850, 1010, 50]] as const) {
    if (site.take({ x, y, r: r * 0.8 })) n.mesa(site, x, y, r);
  }
  // Camp
  for (const [x, y, size, color] of [[1290, 700, 46, 0xc8452f], [1360, 745, 40, 0x2f7f8f], [1350, 670, 38, 0xe0a030], [1425, 705, 44, 0xc8452f]] as const) {
    if (site.take({ x, y, r: size * 0.6 })) b.tent(site, x, y, size, between(-0.3, 0.3, rng), color);
  }
  for (const [x, y] of [[1500, 745], [1530, 700]] as const) if (site.take({ x, y, w: 30, h: 30 })) b.parkedCar(site, x, y, 0.5, 1.5);
  site.scatter(34, 9, (x, y) => n.cactus(site, x, y, between(5.5, 8, rng)));
  site.scatter(46, [5, 15], (x, y, r) => n.rock(site, x, y, r, 0xb97e52));
  site.scatter(70, 4, (x, y) => ground.star(x, y, 7, 6, 2).fill({ color: 0x8c8a4a, alpha: 0.8 }));
};

const harbour: Place = (site) => {
  const { rng, ground } = site;
  const sea = { shore: 0x8c8778, shallow: 0x3c9fc0, deep: 0x1f6f9c };
  const roofs = [0xc9603f, 0xb5523a, 0xcf7647, 0xa94a38, 0xc26a4a] as const;
  // Quays: straight edges, seen as a band of stone around the water
  const basins: [Point[], Point][] = [
    [[[-20, 40], [366, 40], [366, 494], [-20, 494]], [-20, 40]],
    [[[1006, 40], [1150, 40], [1150, 350], [1006, 350]], [1078, 40]],
  ];
  const plan: StreetPlan = {
    lot: [62, 50], street: 28, color: 0x8f8c86, line: 0xd8d4c8,
    build: (x, y) => {
      if (rng() < 0.13) {
        // Garden
        ground.rect(x - 28, y - 22, 56, 44).fill(0x86a860);
        for (const [dx, dy] of [[-14, -8], [12, 6], [-8, 12]] as const) n.tree(site, x + dx, y + dy, between(9, 13, rng), 0x568a42);
      } else b.house(site, x, y, between(48, 55, rng), between(35, 41, rng), 0, pick(roofs, rng));
    },
    traffic: (x, y, angle) => b.parkedCar(site, x, y, angle),
  };
  streets(site, plan);
  const paving = 0xc9c3b2;
  ground.rect(0, 0, 480, 600).fill(paving).rect(900, 0, 410, 600).fill(paving);
  for (let i = 0; i < 26; i++) ground.rect(0, i * 24, 480, 1).rect(900, i * 24, 410, 1).fill({ color: 0xa39d8d, alpha: 0.6 });

  const town = (): void => {
    // Square with the church
    const square = { x: 1565, y: 560, w: 290, h: 220 };
    ground.rect(square.x - square.w / 2, square.y - square.h / 2, square.w, square.h).fill(0xd9cfb8);
    for (let i = 0; i <= 14; i++) ground.rect(square.x - square.w / 2 + i * 20.5, square.y - square.h / 2, 1, square.h).fill({ color: 0xb8ad94, alpha: 0.7 });
    for (let i = 0; i <= 10; i++) ground.rect(square.x - square.w / 2, square.y - square.h / 2 + i * 21.5, square.w, 1).fill({ color: 0xb8ad94, alpha: 0.7 });
    b.church(site, 1500, 550);
    b.fountain(site, 1625, 570);
    for (const [x, y] of [[1585, 480], [1625, 480], [1665, 480], [1585, 645], [1625, 645], [1665, 645], [1685, 540], [1685, 595]] as const) n.tree(site, x, y, 13, 0x5f9147);
    site.take(square);
  };

  b.stand(site, 1100, 868, 300, 0, 0x1f6fb5);
  if (site.take({ x: 420, y: 100, r: 14 })) b.lighthouse(site, 420, 100);
  for (const [shape, centre] of basins) n.water(site, shape, centre, sea, 1.04);
  // Marina: a long pier with boats on both sides
  b.pier(site, 190, 360, 270, 13, Math.PI / 2);
  site.take({ x: 190, y: 360, w: 8, h: 268 }, 'water');
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      const y = 250 + i * 42;
      b.pier(site, 190 + side * 27, y + 17, 42, 5, 0);
      if (rng() < 0.12 || !site.take({ x: 190 + side * 38, y, w: 48, h: 14 }, 'water')) continue;
      b.sailing(site, 190 + side * 38, y, side > 0 ? 0 : Math.PI, between(42, 52, rng), rng() > 0.45 ? 'sail' : 'motor', pick([0xe5e7ec, 0xc8452f, 0x2f6fb0, 0xf2c14e, 0x2f8f7f], rng), 0);
    }
  }
  for (const [x, y, angle] of [[70, 140, 0.4], [300, 130, -0.5], [60, 330, 1.2]] as const) {
    if (site.take({ x, y, r: 24 }, 'water')) b.sailing(site, x, y, angle, 56, 'sail', pick([0xffffff, 0xf2c14e, 0xe86a4a], rng), 24);
  }
  // Cargo terminal
  b.cargoShip(site, 1064, 196, Math.PI / 2);
  site.take({ x: 1064, y: 196, w: 60, h: 230 }, 'water');
  for (const y of [150, 262]) b.crane(site, 1172, y, 0);
  site.take({ x: 1190, y: 205, w: 40, h: 160 });
  b.containers(site, 1100, 440, 5, 7);
  site.take({ x: 1100, y: 430, w: 180, h: 110 });
  if (site.take({ x: 60, y: 520, w: 70, h: 10 })) b.containers(site, 60, 520, 2, 1);
  n.waves(site, 60);
  town();
  city(site, plan);
  site.scatter(60, [8, 12], (x, y, r) => n.tree(site, x, y, r, 0x568a42));
};

const forest: Place = (site) => {
  const { rng, ground } = site;
  for (let i = 0; i < 50; i++) fill(ground, blob(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, between(40, 130, rng), between(25, 70, rng), 0.2, rng), pick([0x5b8c45, 0x45733a, 0x6b9a4e], rng), 0.35);
  b.stand(site, 1190, 848, 280, 0, 0x2f7a46);
  const lake = blob(1050, 610, 155, 105, 0.1, rng);
  // Path from the cabin to the lake
  new Pen(ground, 0, 0).line([[440, 760], [560, 790], [700, 740], [850, 690], [920, 640]], 0xa88a5a, 15, 0.9).line([[440, 760], [560, 790], [700, 740], [850, 690], [920, 640]], 0xbfa272, 9, 0.9);
  for (const [x, y] of [[500, 775], [560, 788], [630, 768], [700, 740], [775, 715], [850, 690]] as const) site.take({ x, y, r: 16 });
  n.water(site, lake, [1050, 610], { shore: 0x9a9360, shallow: 0x4a9fa6, deep: 0x245f77 });
  b.pier(site, 925, 632, 74, 11, -0.35);
  site.take({ x: 950, y: 624, w: 40, h: 14 }, 'water');
  for (const [x, y, a] of [[985, 655, 0.5], [1110, 585, -0.7]] as const) if (site.take({ x, y, r: 12 }, 'water')) b.sailing(site, x, y, a, 30, 'motor', 0xb5803f, 12);
  n.waves(site, 16);
  for (let i = 0; i < 14; i++) {
    const [x, y] = [1050 + Math.cos(i * 1.7) * 128, 610 + Math.sin(i * 1.7) * 84];
    if (site.take({ x, y, r: 3 }, 'water')) site.props.circle(x, y, 4.5).fill(0x5fa04e).circle(x + 1, y - 1, 1.4).fill(0xf6b6cf);
  }
  // Clearing with the cabins of the foresters
  fill(ground, blob(400, 750, 120, 82, 0.12, rng), 0x84ab58);
  for (const [x, y, a] of [[350, 715, 0.15], [440, 705, -0.2]] as const) if (site.take({ x, y, w: 62, h: 44, angle: a })) b.house(site, x, y, 58, 40, a, 0x8a5a38);
  for (const [x, y, a] of [[340, 790, 0.1], [400, 805, -0.1]] as const) if (site.take({ x, y, w: 44, h: 24, angle: a })) n.logPile(site, x, y, a);
  site.take({ x: 405, y: 755, r: 34 });
  const greens = [0x2f6b34, 0x3a7a3a, 0x285c30] as const;
  site.scatter(130, [15, 19], (x, y, r) => n.fir(site, x, y, r * 1.35, pick(greens, rng)));
  site.scatter(120, [10, 14], (x, y, r) => (rng() > 0.5 ? n.fir(site, x, y, r * 1.3, pick(greens, rng)) : n.tree(site, x, y, r * 1.3, pick([0x4f8a3a, 0x629a40, 0x8a9a3a], rng))));
  site.scatter(120, 5, (x, y, r) => (rng() > 0.3 ? n.tree(site, x, y, r * 1.5, 0x5d9444) : n.rock(site, x, y, r * 1.2, 0x8d9088)));
};

const neon: Place = (site) => {
  const { rng, glow, props } = site;
  const lights = [0x2fd6ff, 0xff3fa4, 0xffd84d, 0x8a6bff] as const;
  const plan: StreetPlan = {
    lot: [84, 78], street: 34, color: 0x262838, line: 0x6a6f8c,
    build: (x, y) => b.tower(site, x, y, between(60, 74, rng), between(54, 68, rng), between(16, 40, rng), pick(lights, rng)),
    traffic: (x, y, angle) => {
      b.parkedCar(site, x, y, angle);
      const ahead = angle === 0 ? 1 : -1;
      new Pen(glow, x, y, angle).poly([[9, -3], [48, -13], [48, 13], [9, 3]], 0xfff0b8, 0.22);
      props.rect(x - ahead * 9 - 1, y - 4, 2, 8).fill(0xff3030);
    },
  };
  streets(site, plan);
  b.stand(site, 1010, 862, 320, 0, 0x8a4de0);
  if (site.take({ x: 1010, y: 780, w: 130, h: 50 })) b.bigScreen(site, 1010, 780);
  city(site, plan);
  // Small parks where no tower fits
  site.scatter(70, [9, 12], (x, y, r) => n.tree(site, x, y, r, 0x24604f));
};

const alpine: Place = (site) => {
  const { rng, ground } = site;
  for (let i = 0; i < 40; i++) fill(ground, blob(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, between(50, 150, rng), between(20, 60, rng), 0.2, rng), pick([0xd6e2ea, 0xffffff], rng), 0.5);
  b.stand(site, 900, 862, 280, 0);
  // The low ones first: the main peak stands in front of them
  const peaks = [[690, 480, 130], [330, 400, 125], [460, 610, 200], [1330, 150, 82], [1520, 170, 95], [1720, 160, 84]] as const;
  for (const [x, y, r] of peaks) {
    n.mountain(site, x, y, r, 0x8794a3, { color: 0xf8fbfe, size: 0.55 });
  }
  // Frozen lake with skating marks
  const lake = blob(880, 690, 100, 58, 0.1, rng);
  n.water(site, lake, [880, 690], { shore: 0xc3d3de, shallow: 0xbfe3f2, deep: 0x8ec7e2 });
  for (let i = 0; i < 9; i++) {
    const [x, y] = [880 + between(-60, 60, rng), 690 + between(-28, 28, rng)];
    new Pen(ground, x, y, rng() * 3).line([[-20, 0], [-8, 4], [8, -3], [20, 2]], 0xffffff, 1.4, 0.8);
  }
  // Village
  for (const [x, y, a] of [[985, 780, 0.1], [1060, 770, -0.15], [1075, 700, 0.2], [1000, 610, -0.1], [1080, 620, 0.1], [250, 830, 0.1], [340, 850, -0.1]] as const) {
    if (!site.take({ x, y, w: 50, h: 38, angle: a })) continue;
    b.house(site, x, y, 50, 38, a, 0x8a5a3c);
    // Snow left on the sunny side of the roof
    new Pen(site.props, x, y, a).rect(0, -9.5, 48, 16, 0xf8fbfd, 0.92);
  }
  // Ski lift
  const lift: Point[] = [[1000, 520], [900, 470], [800, 400], [720, 345]];
  new Pen(site.shadow, 14, 20).line(lift, 0, 2);
  new Pen(site.props, 0, 0).line(lift, 0x3b3f49, 1.6);
  lift.forEach(([x, y]) => {
    site.take({ x, y, r: 10 });
    new Pen(site.props, x, y, 0.55).rect(0, 0, 5, 18, 0x5a606c);
  });
  site.life.lift(lift, 6);
  site.scatter(170, [9, 13], (x, y, r) => n.fir(site, x, y, r * 1.4, 0x2d5a4a, rng() > 0.25));
  site.scatter(30, [6, 12], (x, y, r) => n.rock(site, x, y, r, 0x8f9aa5));
};

const tropical: Place = (site) => {
  const { rng, ground } = site;
  const sea = { shore: 0xe2c78c, shallow: 0x6fdcd6, deep: 0x1c9fc0 };
  // Green inland
  for (const [x, y, rx, ry] of [[1520, 400, 230, 110], [280, 500, 120, 230], [560, 380, 250, 80]] as const) fill(ground, blob(x, y, rx, ry, 0.12, rng), 0x8fbf62, 0.75);
  b.stand(site, 850, 308, 300, Math.PI, 0xff7f50);
  n.water(site, blob(1040, 660, 430, 225, 0.07, rng, 72), [1040, 660], sea, 1.07);
  n.water(site, blob(1840, 1110, 470, 330, 0.06, rng, 72), [1840, 1110], sea, 1.07);
  // Sandbank with palms
  const island = blob(1050, 760, 62, 36, 0.12, rng);
  fill(ground, island.map(([x, y]) => [1050 + (x - 1050) * 1.3, 760 + (y - 760) * 1.35]), 0x9fe8dd);
  fill(ground, island, 0xf4e2b0);
  site.take({ x: 1050, y: 760, r: 40 }, 'water');
  for (const [x, y] of [[1030, 752], [1064, 748], [1052, 775]] as const) n.palm(site, x, y, 22);
  // Huts on stilts along a pier
  b.pier(site, 1040, 540, 11, 190, 0);
  for (const [x, y] of [[985, 500], [1095, 520], [985, 575], [1095, 600]] as const) {
    b.pier(site, (x + 1040) / 2, y, 60, 7, 0);
    b.hut(site, x, y, 25);
    site.take({ x, y, r: 24 }, 'water');
  }
  site.take({ x: 1040, y: 540, w: 14, h: 170 }, 'water');
  for (const [x, y, a, kind] of [[1160, 690, 0.4, 'sail'], [930, 690, -0.6, 'motor'], [1600, 960, 0.3, 'sail'], [1760, 880, -0.4, 'sail'], [1840, 1000, 0.8, 'motor'], [620, 820, 1.1, 'motor']] as const) {
    if (site.take({ x, y, r: 22 }, 'water')) b.sailing(site, x, y, a, kind === 'sail' ? 58 : 42, kind, pick([0xff7f50, 0xffd84d, 0xffffff, 0x2f6fb0], rng), 16);
  }
  n.waves(site, 90);
  for (const [x, y] of [[270, 420], [255, 520], [285, 620], [1480, 380], [1570, 420], [1530, 480]] as const) if (site.take({ x, y, r: 27 })) b.hut(site, x, y, 25);
  // Beach
  const parasols = [0xff5a4a, 0x2f9fd0, 0xffc93d, 0x2fb56a] as const;
  site.scatter(16, 14, (x, y) => b.umbrella(site, x, y, 10, pick(parasols, rng)), 'land', { x: 1050, y: 440, w: 460, h: 90 });
  site.scatter(12, 14, (x, y) => b.umbrella(site, x, y, 10, pick(parasols, rng)), 'land', { x: 1420, y: 960, w: 160, h: 220 });
  site.scatter(8, 14, (x, y) => b.umbrella(site, x, y, 10, pick(parasols, rng)), 'land', { x: 620, y: 880, w: 200, h: 340 });
  site.scatter(75, 15, (x, y) => n.palm(site, x, y, between(18, 27, rng)));
  site.scatter(90, [5, 8], (x, y, r) => n.tree(site, x, y, r * 1.3, pick([0x4fa552, 0x6fb84f, 0xe0719a], rng)));
};

const volcano: Place = (site) => {
  const { rng, ground } = site;
  // Old lava flows and cracks
  for (let i = 0; i < 46; i++) fill(ground, blob(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, between(40, 130, rng), between(20, 60, rng), 0.25, rng), pick([0x2b2020, 0x4c3a37, 0x332626], rng), 0.6);
  for (let i = 0; i < 26; i++) {
    let [x, y, a] = [rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, rng() * 6];
    const crack: Point[] = [[x, y]];
    for (let k = 0; k < 6; k++) {
      a += between(-0.8, 0.8, rng);
      x += Math.cos(a) * 16;
      y += Math.sin(a) * 16;
      crack.push([x, y]);
    }
    new Pen(ground, 0, 0).line(crack, 0x1a1212, 5).line(crack, 0xff6a1f, 1.8, 0.9);
  }
  b.stand(site, 1290, 832, 230, 0, 0xff5a1f);
  n.lavaPool(site, 1490, 500, 72, 46);
  n.lavaPool(site, 640, 822, 64, 22);
  const cone = { x: 930, y: 300, r: 195 };
  const flow: Point[] = [[930, 420], [905, 470], [950, 530], [930, 590], [890, 660], [900, 740], [850, 800], [760, 826], [650, 824]];
  n.lavaRiver(site, flow, 15);
  for (const [x, y] of flow) site.take({ x, y, r: 14 });
  site.take({ x: 815, y: 812, r: 14 });
  n.mountain(site, cone.x, cone.y, cone.r, 0x5e4640, null);
  // Crater and the lava running down the side
  const { props, glow } = site;
  const crater = blob(920, 298, 62, 48, 0.1, rng);
  const ring = (k: number, color: number): void => fill(props, crater.map(([x, y]) => [920 + (x - 920) * k, 298 + (y - 298) * k]), color);
  [[1.2, 0x7d6259], [1, 0x2b1a17], [0.82, 0x8a240e], [0.68, 0xf0501a], [0.42, 0xff9a2a], [0.2, 0xffdf7a]].forEach(([k, color]) => ring(k as number, color as number));
  const spill: Point[] = [[925, 320], [938, 355], [922, 390], [934, 430], [908, 470]];
  for (const [w, color] of [[17, 0x7a1f0c], [12, 0xf0501a], [5, 0xffb52e]] as const) new Pen(props, 0, 0).line(spill, color, w);
  new Pen(glow, 0, 0).line(spill, 0xff4a10, 44, 0.2);
  for (const [r, alpha] of [[130, 0.1], [85, 0.14], [50, 0.2]] as const) glow.circle(920, 298, r).fill({ color: 0xff4a10, alpha });
  site.life.pulse(920, 298, 300, 240, 0xff5a14, 0.6);
  site.life.plume(920, 292);
  for (const [x, y, r] of [[425, 390, 78], [1430, 330, 62], [360, 610, 66]] as const) {
    if (site.take({ x, y, r: r * 0.7 })) n.mountain(site, x, y, r, 0x4f3b37, null);
  }
  site.scatter(80, [6, 17], (x, y, r) => n.rock(site, x, y, r, pick([0x4a3936, 0x5e4a45, 0x3a2c2b], rng)));
  // Burnt trees
  site.scatter(14, 9, (x, y) => {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + rng() * 0.6;
      const tip: Point = [Math.cos(a) * between(8, 14, rng), Math.sin(a) * between(8, 14, rng)];
      new Pen(site.shadow, x + 6, y + 9).line([[0, 0], tip], 0, 2);
      new Pen(props, x, y).line([[0, 0], tip], 0x17100f, 2.2);
    }
  });
};

const stadium: Place = (site) => {
  const { rng, ground } = site;
  // Mown lawn
  for (let i = 0; i < WORLD_WIDTH / 48; i++) if (i % 2 === 0) ground.rect(i * 48, 0, 48, WORLD_HEIGHT).fill({ color: 0x3a7a4c, alpha: 0.4 });
  const purple = 0x8a4de0;
  const gold = 0xe0a318;
  const quarter = Math.PI / 2;
  const stands = [
    [520, 850, 300, 0, purple], [400, 298, 280, Math.PI, gold], [366, 573, 210, quarter, purple],
    [1480, 850, 280, 0, gold], [1480, 298, 280, Math.PI, purple], [1536, 573, 210, -quarter, gold],
    [960, 1030, 90, Math.PI, purple],
  ] as const;
  for (const [x, y, w, angle, roof] of stands) b.stand(site, x, y, w, angle, roof);
  if (site.take({ x: 955, y: 120, w: 130, h: 50 })) b.bigScreen(site, 955, 120);
  for (const [x, y] of [[230, 300], [230, 850], [1690, 300], [1690, 850], [620, 380], [1290, 380], [1290, 780], [620, 780], [955, 200], [955, 960]] as const) {
    if (site.take({ x, y, w: 34, h: 14 })) b.floodlight(site, x, y);
  }
  if (site.dark) {
    site.life.searchlight(230, 300, 0.3);
    site.life.searchlight(1690, 300, Math.PI - 0.3);
  }
  // Paddock on the left, square with the podium on the right
  ground.roundRect(436, 440, 210, 280, 10).fill(0x4a4d58).roundRect(1262, 440, 210, 280, 10).fill(0x4a4d58);
  for (let i = 0; i < 6; i++) {
    const y = 470 + i * 44;
    ground.rect(446, y + 21, 180, 1.5).fill(0x9aa0b0);
    if (site.take({ x: 486, y, w: 54, h: 14 })) b.truck(site, 486, y, 0, pick([0xe5252a, 0x1f6fe5, 0xffc21a, 0x2fb56a, 0xff8a1f], rng));
    if (site.take({ x: 562, y, w: 24, h: 24 })) b.tent(site, 562, y, 30, 0, pick([0xe5252a, 0x1f6fe5, 0x2fb56a], rng));
  }
  for (const [dx, h, color] of [[-26, 24, 0xc4cad4], [0, 34, 0xffc93d], [26, 18, 0xd08a4e]] as const) {
    boxShadow(site, 1370 + dx, 560, 26, 30, 0, h * 0.6);
    new Pen(site.props, 1370 + dx, 560).rect(0, 0, 26, 30, shade(color, -0.25)).rect(0, 0, 23, 27, color);
  }
  site.take({ x: 1370, y: 560, w: 80, h: 34 });
  for (const [x, y] of [[1310, 480], [1430, 480], [1310, 680], [1430, 680]] as const) if (site.take({ x, y, w: 24, h: 24 })) b.tent(site, x, y, 34, 0, pick([purple, gold], rng));
  site.scatter(170, 3, (x, y) => {
    site.shadow.circle(x + 2, y + 3, 2.6).fill(0);
    site.props.circle(x, y, 2.8).fill(pick([0xe5252a, 0xffc93d, 0x4fa3ff, 0xffffff, 0x8a4de0], rng)).circle(x, y - 0.8, 1.3).fill(0xf1c9a5);
  }, 'land', { x: 1370, y: 610, w: 190, h: 200 });
  site.scatter(80, [9, 13], (x, y, r) => n.tree(site, x, y, r, 0x2f6b43));
};

export const PLACES: Record<ThemeId, Place> = { desert, harbour, forest, neon, alpine, tropical, volcano, stadium };
