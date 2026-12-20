import { Key, useRef, useState } from 'react';
import { controlState } from './control-state';
import { useDocumentEvent } from '../use-document-event';

interface DropdownProps<T> {
  label?: string;
  disabled?: boolean;
  payload?: T[];
  onSelect: (item: T) => void;
  labelFn?: (item: T) => string;
  keyFn?: (item: T) => Key;
}

const defaultLabel = (item: unknown) => (item as { label?: string })?.label ?? String(item);

export function Dropdown<T>({
  label = '',
  disabled = false,
  payload = [],
  onSelect,
  labelFn = defaultLabel,
  keyFn = labelFn,
}: Readonly<DropdownProps<T>>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useDocumentEvent('mousedown', e => !root.current?.contains(e.target as Node) && setOpen(false), open);
  useDocumentEvent('keydown', e => e.key === 'Escape' && setOpen(false), open);

  const state = controlState(disabled);

  return (
    <div ref={root} className="relative block w-full">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        disabled={disabled}
        aria-expanded={open}
        className={`${state} text-gray-900 bg-white border w-full border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 dark:bg-gray-800 dark:text-white dark:border-gray-600`}>
        <div className="flex items-center justify-between">
          {label}
          <svg
            className="w-2.5 h-2.5 ms-2"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 10 6">
            <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m1 1 4 4 4-4" />
          </svg>
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-60 overflow-y-auto bg-white divide-y divide-gray-100 rounded-lg shadow-lg border border-gray-200 w-full dark:bg-gray-700 dark:border-gray-600">
          <ul className="py-2 text-sm text-gray-700 dark:text-gray-200">
            {payload.map(item => (
              <li key={keyFn(item)}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelect(item);
                  }}
                  className="w-full block text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 dark:hover:text-white">
                  {labelFn(item)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
