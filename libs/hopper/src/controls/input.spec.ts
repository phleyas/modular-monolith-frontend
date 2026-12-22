import { KEY_HELP } from './input';

it('builds the key help from the key lists', () => {
  expect(KEY_HELP).toEqual([
    ['← → / A D', 'Move'],
    ['Space / ↑ / W', 'Jump'],
    ['X / J / Shift', 'Slash'],
    ['E / K', 'Grab / drop'],
    ['Esc', 'Menu'],
  ]);
});
