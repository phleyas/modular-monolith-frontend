import type { Html } from '@effect/ui/html';
import { Mount, type View } from '@effect/ui';
import type { ApexOptions } from 'apexcharts';
import { DrawChart, NearEnd } from './mounts';

export const btnClass =
  'text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 mb-2 dark:bg-gray-800 dark:text-white dark:border-gray-600';
const enabledClass =
  'hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:border-gray-600 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700';
const disabledClass = 'opacity-50 cursor-not-allowed';
const th = 'px-6 py-3';
export const td = 'px-6 py-4';

export const Spinner = <M>(h: Html.H<M>) =>
  h.div.class('text-center p-5').children(
    h.div.attr('role', 'status').children(
      h.span.class('inline-block w-8 h-8 border-4 border-gray-200 border-t-blue-600 rounded-full animate-spin'),
      h.span.class('sr-only').children('Loading...')
    )
  );

export const AvatarPlaceholder = <M>(h: Html.H<M>) =>
  h.div.class('relative w-10 h-10 overflow-hidden bg-gray-100 rounded-full dark:bg-gray-600');

export const Avatar = <M>(h: Html.H<M>, url: string) =>
  url ? h.img.attrs({ src: url, alt: 'avatar', width: '40', height: '40' }).class('w-10 h-10 rounded-full') : AvatarPlaceholder(h);

export const Button = <M>(h: Html.H<M>, label: string, onClick: M, disabled = false) => {
  const button = h.button
    .attr('type', 'button')
    .disabled(disabled)
    .class(btnClass, disabled ? disabledClass : enabledClass);
  return (disabled ? button : button.on('click', onClick)).children(label);
};

export interface InputOptions<M> {
  readonly value: string;
  readonly placeholder: string;
  readonly pattern?: RegExp;
  readonly onInput: (value: string) => M;
  readonly onEnter?: M;
  readonly onBlur?: M;
}

export const Input = <M>(h: Html.H<M>, o: InputOptions<M>) => {
  let el = h.input
    .attrs({ type: 'text', 'aria-label': o.placeholder, placeholder: o.placeholder })
    .class(
      'block px-2.5 py-2 w-full text-sm text-gray-900 bg-white dark:bg-gray-800 rounded-lg border border-gray-300 dark:text-white dark:border-gray-600 focus:outline-none focus:ring-0 focus:border-blue-600'
    )
    .value(o.value)
    // An invalid edit sends nothing, so the controlled value puts the old text back.
    .on('input', ({ value }) => (o.pattern && value && !o.pattern.test(value) ? undefined : o.onInput(value)));
  if (o.onEnter !== undefined) {
    const enter = o.onEnter;
    el = el.on('keydown', ({ key }) => (key === 'Enter' ? enter : undefined));
  }
  if (o.onBlur !== undefined) el = el.on('focusout', o.onBlur);
  return el;
};

export const Dropdown = <M>(
  h: Html.H<M>,
  o: {
    readonly id: string;
    readonly label: string;
    readonly disabled: boolean;
    readonly items: ReadonlyArray<{ readonly key: string; readonly label: string; readonly msg: M }>;
  }
) =>
  h.div.class('relative block w-full').children(
    h.button
      .attrs({ type: 'button', popovertarget: o.id, style: `anchor-name: --${o.id}` })
      .disabled(o.disabled)
      .class(btnClass, 'w-full mb-0', o.disabled ? disabledClass : enabledClass)
      .children(o.label),
    h.ul
      .attrs({ id: o.id, style: `position-anchor: --${o.id}; position-area: bottom span-right; margin: 0; min-width: anchor-size(width)` })
      .popover('auto', false)
      .class('py-2 text-sm text-gray-700 bg-white rounded-lg shadow-sm dark:bg-gray-700 dark:text-gray-200')
      .children(
        o.items.map(item =>
          h.li.key(item.key).children(
            h.button
              .attr('type', 'button')
              .attr('popovertarget', o.id)
              .attr('popovertargetaction', 'hide')
              .class('w-full block text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 dark:hover:text-white')
              .on('click', item.msg)
              .children(item.label)
          )
        )
      )
  );

export interface Column<T, M> {
  readonly header: string;
  readonly cell: (h: Html.H<M>, row: T) => View.Content<M>;
}

// shortcut: rows are keyed by index, so a table never reorders rows in place; key by id if that changes.
export const Table = <T, M>(
  h: Html.H<M>,
  columns: ReadonlyArray<Column<T, M>>,
  rows: ReadonlyArray<T>,
  onNearEnd?: M
) => {
  const wrapper = h.div.class('relative overflow-x-auto shadow-md sm:rounded-lg');
  const scrolling =
    onNearEnd === undefined
      ? wrapper
      : wrapper
          .style({ maxHeight: '70vh', overflowY: 'auto' })
          .onMount(NearEnd({ threshold: 100 }).pipe(Mount.map(() => onNearEnd)));
  return scrolling.children(
    h.table.class('w-full text-sm text-left rtl:text-right text-gray-500 dark:text-gray-400').children(
      h.thead
        .class('text-xs sticky top-0 text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400')
        .children(h.tr.children(rows.length > 0 ? columns.map(c => h.th.key(c.header).attr('scope', 'col').class(th).children(c.header)) : [])),
      h.tbody.children(
        rows.map((row, i) =>
          h.tr
            .key(String(i))
            .class('bg-white border-b dark:bg-gray-800 dark:border-gray-700 border-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600')
            .children(columns.map(c => c.cell(h, row)))
        )
      )
    )
  );
};

export const Chart = <M>(h: Html.H<M>, options: ApexOptions) =>
  h.div.onMount(DrawChart({ options }).pipe(Mount.map(() => undefined as never)));
