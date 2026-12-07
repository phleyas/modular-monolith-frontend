import { useId } from 'react';

interface InputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  pattern?: string;
  onBlur?: () => void;
  onEnter?: () => void;
}

export function Input({ value, onChange, placeholder = '', pattern, onBlur, onEnter }: Readonly<InputProps>) {
  const id = useId();

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        value={value}
        placeholder=" "
        onChange={e => {
          const next = e.target.value;
          // Invalid input is rejected, so the controlled value keeps the last valid text.
          if (pattern && next && !new RegExp(pattern).test(next)) return;
          onChange(next);
        }}
        onKeyUp={e => e.key === 'Enter' && onEnter?.()}
        onBlur={onBlur}
        className="block px-2.5 pb-1.5 pt-3 w-full text-sm text-gray-900 bg-white dark:bg-gray-800 rounded-lg border border-gray-300 appearance-none dark:text-white dark:border-gray-600 dark:focus:border-blue-500 focus:outline-none focus:ring-0 focus:border-blue-600 peer"
      />
      <label
        htmlFor={id}
        className="absolute text-sm text-gray-500 dark:text-gray-400 duration-300 transform -translate-y-5 scale-75 top-1 z-10 origin-[0] bg-transparent px-2 peer-focus:px-2 peer-focus:text-blue-600 peer-focus:dark:text-blue-500 peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-1 peer-focus:scale-75 peer-focus:-translate-y-5 start-1 rtl:peer-focus:translate-x-1/4 rtl:peer-focus:left-auto">
        {placeholder}
      </label>
    </div>
  );
}
