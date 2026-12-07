import { render } from '@testing-library/react';
import { App } from './app';

vi.mock('@frontend/repositories', () => ({ RepositoriesTable: () => <div>repos</div> }));
vi.mock('@frontend/air-quality/dashboard', () => ({
  AirQualityProvider: ({ children }: { children: React.ReactNode }) => children,
  Dashboard: () => <div>dashboard</div>,
}));

describe('App', () => {
  it('shows the repositories tab first', () => {
    const { getByText } = render(<App />);
    expect(getByText('repos')).toBeTruthy();
  });
});
