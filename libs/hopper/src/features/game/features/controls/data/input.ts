import { ATTACK, GRAB, JUMP, LEFT, RIGHT, WAVE } from '../../../../../shared/level/keys';

export { ATTACK, GRAB, JUMP, LEFT, RIGHT, WAVE };

export const MENU = ['Escape'];

const NAMES: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', Escape: 'Esc' };
const keyName = (code: string) => NAMES[code] ?? code.replace(/^Key/, '').replace(/(Left|Right)$/, '');
const names = (codes: string[]) => [...new Set(codes.map(keyName))].join(' / ');

export const KEY_HELP = [
  [LEFT.map((code, i) => `${keyName(code)} ${keyName(RIGHT[i])}`).join(' / '), 'Move'],
  [names(JUMP), 'Jump'],
  [names(ATTACK), 'Kick / slash (running)'],
  [names(GRAB), 'Grab (up to 2) / drop'],
  [names(WAVE), 'Wave'],
  [names(MENU), 'Menu'],
];
