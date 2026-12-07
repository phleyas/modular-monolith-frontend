import { NavLink } from 'react-router-dom';

export function Sidebar({ airQuality }: Readonly<{ airQuality: boolean }>) {
  return (
    <aside
      id="logo-sidebar"
      className={`${
        airQuality ? '' : 'block sm:hidden'
      } fixed top-0 left-0 z-40 w-64 h-screen pt-20 transition-transform -translate-x-full bg-white border-r border-gray-200 sm:translate-x-0 dark:bg-gray-800 dark:border-gray-700`}
      aria-label="Sidebar">
      <div className="h-full px-3 pb-4 overflow-y-auto bg-white dark:bg-gray-800">
        <ul className="space-y-2 font-medium">
          {/* only show if screen is small */}
          <li className="block sm:hidden">
            <NavLink
              to="/home"
              className={({ isActive }) =>
                `flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer ${
                  isActive ? 'bg-gray-100 dark:bg-gray-700' : ''
                }`
              }>
              <span className="ms-3">Home</span>
            </NavLink>
          </li>
          <li className="block sm:hidden">
            <NavLink
              to="/trending-repositories"
              className={({ isActive }) =>
                `flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer ${
                  isActive ? 'bg-gray-100 dark:bg-gray-700' : ''
                }`
              }>
              <span className="ms-3">Trending repositories</span>
            </NavLink>
          </li>
          {/* END only show if screen is small */}
          <li>
            <NavLink
              to="/air-quality/dashboard"
              className={({ isActive }) =>
                `flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer ${
                  isActive ? 'bg-gray-100 dark:bg-gray-700' : ''
                }`
              }>
              <span className="ms-3">Dashboard</span>
            </NavLink>
          </li>

          <li>
            <NavLink
              to="/air-quality/sensors"
              className={({ isActive }) =>
                `flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer ${
                  isActive ? 'bg-gray-100 dark:bg-gray-700' : ''
                }`
              }>
              <span className="ms-3">Sensors</span>
            </NavLink>
          </li>
          <li>
            <NavLink
              to="/air-quality/locations"
              className={({ isActive }) =>
                `flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer ${
                  isActive ? 'bg-gray-100 dark:bg-gray-700' : ''
                }`
              }>
              <span className="ms-3">Locations</span>
            </NavLink>
          </li>
        </ul>
      </div>
    </aside>
  );
}
