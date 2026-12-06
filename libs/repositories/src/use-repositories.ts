import { useCallback, useRef, useState } from 'react';
import { getMostStarredRepositories } from './data/github-api';
import { GithubRepository } from './data/github-api-response';

const lastYearDate = (() => {
  const date = new Date();
  date.setDate(date.getDate() - 365);
  return date.toISOString().slice(0, 10);
})();

export function useRepositories() {
  const [repositories, setRepositories] = useState<GithubRepository[]>([]);
  const [isLoading, setLoading] = useState(false);
  const page = useRef(1);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const response = await getMostStarredRepositories(lastYearDate, page.current);
      setRepositories(prev => prev.concat(response.items));
      page.current++;
    } catch (error) {
      console.error('Error fetching repositories:', error);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  return { repositories, isLoading, load };
}
