// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator, Story } from '@effect/ui/testing';
import { Effect } from 'effect';
import { AirQualityNoDeps } from './air-quality';

const location = { id: 1, name: 'Station', locality: 'Cologne', country: { name: 'Germany' }, sensors: [{ id: 5 }] };

describe('AirQuality', () => {
  it.effect('story: setting the country clears the city', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(AirQualityNoDeps, { page: 'locations' });
      s.loaded('locations', []);
      s.send({ _tag: 'SetCountry', country: 'France' });
      assert.strictEqual(s.model.city, '');
      assert.strictEqual(s.model.country, 'France');
    }));

  it.effect('scene: disables the picker with no locations, then offers the loaded one', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(AirQualityNoDeps, { page: 'sensors' });
      s.loaded('locations', [location] as never)
        .loaded('sensors', [])
        .expect(Locator.text('Station, Cologne, Germany [1]')).toExist();
    }));
});
