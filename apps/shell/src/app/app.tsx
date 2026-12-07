import { initDropdowns, initFlowbite } from 'flowbite';
import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { NavBar } from '../ui/navbar';
import { Sidebar } from '../ui/sidebar';

export function App() {
  const { pathname } = useLocation();
  const airQuality = pathname.startsWith('/air-quality');

  // Flowbite wires up data-attribute behaviours (sidebar drawer) once the markup exists.
  useEffect(() => {
    initFlowbite();
    initDropdowns();
  }, []);

  // The drawer stays open (with its backdrop) after a link click unless closed on navigation.
  useEffect(() => {
    if (document.querySelector('[drawer-backdrop]')) {
      document.querySelector<HTMLElement>('[data-drawer-toggle="logo-sidebar"]')?.click();
    }
  }, [pathname]);

  return (
    <>
      <NavBar />
      <Sidebar airQuality={airQuality} />
      <main className={`p-4 mt-14 ${airQuality ? 'sm:ml-64' : ''}`}>
        <Outlet />
      </main>
    </>
  );
}
