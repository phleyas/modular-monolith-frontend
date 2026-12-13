import { fireEvent, render, screen } from '@solidjs/testing-library';
import { Table } from './table';

describe('Table', () => {
  it('derives headers and cells from the data by default', () => {
    render(() => <Table data={[{ name: 'a', count: 2 }]} />);
    expect(screen.getByText('name')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('fires onNearEnd when scrolled to the end', () => {
    const onNearEnd = vi.fn();
    render(() => <Table data={[{ a: 1 }]} onNearEnd={onNearEnd} />);
    fireEvent.scroll(screen.getByRole('table'));
    expect(onNearEnd).toHaveBeenCalled();
  });
});
