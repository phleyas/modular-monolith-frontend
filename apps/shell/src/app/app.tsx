import { useLocation } from '@solidjs/router';
import { initDropdowns, initFlowbite } from 'flowbite';
import type { JSX } from '@solidjs/web';
import { createEffect, onSettled } from 'solid-js';
import { NavBar } from '../ui/navbar';
import { Sidebar } from '../ui/sidebar';

export function App(props: Readonly<{ children?: JSX.Element }>) {
  const location = useLocation();
  const airQuality = () => location.pathname.startsWith('/air-quality');

  // Flowbite wires up data-attribute behaviours (sidebar drawer) once the markup exists.
  onSettled(() => {
    initFlowbite();
    initDropdowns();
  });

  // The drawer stays open (with its backdrop) after a link click unless closed on navigation.
  createEffect(
    () => location.pathname,
    () => {
      if (document.querySelector('[drawer-backdrop]')) {
        document.querySelector<HTMLElement>('[data-drawer-toggle="logo-sidebar"]')?.click();
      }
    }
  );

  return (
    <>
      <NavBar />
      <Sidebar airQuality={airQuality()} />
      <main class={`p-4 mt-14 ${airQuality() ? 'sm:ml-64' : ''}`}>{props.children}</main>
    </>
  );
}
