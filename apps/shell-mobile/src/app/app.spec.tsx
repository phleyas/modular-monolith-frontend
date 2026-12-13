import { render } from '@solidjs/testing-library';
import { App } from './app';

vi.mock('@frontend/repositories', () => ({ RepositoriesTable: () => <div>repos</div> }));
vi.mock('@frontend/air-quality/dashboard', () => ({
  AirQualityProvider: (props: { children: unknown }) => props.children,
  Dashboard: () => <div>dashboard</div>,
}));

describe('App', () => {
  it('shows the repositories tab first', () => {
    const { getByText } = render(() => <App />);
    expect(getByText('repos')).toBeTruthy();
  });
});
