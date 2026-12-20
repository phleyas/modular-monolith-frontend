import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { NavBar } from '../ui/navbar';
import { Sidebar } from '../ui/sidebar';

export function App() {
  const { pathname } = useLocation();
  const airQuality = pathname.startsWith('/air-quality');
  // Tied to the path it was opened on, so navigating closes the drawer.
  const [openOn, setOpenOn] = useState<string>();
  const sidebarOpen = openOn === pathname;

  return (
    <>
      <NavBar onToggleSidebar={() => setOpenOn(sidebarOpen ? undefined : pathname)} />
      <Sidebar airQuality={airQuality} open={sidebarOpen} onClose={() => setOpenOn(undefined)} />
      <main className={`p-4 mt-14 ${airQuality ? 'sm:ml-64' : ''}`}>
        <Outlet />
      </main>
    </>
  );
}
