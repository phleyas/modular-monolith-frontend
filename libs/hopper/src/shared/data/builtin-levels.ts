import { finaleAt, PUZZLE } from './level';
import { GROUND } from './constants';
import type { LevelDef, Platform } from './types';

const THICKNESS: Partial<Record<Platform['kind'], number>> = { ledge: 8, slab: 32, pillar: 64 };
const makePlatform = (x: number, y: number, w: number, kind: Platform['kind'] = 'stone'): Platform => ({
  x,
  y,
  w,
  h: THICKNESS[kind] ?? 16,
  kind,
});
const gemAt = (x: number, y: number) => ({ x, y });
const wall = (x: number, top: number): Platform => ({ x, y: top, w: 32, h: GROUND - top, kind: 'pillar' });
const ground = (x: number) => ({ x, y: GROUND - 24 });

const firstSteps: LevelDef = {
  id: 'builtin-first-steps',
  name: '1 · First Steps',
  platforms: [
    makePlatform(260, 970, 96),
    makePlatform(420, 900, 96),
    makePlatform(580, 830, 128),
    makePlatform(780, 760, 96),
    makePlatform(950, 690, 160, 'slab'),
    makePlatform(1180, 760, 96),
    makePlatform(1350, 830, 96),
    makePlatform(1520, 900, 128),
    makePlatform(1720, 960, 96),
  ],
  gems: [
    gemAt(300, 940),
    gemAt(460, 870),
    gemAt(636, 800),
    gemAt(820, 730),
    gemAt(1022, 660),
    gemAt(1220, 730),
    gemAt(1390, 800),
    gemAt(1576, 870),
  ],
  slimeXs: [ground(700), ground(1300), ground(2000), ground(2300)],
  ...finaleAt(0),
};

const sky = -600;
const skyTower: LevelDef = {
  id: 'builtin-sky-tower-4',
  name: '2 · Sky Tower',
  platforms: [
    makePlatform(200, 975, 96),
    makePlatform(360, 905, 64),
    makePlatform(200, 835, 96, 'ice'),
    makePlatform(360, 765, 64),
    makePlatform(200, 695, 96),
    makePlatform(360, 625, 64),
    makePlatform(200, 555, 96, 'ice'),
    makePlatform(360, 485, 64),
    makePlatform(520, 430, 96),
    makePlatform(690, 390, 64),
    makePlatform(850, 350, 128, 'ice'),
    makePlatform(1050, 310, 64),
    makePlatform(1190, 260, 192, 'slab'),
    makePlatform(1420, 190, 48),
    makePlatform(1560, 250, 96),
    makePlatform(1720, 330, 32, 'pillar'),
    makePlatform(1840, 420, 32, 'pillar'),
    makePlatform(1960, 510, 32, 'pillar'),
    makePlatform(2290, 734, 64),
  ],
  gems: [
    gemAt(240, 945),
    gemAt(380, 875),
    gemAt(240, 805),
    gemAt(380, 735),
    gemAt(240, 665),
    gemAt(380, 595),
    gemAt(240, 525),
    gemAt(556, 400),
    gemAt(900, 320),
    gemAt(1270, 230),
    gemAt(1728, 300),
    gemAt(1968, 480),
    gemAt(2314, 704),
  ],
  slimeXs: [
    { x: 230, y: 695 - 24 },
    { x: 900, y: 350 - 24 },
    { x: 1220, y: 260 - 24 },
    { x: 1330, y: 260 - 24 },
    { x: 1600, y: 250 - 24 },
    ground(500),
    ground(800),
    ground(1100),
    ground(1400),
    ground(1700),
  ],
  ...finaleAt(sky),
  key: { x: 1434, y: 190 - 30 },
  puzzle: {
    gateX: PUZZLE.gate.x + sky,
    cubes: [
      { x: 2080, y: GROUND - 28 },
      { x: 2310, y: 734 - 28 },
    ],
    shelf: { x: 2240, y: GROUND - 196 },
    plateX: [2360, 2244],
  },
};

const gauntlet: LevelDef = {
  id: 'builtin-slime-gauntlet-3',
  name: '3 · Slime Gauntlet',
  platforms: [
    makePlatform(220, 986, 32, 'pillar'),
    makePlatform(340, 930, 32, 'pillar'),
    makePlatform(460, 874, 32, 'pillar'),
    makePlatform(580, 830, 64),
    makePlatform(720, 770, 96),
    makePlatform(880, 710, 64),
    makePlatform(1020, 650, 160, 'ice'),
    makePlatform(1240, 610, 160, 'ice'),
    makePlatform(1460, 660, 64),
    makePlatform(1600, 720, 128),
    makePlatform(1800, 780, 64),
    makePlatform(1960, 840, 96),
    makePlatform(2130, 900, 64),
    makePlatform(2280, 960, 64),
    makePlatform(2880, 986, 64, 'pillar'),
  ],
  gems: [
    gemAt(228, 950),
    gemAt(348, 894),
    gemAt(468, 838),
    gemAt(604, 800),
    gemAt(760, 740),
    gemAt(904, 680),
    gemAt(1090, 620),
    gemAt(1310, 580),
    gemAt(1484, 630),
    gemAt(1820, 750),
    gemAt(2000, 810),
    gemAt(2300, 930),
    gemAt(2904, 950),
  ],
  slimeXs: [
    ground(300),
    ground(520),
    ground(760),
    ground(980),
    ground(1200),
    ground(1420),
    ground(1640),
    ground(1860),
    ground(2080),
    ground(2500),
    { x: 1080, y: 650 - 24 },
    { x: 1330, y: 610 - 24 },
    { x: 1690, y: 720 - 24 },
  ],
  ...finaleAt(0),
  key: { x: 1360, y: 610 - 30 },
  puzzle: {
    gateX: PUZZLE.gate.x,
    cubes: [
      { x: 1640, y: 720 - 28 },
      { x: 2560, y: GROUND - 28 },
    ],
    shelf: { x: 2640, y: GROUND - 196 },
    plateX: [2894, 2660],
    plateY: 980,
  },
};

const wormholes: LevelDef = {
  id: 'builtin-wormholes',
  name: '4 · Wormholes',
  platforms: [
    wall(760, 280),
    makePlatform(840, 640, 128),
    makePlatform(1000, 975, 96),
    makePlatform(1150, 905, 96),
    makePlatform(1300, 835, 96),
    makePlatform(1460, 765, 192, 'slab'),
    wall(1700, 280),
    makePlatform(2200, 960, 64),
    makePlatform(2330, 900, 96, 'ice'),
    makePlatform(2480, 960, 64),
  ],
  gems: [
    gemAt(588, 1000),
    gemAt(896, 610),
    gemAt(1040, 945),
    gemAt(1190, 875),
    gemAt(1340, 805),
    gemAt(1904, 1000),
    gemAt(2370, 870),
    gemAt(2306, 1000),
  ],
  slimeXs: [ground(470), ground(1100), ground(1400), { x: 1480, y: 765 - 24 }, ground(2000), ground(2560)],
  ...finaleAt(0),
  key: { x: 944, y: 640 - 30 },
  puzzle: {
    ...finaleAt(0).puzzle,
    cubes: [
      { x: 240, y: GROUND - 28 },
      { x: 300, y: GROUND - 28 },
    ],
  },
  holes: [
    { from: { x: 560, y: GROUND }, to: { x: 872, y: 640 } },
    { from: { x: 800, y: GROUND }, to: { x: 400, y: GROUND } },
    { from: { x: 1560, y: 765 }, to: { x: 1880, y: GROUND } },
    { from: { x: 2290, y: GROUND }, to: { x: 1200, y: GROUND } },
  ],
};

// A hole exits on the side you walked in from, so a mouth on a wall top drops you on either side of it.
// The key ledge is only reachable from a cube, so the middle cube must be a step before it is a payload.
const onWall = (x: number) => ({ x: x - 8, y: 280 });
const KEY_LEDGE = { x: 1440, y: GROUND - 196 };
const whichWay: LevelDef = {
  id: 'builtin-which-way-2',
  name: '5 · Which Way',
  platforms: [
    makePlatform(380, 960, 96),
    makePlatform(520, 890, 96),
    makePlatform(780, 900, 96),
    wall(1000, 280),
    makePlatform(KEY_LEDGE.x, KEY_LEDGE.y, 64),
    wall(1900, 280),
    makePlatform(2000, 960, 64),
    makePlatform(2150, 900, 96),
    makePlatform(2400, 940, 96),
  ],
  gems: [
    gemAt(420, 930),
    gemAt(560, 860),
    gemAt(1100, 1000),
    gemAt(1700, 1000),
    gemAt(2024, 930),
    gemAt(2190, 870),
    gemAt(2440, 910),
  ],
  slimeXs: [{ x: 550, y: 890 - 24 }, ground(1750), { x: 2180, y: 900 - 24 }, ground(2600)],
  ...finaleAt(0),
  key: { x: KEY_LEDGE.x + 22, y: KEY_LEDGE.y - 30 },
  puzzle: {
    ...finaleAt(0).puzzle,
    cubes: [
      { x: 300, y: GROUND - 28 },
      { x: 1150, y: GROUND - 28 },
    ],
  },
  holes: [
    { from: { x: 640, y: GROUND }, to: onWall(1900) },
    { from: { x: 1300, y: GROUND }, to: onWall(1000) },
    { from: { x: 804, y: 900 }, to: { x: 2424, y: 940 } },
  ],
};

export const BUILTIN_LEVELS: LevelDef[] = [firstSteps, skyTower, gauntlet, wormholes, whichWay];

export const isBuiltin = (def: { id: string }) => BUILTIN_LEVELS.some(level => level.id === def.id);
