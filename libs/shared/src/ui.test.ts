// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { UiSchema } from '@effect/ui';
import { Effect, Schema } from 'effect';
import { Input } from './ui';

const Message = UiSchema.TaggedEnum({ Typed: { value: Schema.String } });
const Field = Html.component({ name: 'Field', model: Schema.String, message: Message }).make({
  init: () => '',
  update: (_, m) => m.value,
  view: (h, value) => Input(h, { value, placeholder: 'City', pattern: /^[A-Za-z ]+$/, onInput: v => Message.Typed({ value: v }) }),
});

describe('Input', () => {
  it.effect('rejects text that breaks the pattern and keeps the old value', () =>
    Effect.gen(function* () {
      const field = HtmlLocator.role('textbox', { name: 'City' });
      const s = yield* HtmlScene.make(Field, {});
      s.type(field, 'Cologne').expect(field).toHaveValue('Cologne');
      s.type(field, 'Cologne1').expectIgnored().expect(field).toHaveValue('Cologne');
    }));
});
