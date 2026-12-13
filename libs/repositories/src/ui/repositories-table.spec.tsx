import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';

// Fresh module per test: the repositories atom and the API cache are module-level.
const load = async () => {
  vi.resetModules();
  return (await import('./repositories-table')).RepositoriesTable;
};

const item = {
  id: 1,
  name: 'Repo',
  full_name: 'user/Repo',
  description: 'desc',
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-02T00:00:00Z',
  stargazers_count: 5,
  open_issues_count: 1,
  owner: { login: 'user', avatar_url: '', html_url: '' },
};

describe('RepositoriesTable', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders fetched repositories', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ total_count: 1, incomplete_results: false, items: [item] }),
      })
    );
    const RepositoriesTable = await load();
    render(() => <RepositoriesTable />);
    await waitFor(() => expect(screen.getByText('Repo')).toBeTruthy());
  });

  it('survives a failed request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const RepositoriesTable = await load();
    render(() => <RepositoriesTable />);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('keeps loaded items when a later page fails', async () => {
    const page1 = Array.from({ length: 50 }, (_, i) => ({ ...item, id: i + 1, name: `Repo${i + 1}` }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ total_count: 60, incomplete_results: false, items: page1 }),
      })
      .mockResolvedValue({ ok: false, status: 403 });
    vi.stubGlobal('fetch', fetchMock);
    const RepositoriesTable = await load();
    const { container } = render(() => <RepositoriesTable />);
    await waitFor(() => expect(screen.getByText('Repo1')).toBeTruthy());
    fireEvent.scroll(container.querySelector('table') as HTMLElement);
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(1), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull(), { timeout: 5000 });
    expect(screen.getByText('Repo1')).toBeTruthy();
  });
});
