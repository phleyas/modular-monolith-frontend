import { render, screen, waitFor } from '@testing-library/react';
import { RepositoriesTable } from './repositories-table';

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
    render(<RepositoriesTable />);
    await waitFor(() => expect(screen.getByText('Repo')).toBeTruthy());
  });

  it('survives a failed request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<RepositoriesTable />);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });
});
