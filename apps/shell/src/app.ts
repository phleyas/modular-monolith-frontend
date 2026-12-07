import { Component, Mount, Router, UiSchema } from '@effect/ui';
import { Html, HtmlHead } from '@effect/ui/html';
import { AirQuality } from '@frontend/air-quality';
import { RepositoriesTable } from '@frontend/repositories';
import { Effect, Schema } from 'effect';
import { initDropdowns, initFlowbite } from 'flowbite';
import { AppRoute } from './routes';

const Message = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

const InitFlowbite = Mount.make('InitFlowbite', {}, () =>
  Effect.sync(() => {
    initFlowbite();
    initDropdowns();
  }).pipe(Effect.as(Component.noop))
);

const link = 'block py-2 px-3 text-gray-900 rounded-sm hover:bg-gray-100 md:hover:bg-transparent md:border-0 md:hover:text-blue-700 md:p-0 dark:text-white md:dark:hover:text-blue-500 dark:hover:bg-gray-700 dark:hover:text-white md:dark:hover:bg-transparent';
const active = 'font-bold underline decoration-1 underline-offset-8';
const side = 'flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer';

type Tag = (typeof AppRoute.Type)['_tag'];
const isAirQuality = (tag: Tag) => tag === 'Dashboard' || tag === 'Sensors' || tag === 'Locations';

export const App = Html.component({
  name: 'App',
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: Message,
}).make({
  init: $ => ({ route: $.props.route }),
  update: ($, message) => Message.match(message, { ChangedRoute: ({ route }) => ({ route }) }),
  subscriptions: ({ model }) => [Router.subscription(AppRoute, model.route, route => Message.ChangedRoute({ route }))],
  head: () => [
    HtmlHead.lang('en'),
    HtmlHead.meta({ name: 'description', content: 'Modular Nx monorepo frontend integrating air quality sensors, charts and flowbite design system.' }),
    HtmlHead.meta({ name: 'author', content: 'Ignacio Köstner' }),
    HtmlHead.meta({ name: 'keywords', content: 'Effect UI, Nx, Modular, Monorepo, Frontend, C#, CSharp, Fast endpoints, Air Quality, Charts' }),
    HtmlHead.meta({ property: 'og:title', content: 'Effect UI Nx Monorepo Frontend' }),
    HtmlHead.meta({ property: 'og:description', content: 'Modular, fast, air quality & charts dashboard.' }),
    HtmlHead.meta({ name: 'twitter:title', content: 'Effect UI Nx Monorepo Frontend' }),
    HtmlHead.meta({ name: 'twitter:description', content: 'Modular, fast, air quality dashboard.' }),
  ],
  view: (h, { route }) => {
    const tag = route._tag;
    const nav = (label: string, href: string, on: boolean, cls: string, onCls: string) =>
      h.li.key(href).children(h.a.attr('href', href).class(cls, on && onCls).children(label));
    const aq = isAirQuality(tag);
    const sidebarLink = (label: string, href: string, on: boolean) =>
      h.li.key(href).children(h.a.attr('href', href).class(side, on && 'bg-gray-100 dark:bg-gray-700').children(h.span.class('ms-3').children(label)));
    return h.div.onMount(InitFlowbite()).children(
      h.nav.class('fixed top-0 z-50 h-12 w-full bg-white border-b border-gray-200 dark:bg-gray-800 dark:border-gray-700').children(
        h.div.class('max-w-screen-xl flex flex-wrap items-center justify-between mx-auto px-4 h-full').children(
          h.button
            .attrs({ type: 'button', 'data-drawer-target': 'logo-sidebar', 'data-drawer-toggle': 'logo-sidebar', 'aria-controls': 'logo-sidebar' })
            .class('inline-flex items-center p-2 text-sm text-gray-500 rounded-lg sm:hidden hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700')
            .children(h.span.class('sr-only').children('Open sidebar'), '☰'),
          h.div.class('hidden w-full md:block md:w-auto').children(
            h.ul.class('font-medium flex flex-col p-4 md:p-0 mt-4 md:flex-row md:space-x-8 md:mt-0').children(
              nav('Home', AppRoute.Home.href(), tag === 'Home', link, active),
              nav('Trending repositories', AppRoute.Trending.href(), tag === 'Trending', link, active),
              nav('Air quality', AppRoute.Dashboard.href(), aq, link, active)
            )
          )
        )
      ),
      h.aside
        .attrs({ id: 'logo-sidebar', 'aria-label': 'Sidebar' })
        .class(
          'fixed top-0 left-0 z-40 w-64 h-screen pt-20 transition-transform -translate-x-full bg-white border-r border-gray-200 sm:translate-x-0 dark:bg-gray-800 dark:border-gray-700',
          !aq && 'block sm:hidden'
        )
        .children(
          h.div.class('h-full px-3 pb-4 overflow-y-auto bg-white dark:bg-gray-800').children(
            h.ul.class('space-y-2 font-medium').children(
              h.li.key('home').class('block sm:hidden').children(h.a.attr('href', AppRoute.Home.href()).class(side).children(h.span.class('ms-3').children('Home'))),
              h.li.key('trending').class('block sm:hidden').children(h.a.attr('href', AppRoute.Trending.href()).class(side).children(h.span.class('ms-3').children('Trending repositories'))),
              sidebarLink('Dashboard', AppRoute.Dashboard.href(), tag === 'Dashboard'),
              sidebarLink('Sensors', AppRoute.Sensors.href(), tag === 'Sensors'),
              sidebarLink('Locations', AppRoute.Locations.href(), tag === 'Locations')
            )
          )
        ),
      h.main.class('p-4 mt-14', aq && 'sm:ml-64').children(
        AppRoute.match(route, {
          Home: () => home(h),
          Trending: () => RepositoriesTable(h, { key: 'trending' }),
          Dashboard: () => AirQuality(h, { key: 'air-quality', props: { page: 'dashboard' } }),
          Sensors: () => AirQuality(h, { key: 'air-quality', props: { page: 'sensors' } }),
          Locations: () => AirQuality(h, { key: 'air-quality', props: { page: 'locations' } }),
        })
      )
    );
  },
});

const home = <M>(h: Html.H<M>) =>
  h.section.class('bg-transparent').children(
    h.div.class('py-8 px-4 mx-auto max-w-screen-xl text-center lg:py-16').children(
      h.h1.class('mb-4 text-4xl font-extrabold tracking-tight leading-none text-gray-900 md:text-5xl lg:text-6xl dark:text-white').children('Visualize Real-Time Air Quality'),
      h.p.class('mb-8 text-lg font-normal text-gray-500 lg:text-xl sm:px-16 lg:px-48 dark:text-gray-400').children(
        'Explore air quality data in your area with just a few clicks. Select a location to view live measurements for pollutants like O₃, PM10, PM2.5, and NO₂. Stay informed with our easy-to-understand visualizations and explore data from sensors around the world.'
      ),
      h.div.class('flex flex-col space-y-4 sm:flex-row sm:justify-center sm:space-y-0').children(
        h.a
          .attr('href', AppRoute.Dashboard.href())
          .class('inline-flex justify-center items-center py-3 px-5 text-base font-medium text-center text-white rounded-lg bg-blue-700 hover:bg-blue-800 focus:ring-4 focus:ring-blue-300 dark:focus:ring-blue-900')
          .children('Get started →')
      )
    )
  );
