import type { GameState, Player } from '../data/types';
import * as ecs from './world';

const player = (): Player => ({
  x: 50,
  y: 820,
  w: 24,
  h: 30,
  vx: 0,
  vy: 0,
  ground: false,
  facing: 1,
  walk: 0,
  run: 0,
  hearts: 3,
  hurt: 0,
  hang: 0,
});

const state = (): GameState =>
  ({
    player: player(),
    portalX: 4000,
    portalY: 1050,
    platforms: [
      { x: 0, y: 1050, w: 400, h: 30, kind: 'ground' },
      { x: 500, y: 900, w: 80, h: 16, kind: 'moss' },
    ],
    enemies: [
      {
        x: 200,
        y: 1026,
        w: 24,
        h: 24,
        vx: -0.5,
        vy: 0,
        speed: 0.5,
        dir: -1,
        mode: 'patrol',
        timer: 60,
        alert: 0,
        dead: false,
      },
      {
        x: 300,
        y: 1026,
        w: 24,
        h: 24,
        vx: -0.7,
        vy: 0,
        speed: 0.7,
        dir: -1,
        mode: 'patrol',
        timer: 90,
        alert: 0,
        dead: true,
      },
    ],
    coins: [{ x: 80, y: 1000, w: 16, h: 16, got: false }],
    key: { x: 360, y: 1010, w: 20, h: 20, got: false },
    cubes: [
      { x: 120, y: 1022, w: 28, h: 28, vy: 0, held: false },
      { x: 160, y: 1022, w: 28, h: 28, vy: 0, held: true },
    ],
    plates: [{ x: 160, y: 1044, w: 36, h: 6 }],
    shelf: { x: 220, y: 920, w: 80, h: 14, kind: 'slab' },
    holes: [{ from: { x: 40, y: 1050 }, to: { x: 320, y: 1050 } }],
    gate: { x: 380, y: 0, w: 16, h: 1050 },
    open: false,
    grabbed: false,
    cooldown: 0,
    score: 0,
    status: 'play',
  }) as GameState;

describe('spawnWorld', () => {
  it('puts every game object into the world and keeps the same references', () => {
    const game = state();
    const sim = ecs.spawnWorld(game);
    expect(ecs.player(sim)).toBe(game.player);
    expect(ecs.platforms(sim)).toEqual(game.platforms);
    expect(ecs.platforms(sim)[0]).toBe(game.platforms[0]);
    expect(ecs.enemies(sim)).toEqual(game.enemies);
    expect(ecs.gems(sim)).toEqual(game.coins);
    expect(ecs.cubes(sim)).toEqual(game.cubes);
    expect(ecs.plates(sim)).toEqual(game.plates);
    expect(ecs.holes(sim)).toEqual(game.holes ?? []);
    expect(ecs.shelf(sim)).toBe(game.shelf);
    expect(ecs.key(sim)).toBe(game.key);
    expect(ecs.portal(sim)).toEqual({ x: game.portalX, y: game.portalY });
  });

  it('keeps collection order even when entities are queried', () => {
    const game = state();
    game.enemies.reverse();
    const sim = ecs.spawnWorld(game);
    expect(ecs.enemies(sim).map(enemy => enemy.x)).toEqual(game.enemies.map(enemy => enemy.x));
  });

  it('keeps the portal tied to the snapshot coordinates', () => {
    const game = state();
    const sim = ecs.spawnWorld(game);
    const portal = ecs.portal(sim);
    expect(portal).toBeDefined();
    game.portalX = 1234;
    game.portalY = 88;
    expect(portal).toEqual({ x: 1234, y: 88 });
    if (portal) portal.x = 50;
    expect(game.portalX).toBe(50);
  });

  it('spawns a partial state used by rule tests', () => {
    const body = player();
    const sim = ecs.spawnWorld({ player: body, platforms: [], cubes: [], enemies: [] } as unknown as GameState);
    expect(ecs.player(sim)).toBe(body);
    expect(ecs.gems(sim)).toEqual([]);
    expect(ecs.holes(sim)).toEqual([]);
    expect(ecs.key(sim)).toBeUndefined();
  });
});

describe('simOf', () => {
  it('reuses the same sim while the snapshot collections stay the same', () => {
    const game = state();
    const first = ecs.simOf(game);
    game.player.x = 80;
    game.score = 10;
    expect(ecs.simOf(game)).toBe(first);
    expect(first.score).toBe(10);
    expect(ecs.player(first).x).toBe(80);
  });

  it('rebuilds when a collection is replaced or grows', () => {
    const game = state();
    const first = ecs.simOf(game);
    game.enemies = [];
    const emptied = ecs.simOf(game);
    expect(emptied).not.toBe(first);
    expect(ecs.enemies(emptied)).toEqual([]);
    game.cubes.push({ x: 200, y: 1022, w: 28, h: 28, vy: 0, held: false });
    const grown = ecs.simOf(game);
    expect(grown).not.toBe(emptied);
    expect(ecs.cubes(grown)).toHaveLength(3);
  });

  it('writes sim resources through to the snapshot', () => {
    const game = state();
    const sim = ecs.simOf(game);
    sim.status = 'win';
    sim.open = true;
    sim.cooldown = 4;
    sim.grabbed = true;
    sim.frame = 9;
    expect(game).toMatchObject({ status: 'win', open: true, cooldown: 4, grabbed: true, frame: 9 });
  });
});

describe('behavior queries', () => {
  it('filters live slimes, free and held cubes, and moving platforms', () => {
    const sim = ecs.spawnWorld(state());
    expect(ecs.livingEnemies(sim)).toHaveLength(1);
    expect(ecs.freeCubes(sim)).toHaveLength(1);
    expect(ecs.heldCubes(sim)).toHaveLength(1);
    expect(ecs.movingPlatforms(sim).map(platform => platform.kind)).toEqual(['moss']);
  });

  it('reuses the same archetype queries and ordered lists', () => {
    const sim = ecs.spawnWorld(state());
    expect(sim.queries.platforms).toBe(sim.world.with('platform'));
    expect(ecs.platforms(sim)).toBe(ecs.platforms(sim));
    expect(ecs.enemies(sim)).toBe(ecs.enemies(sim));
    expect(sim.queries.platforms.entities.map(entity => entity.platform)).toEqual(ecs.platforms(sim));
  });
});
