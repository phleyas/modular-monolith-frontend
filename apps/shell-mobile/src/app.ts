import { Router, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { AirQuality } from '@frontend/air-quality';
import { RepositoriesTable } from '@frontend/repositories';
import { Schema } from 'effect';
import { AppRoute } from './routes';

const Message = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

const tab = 'inline-flex flex-col items-center justify-center px-5 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800';

export const App = Html.component({
  name: 'App',
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: Message,
}).make({
  init: $ => ({ route: $.props.route }),
  update: ($, message) => Message.match(message, { ChangedRoute: ({ route }) => ({ route }) }),
  subscriptions: ({ model }) => [Router.subscription(AppRoute, model.route, route => Message.ChangedRoute({ route }))],
  view: (h, { route }) =>
    h.div(
      h.header
        .class('fixed top-0 z-40 w-full h-12 px-4 flex items-center bg-white border-b border-gray-200 dark:bg-gray-800 dark:border-gray-700 dark:text-white font-semibold')
        .children(route._tag === 'Trending' ? 'Trending Repositories' : 'Air Quality'),
      h.main.class('p-4 pt-16 pb-20').children(
        AppRoute.match(route, {
          Trending: () => RepositoriesTable(h, { key: 'trending' }),
          AirQuality: () => AirQuality(h, { key: 'air-quality', props: { page: 'dashboard' } }),
        })
      ),
      h.nav
        .class('fixed bottom-0 z-40 w-full h-16 grid grid-cols-2 bg-white border-t border-gray-200 dark:bg-gray-800 dark:border-gray-700')
        .children(
          h.a.attr('href', AppRoute.Trending.href()).class(tab, route._tag === 'Trending' && 'font-bold text-blue-600').children('Repos'),
          h.a.attr('href', AppRoute.AirQuality.href()).class(tab, route._tag === 'AirQuality' && 'font-bold text-blue-600').children('Air Quality')
        )
    ),
});
