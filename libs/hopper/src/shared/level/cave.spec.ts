import { pathTo, reachable, ROWS } from './cave';

describe('cave paths', () => {
  it('follows the way to the target, not side passages', () => {
    // col 1 is a shaft up from the strip to rows 10..11, which run right to col 3; col 0 has a dead-end pocket
    const open = Array.from({ length: 5 }, () => Array.from({ length: ROWS + 1 }, (_, r) => r === ROWS));
    for (let r = 10; r < ROWS; r++) open[1][r] = true;
    for (const c of [2, 3]) open[c][10] = open[c][11] = true;
    open[0][11] = true;
    const path = pathTo(open, [0, ROWS], [3, 11]);
    expect(path[0]).toEqual([0, ROWS]);
    expect(path.at(-1)).toEqual([3, 11]);
    expect(path.some(([c, r]) => c === 0 && r < ROWS)).toBe(false);
    expect(reachable(open, [0, ROWS])).toContainEqual([0, 11]);
    expect(pathTo(open, [0, ROWS], [4, 5])).toEqual([]);
  });
});
