import { NavLink } from 'react-router-dom';
import { MAIN_LINKS } from './nav-links';

const SIDEBAR_LINKS = [
  { to: '/air-quality/dashboard', label: 'Dashboard' },
  { to: '/air-quality/map', label: 'Map' },
  { to: '/air-quality/sensors', label: 'Sensors' },
  { to: '/air-quality/locations', label: 'Locations' },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer ${
    isActive ? 'bg-gray-100 dark:bg-gray-700' : ''
  }`;

export function Sidebar({
  airQuality,
  open,
  onClose,
}: Readonly<{ airQuality: boolean; open: boolean; onClose: () => void }>) {
  return (
    <>
      <aside
        id="logo-sidebar"
        className={`${airQuality ? '' : 'block sm:hidden'} ${
          open ? 'translate-x-0' : '-translate-x-full'
        } fixed top-0 left-0 z-40 w-64 h-screen pt-20 transition-transform bg-white border-r border-gray-200 sm:translate-x-0 dark:bg-gray-800 dark:border-gray-700`}
        aria-label="Sidebar">
        <div className="h-full px-3 pb-4 overflow-y-auto bg-white dark:bg-gray-800">
          <ul className="space-y-2 font-medium">
            {/* only show the main links if screen is small */}
            {MAIN_LINKS.filter(l => l.to !== '/air-quality').map(({ to, label }) => (
              <li key={to} className="block sm:hidden">
                <NavLink to={to} className={linkClass}>
                  <span className="ms-3">{label}</span>
                </NavLink>
              </li>
            ))}
            {SIDEBAR_LINKS.map(({ to, label }) => (
              <li key={to}>
                <NavLink to={to} className={linkClass}>
                  <span className="ms-3">{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      {open && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-30 bg-gray-900/50 sm:hidden"
          onClick={onClose}
        />
      )}
    </>
  );
}
