import { floorBelow } from './rules';

describe('floorBelow', () => {
  const player = { x: 100, y: 500, w: 24, h: 30 };

  it('is the top of the highest surface under the feet, ignoring anything above them or off to the side', () => {
    const surfaces = [
      { x: 0, y: 1050, w: 4800, h: 30 },
      { x: 90, y: 700, w: 60, h: 16 },
      { x: 90, y: 400, w: 60, h: 16 },
      { x: 300, y: 600, w: 60, h: 16 },
    ];
    expect(floorBelow(player, surfaces)).toBe(700);
  });

  it('is undefined over a pit', () => {
    expect(floorBelow(player, [{ x: 200, y: 1050, w: 100, h: 30 }])).toBeUndefined();
  });
});
