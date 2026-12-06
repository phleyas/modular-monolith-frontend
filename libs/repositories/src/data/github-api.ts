import { GithubApiResponse } from './github-api-response';

const API_URL = 'https://api.github.com/search/repositories';

/**
 * Fetches the most starred repositories created after the given date.
 * @param startDate Date string in YYYY-MM-DD format
 * @param page number starting from 1
 */
export async function getMostStarredRepositories(startDate: string, page = 1): Promise<GithubApiResponse> {
  const params = new URLSearchParams({
    q: `created:>${startDate}`,
    sort: 'stars',
    order: 'desc',
    per_page: '50',
    page: String(page),
  });
  const res = await fetch(`${API_URL}?${params}`);
  if (!res.ok) throw new Error(`GitHub API responded with ${res.status}`);
  const { total_count, incomplete_results, items }: GithubApiResponse = await res.json();

  return {
    total_count,
    incomplete_results,
    items: items.map(item => ({
      id: item.id,
      name: item.name,
      full_name: item.full_name,
      description: item.description,
      created_at: new Date(item.created_at).toLocaleDateString(),
      updated_at: new Date(item.updated_at).toLocaleDateString(),
      owner: { login: item.owner.login, avatar_url: item.owner.avatar_url, html_url: item.owner.html_url },
      stargazers_count: item.stargazers_count,
      open_issues_count: item.open_issues_count,
    })),
  };
}
