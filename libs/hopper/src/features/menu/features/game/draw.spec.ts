import { nearView } from './draw';

describe('nearView', () => {
  const near = nearView(1000, 200);

  it('keeps things on screen or just past its edge', () => {
    expect(near({ x: 1300, y: 400, w: 20, h: 20 })).toBe(true);
    expect(near({ x: 900, y: 400, w: 64, h: 16 })).toBe(true);
    expect(near({ x: 1000 + 640 + 50, y: 400 })).toBe(true);
  });

  it('drops things far off screen', () => {
    expect(near({ x: 0, y: 400, w: 64, h: 16 })).toBe(false);
    expect(near({ x: 3000, y: 400, w: 64, h: 16 })).toBe(false);
    expect(near({ x: 1300, y: 900, w: 64, h: 16 })).toBe(false);
  });

  it('keeps a long platform whose middle crosses the screen', () => {
    expect(near({ x: 0, y: 400, w: 4800, h: 32 })).toBe(true);
  });
});
