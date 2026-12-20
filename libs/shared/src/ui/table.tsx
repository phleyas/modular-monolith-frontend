import { Key, ReactNode } from 'react';

interface TableProps<T extends object> {
  data: T[];
  rowKey: (item: T) => Key;
  header?: ReactNode;
  renderRow?: (item: T) => ReactNode;
  /** Makes the table scroll within `maxHeight` and fires when scrolled within `threshold` px of the end. */
  onNearEnd?: () => void;
  maxHeight?: string;
  threshold?: number;
}

export function Table<T extends object>({
  data,
  rowKey,
  header,
  renderRow,
  onNearEnd,
  maxHeight = '70vh',
  threshold = 100,
}: Readonly<TableProps<T>>) {
  const scrollStyle = onNearEnd ? { maxHeight, height: maxHeight, overflowY: 'auto' as const, display: 'block' } : {};

  return (
    <div className="relative overflow-x-auto shadow-md sm:rounded-lg">
      <table
        style={scrollStyle}
        onScroll={
          onNearEnd &&
          (e => {
            const el = e.currentTarget;
            if (el.scrollHeight - el.scrollTop - el.clientHeight < threshold) onNearEnd();
          })
        }
        className="w-full text-sm text-left rtl:text-right text-gray-500 dark:text-gray-400">
        {data.length > 0 && (
          <thead className="text-xs sticky top-0 text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400">
            <tr>
              {header ??
                Object.keys(data[0]).map(key => (
                  <th key={key} scope="col" className="px-6 py-3">
                    {key}
                  </th>
                ))}
            </tr>
          </thead>
        )}
        <tbody>
          {data.map(item => (
            <tr
              key={rowKey(item)}
              className="bg-white border-b dark:bg-gray-800 dark:border-gray-700 border-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600">
              {renderRow
                ? renderRow(item)
                : Object.entries(item).map(([key, value]) => (
                    <td key={key} className="px-6 py-4">
                      {String(value)}
                    </td>
                  ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
