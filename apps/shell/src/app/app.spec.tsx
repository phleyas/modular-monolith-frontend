import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Home } from '../ui/home';
import { App } from './app';

describe('App', () => {
  it('renders the navbar and the routed page', () => {
    const router = createMemoryRouter([{ element: <App />, children: [{ path: 'home', element: <Home /> }] }], {
      initialEntries: ['/home'],
    });
    render(<RouterProvider router={router} />);
    expect(screen.getAllByText('Trending repositories').length).toBeGreaterThan(0);
    expect(screen.getByText('Visualize Real-Time Air Quality')).toBeTruthy();
  });
});
