import { placeFor } from './drop-rules';
import { KINDS } from '../../../../../shared/data/level';

describe('drag data', () => {
  it('accepts what the editor drags', () => {
    for (const data of [
      'new:gem',
      'new:slime',
      ...KINDS.map(({ kind }) => `new:${kind}`),
      'move:portal',
      'move:gate',
      'move:p:3',
      'move:h:0',
    ])
      expect({ data, ok: placeFor(data) !== undefined }).toEqual({ data, ok: true });
    expect(placeFor('move:p:3')?.i).toBe(3);
  });

  it('rejects anything else, such as text dragged in from outside', () => {
    for (const data of ['', 'hello', 'new:toString', 'new:ground', 'move:p', 'move:p:-1', 'move:p:1.5', 'move:gate:2'])
      expect({ data, place: placeFor(data) }).toEqual({ data, place: undefined });
  });
});
