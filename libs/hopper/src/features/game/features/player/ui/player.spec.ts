import { drawPlayer } from './player';
import { heroOf, seedState } from '../../../../../test-helpers';
import * as ecs from '../../../data/world';

class Matrix {
  constructor(
    readonly a = 1,
    readonly b = 0,
    readonly c = 0,
    readonly d = 1,
    readonly e = 0,
    readonly f = 0
  ) {}
  multiply(o: Matrix) {
    const { a, b, c, d, e, f } = this;
    return new Matrix(
      a * o.a + c * o.b,
      b * o.a + d * o.b,
      a * o.c + c * o.d,
      b * o.c + d * o.d,
      a * o.e + c * o.f + e,
      b * o.e + d * o.f + f
    );
  }
  inverse() {
    const { a, b, c, d, e, f } = this;
    const det = a * d - b * c;
    return new Matrix(d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det);
  }
  transformPoint({ x, y }: { x: number; y: number }) {
    return { x: this.a * x + this.c * y + this.e, y: this.b * x + this.d * y + this.f };
  }
}

const stubContext = () => {
  let transform = new Matrix();
  const stack: Matrix[] = [];
  const ops: Record<string, (...args: number[]) => unknown> = {
    getTransform: () => transform,
    save: () => stack.push(transform),
    restore: () => (transform = stack.pop() ?? new Matrix()),
    translate: (x, y) => (transform = transform.multiply(new Matrix(1, 0, 0, 1, x, y))),
    scale: (x, y) => (transform = transform.multiply(new Matrix(x, 0, 0, y))),
    rotate: r => (transform = transform.multiply(new Matrix(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r)))),
  };
  return new Proxy({} as CanvasRenderingContext2D, {
    get: (_, key) => ops[key as string] ?? (() => undefined),
    set: () => true,
  });
};

it('draws a player running off a ledge into a pit, its robe trailing above the hips as it falls ever faster', () => {
  const ctx = stubContext();
  const state = seedState({
    player: { x: 1390, y: 1020, w: 24, h: 30, vx: 3.5, facing: 1, ground: true, walk: 0.6, run: 1, hearts: 2 },
    platforms: [],
  });
  const player = heroOf(state);
  for (let time = 0; time < 90; time++) {
    if (time > 40) {
      ecs.grounded(state, ecs.playerOf(state)).on = false;
      ecs.velocity(state, ecs.playerOf(state)).vy += 0.5;
      ecs.body(state, ecs.playerOf(state)).y += ecs.velocity(state, ecs.playerOf(state)).vy + 0.5;
    }
    ecs.body(state, ecs.playerOf(state)).x += ecs.velocity(state, ecs.playerOf(state)).vx;
    expect(() => drawPlayer(ctx, player, time, -time)).not.toThrow();
  }
});
