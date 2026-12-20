export function Card({ className = '', children }: Readonly<{ className?: string; children: React.ReactNode }>) {
  return (
    <div
      className={`${className} w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700`}>
      {children}
    </div>
  );
}
