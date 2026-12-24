import { KEY_HELP } from './input';

it('builds the key help from the key lists', () => {
  expect(KEY_HELP).toEqual([
    ['← → / A D', 'Move'],
    ['Space / ↑ / W', 'Jump'],
    ['X / J / Shift', 'Kick / slash (running)'],
    ['E / K', 'Grab (up to 2) / drop'],
    ['Q / L', 'Wave'],
    ['Esc', 'Menu'],
  ]);
});
