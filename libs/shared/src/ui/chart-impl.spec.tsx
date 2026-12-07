import type { Mock } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { ChartImpl as Chart } from './chart-impl';

const instances: { render: Mock; updateOptions: Mock; destroy: Mock }[] = [];
vi.mock('apexcharts', () => ({
  default: class {
    render = vi.fn();
    updateOptions = vi.fn();
    destroy = vi.fn();
    constructor() {
      instances.push(this);
    }
  },
}));

describe('Chart', () => {
  beforeEach(() => (instances.length = 0));

  it('renders once, updates on new options and destroys on unmount', async () => {
    const { rerender, unmount } = render(<Chart options={{}} />);
    await waitFor(() => expect(instances).toHaveLength(1));
    expect(instances[0].render).toHaveBeenCalledTimes(1);

    rerender(<Chart options={{ title: { text: 'x' } }} />);
    expect(instances[0].updateOptions).toHaveBeenLastCalledWith({ title: { text: 'x' } }, false, true);

    unmount();
    await waitFor(() => expect(instances[0].destroy).toHaveBeenCalledTimes(1));
  });

  it('creates nothing when unmounted before apexcharts loads', async () => {
    render(<Chart options={{}} />).unmount();
    await new Promise(r => setTimeout(r, 50));
    expect(instances).toHaveLength(0);
  });
});
