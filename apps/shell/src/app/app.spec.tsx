import { createRouter, memoryHistory } from '@solidjs/router';
import { render, screen } from '@solidjs/testing-library';
import { Home } from '../ui/home';
import { App } from './app';

describe('App', () => {
  it('renders the navbar and the routed page', async () => {
    const Router = createRouter({ routes: [{ path: '/home', component: Home }], history: memoryHistory('/home') });
    render(() => <Router>{props => <App>{props.children}</App>}</Router>);
    expect((await screen.findAllByText('Trending repositories')).length).toBeGreaterThan(0);
    expect(await screen.findByText('Visualize Real-Time Air Quality')).toBeTruthy();
  });
});
