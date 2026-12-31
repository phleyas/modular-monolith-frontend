import { Schema } from 'effect';
import { initialState } from '../sim/game';
import { seedState } from '../../../test-helpers';
import { spawnCrate } from './spawn';
import * as ecs from './world';

const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('missing');
  return value;
};

const state = () =>
  seedState({
    player: {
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
    },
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
    coins: [{ x: 80, y: 1000, w: 16, h: 16 }],
    key: { x: 360, y: 1010, w: 20, h: 20 },
    cubes: [
      { x: 120, y: 1022, w: 28, h: 28, vy: 0, held: false },
      { x: 160, y: 1022, w: 28, h: 28, vy: 0, held: true },
    ],
    plates: [{ x: 160, y: 1044, w: 36, h: 6 }],
    shelf: { x: 220, y: 920, w: 80, h: 14, kind: 'slab' },
    holes: [{ from: { x: 40, y: 1050 }, to: { x: 320, y: 1050 } }],
    gate: { x: 380, y: 0, w: 16, h: 1050 },
  });

describe('spawnWorld', () => {
  it('creates one identified entity per game object and stores data on components', () => {
    const game = state();
    const sim = ecs.spawnWorld(game);
    expect(sim.queries.players.entities).toHaveLength(1);
    expect(sim.queries.enemies.entities).toHaveLength(2);
    expect(sim.queries.players.entities[0]).toEqual(expect.any(Number));
    expect(ecs.body(game, ecs.playerOf(game))).toMatchObject({ x: 50, y: 820 });
    expect(ecs.body(game, sim.queries.players.entities[0])).toBe(ecs.body(game, ecs.playerOf(game)));
    expect(ecs.velocity(game, ecs.playerOf(game))).toEqual({ vx: 0, vy: 0 });
    expect(ecs.health(game, ecs.playerOf(game))).toEqual({ hearts: 3, hurt: 0 });
    expect(ecs.player(sim).body).toMatchObject({ x: 50 });
    expect(ecs.player(sim).health.hearts).toBe(3);
    expect(ecs.platforms(sim).map(platform => ecs.surface(game, platform).kind)).toEqual(['ground', 'moss']);
    expect(ecs.enemies(sim).map(enemy => ecs.body(game, enemy).x)).toEqual([200, 300]);
    expect(ecs.gems(sim).map(gem => ecs.body(game, gem).x)).toEqual([80]);
    expect(ecs.cubes(sim).map(cube => ecs.crate(game, cube).held)).toEqual([false, true]);
    expect(ecs.plates(sim)).toEqual(ecs.platesOf(game).map(plate => ecs.body(game, plate)));
    expect(ecs.holes(sim)).toEqual(ecs.holeList(game));
    expect(ecs.body(game, must(ecs.shelf(sim)))).toMatchObject({ x: 220 });
    expect(ecs.surface(game, must(ecs.shelf(sim))).kind).toBe('slab');
    expect(ecs.body(game, must(ecs.key(sim)))).toMatchObject({ x: 360 });
    expect(ecs.pickup(game, must(ecs.key(sim))).got).toBe(false);
    expect(ecs.portal(sim)).toEqual({ x: 4000, y: 1050 });
  });

  it('keeps collection order even when entities are queried', () => {
    const game = state();
    const enemies = ecs.enemiesOf(game);
    game.entities = game.entities.map(entity => {
      const index = enemies.indexOf(entity);
      return index === -1 ? entity : enemies[enemies.length - 1 - index];
    });
    const sim = ecs.spawnWorld(game);
    expect(ecs.enemies(sim).map(enemy => ecs.body(game, enemy).x)).toEqual([300, 200]);
  });

  it('keeps the portal tied to the snapshot coordinates', () => {
    const game = state();
    const sim = ecs.spawnWorld(game);
    const portal = ecs.portal(sim);
    expect(portal).toBeDefined();
    ecs.body(game, must(ecs.portalOf(game))).x = 1234;
    ecs.body(game, must(ecs.portalOf(game))).y = 88;
    ecs.simOf(game);
    expect(ecs.portal(ecs.simOf(game))).toEqual({ x: 1234, y: 88 });
    const live = ecs.portal(sim);
    if (live) live.x = 50;
    ecs.commit(sim);
    expect(ecs.portalX(game)).toBe(50);
  });

  it('spawns a partial state used by rule tests', () => {
    const game = seedState({
      player: { x: 50, y: 820, w: 24, h: 30 },
      platforms: [],
      cubes: [],
      enemies: [],
    });
    const sim = ecs.spawnWorld(game);
    expect(ecs.player(sim).body).toMatchObject({ x: 50, y: 820 });
    expect(ecs.gems(sim)).toEqual([]);
    expect(ecs.holes(sim)).toEqual([]);
  });
});

describe('simOf', () => {
  it('reuses the same sim while the snapshot collections stay the same', () => {
    const game = state();
    const first = ecs.simOf(game);
    const hero = ecs.player(first);
    ecs.body(game, ecs.playerOf(game)).x = 80;
    ecs.session(game).score = 10;
    expect(ecs.simOf(game)).toBe(first);
    expect(first.score).toBe(10);
    expect(ecs.player(first)).toBe(hero);
    expect(ecs.player(first).body.x).toBe(80);
  });

  it('rebuilds when a collection is replaced or grows', () => {
    const game = state();
    const first = ecs.simOf(game);
    ecs.removeWhere(game, entity => ecs.has(game, entity, 'enemy'));
    const emptied = ecs.simOf(game);
    expect(emptied).not.toBe(first);
    expect(ecs.enemies(emptied)).toEqual([]);
    spawnCrate(game, { x: 200, y: 1022, w: 28, h: 28 });
    const grown = ecs.simOf(game);
    expect(grown).not.toBe(emptied);
    expect(ecs.cubes(grown)).toHaveLength(3);
  });

  it('rebuilds when entities are replaced without changing the count', () => {
    const game = state();
    const first = ecs.simOf(game);
    const enemy = ecs.enemiesOf(game)[0];
    ecs.removeEntity(game, enemy);
    spawnCrate(game, { x: 200, y: 1022, w: 28, h: 28 });
    const next = ecs.simOf(game);
    expect(next).not.toBe(first);
    expect(ecs.enemies(next)).toHaveLength(1);
    expect(next.queries.enemies.entities).not.toContain(enemy);
  });

  it('writes sim resources through to the snapshot', () => {
    const game = state();
    const sim = ecs.simOf(game);
    sim.status = 'win';
    sim.open = true;
    sim.cooldown = 4;
    sim.grabbed = true;
    sim.frame = 9;
    ecs.commit(sim);
    expect(ecs.session(game)).toMatchObject({ status: 'win', open: true, cooldown: 4, grabbed: true, frame: 9 });
  });
});

describe('behavior queries', () => {
  it('filters live slimes, free and held cubes, and moving platforms', () => {
    const sim = ecs.spawnWorld(state());
    expect(ecs.livingEnemies(sim)).toHaveLength(1);
    expect(ecs.freeCubes(sim)).toHaveLength(1);
    expect(ecs.heldCubes(sim)).toHaveLength(1);
    expect(ecs.movingPlatforms(sim).map(platform => ecs.surface(sim.state, platform).kind)).toEqual(['moss']);
  });

  it('reuses the same archetype queries and ordered lists', () => {
    const sim = ecs.spawnWorld(state());
    expect(sim.queries.platforms.entities).toEqual(
      sim.world.with('platform', 'body').entities.filter(entity => !ecs.has(sim.state, entity, 'shelf'))
    );
    expect(sim.queries.movers.entities.length).toBeGreaterThan(0);
    expect(sim.queries.healths.entities).toHaveLength(1);
    expect(sim.queries.brains.entities).toHaveLength(2);
    expect(sim.queries.walkers.entities).toHaveLength(1);
    expect(ecs.platforms(sim)).toBe(ecs.platforms(sim));
    expect(ecs.enemies(sim)).toBe(ecs.enemies(sim));
    expect(sim.queries.platforms.entities.map(entity => ecs.body(sim.state, entity).x)).toEqual(
      ecs.platforms(sim).map(platform => ecs.body(sim.state, platform).x)
    );
  });

  it('lets a slime take the player aspect and join the player query', () => {
    const sim = ecs.spawnWorld(state());
    const slime = sim.queries.enemies.entities[0];
    ecs.addComponent(sim, slime, 'facing', { value: 1 });
    ecs.addComponent(sim, slime, 'grounded', { on: true });
    ecs.addComponent(sim, slime, 'locomotion', { walk: 0, run: 0 });
    ecs.addComponent(sim, slime, 'health', { hearts: 3, hurt: 0 });
    ecs.addComponent(sim, slime, 'hang', { frames: 0 });
    ecs.addComponent(sim, slime, 'player', true);
    expect(sim.queries.players.entities).toContain(slime);
    ecs.removeComponent(sim, slime, 'player');
    expect(sim.queries.players.entities).not.toContain(slime);
  });

  it('accepts every spawned entity against the Entity schema', () => {
    const sim = ecs.spawnWorld(initialState(1));
    const isEntity = Schema.is(ecs.Entity);
    for (const entity of sim.world.entities) expect(isEntity(entity)).toBe(true);
  });

  it('writes component motion back onto the snapshot', () => {
    const game = state();
    const sim = ecs.simOf(game);
    ecs.hydrate(sim);
    ecs.body(game, ecs.playerEntity(sim)).x = 90;
    ecs.velocity(game, ecs.playerEntity(sim)).vx = 2;
    ecs.commit(sim);
    expect(ecs.body(game, ecs.playerOf(game)).x).toBe(90);
    expect(ecs.velocity(game, ecs.playerOf(game)).vx).toBe(2);
  });
});
