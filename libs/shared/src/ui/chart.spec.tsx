import type { Mock } from 'vitest';
import { createSignal, flush } from 'solid-js';
import { render, waitFor } from '@solidjs/testing-library';
import { Chart } from './chart';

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
    const [options, setOptions] = createSignal({});
    const { unmount } = render(() => <Chart options={options()} />);
    await waitFor(() => expect(instances).toHaveLength(1));
    expect(instances[0].render).toHaveBeenCalledTimes(1);

    setOptions({ title: { text: 'x' } });
    flush();
    expect(instances[0].updateOptions).toHaveBeenLastCalledWith({ title: { text: 'x' } }, false, true);

    unmount();
    await waitFor(() => expect(instances[0].destroy).toHaveBeenCalledTimes(1));
  });

  it('creates nothing when unmounted before apexcharts loads', async () => {
    render(() => <Chart options={{}} />).unmount();
    await new Promise(r => setTimeout(r, 50));
    expect(instances).toHaveLength(0);
  });
});
