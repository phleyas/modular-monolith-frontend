import { fireEvent, render, screen } from '@testing-library/react';
import { Input } from './input';

describe('Input', () => {
  it('forwards valid input', () => {
    const onChange = vi.fn();
    render(<Input value="" onChange={onChange} placeholder="City" pattern="^[A-Za-z ]+$" />);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Bonn' } });
    expect(onChange).toHaveBeenCalledWith('Bonn');
  });

  it('rejects input that does not match the pattern', () => {
    const onChange = vi.fn();
    render(<Input value="" onChange={onChange} placeholder="City" pattern="^[A-Za-z ]+$" />);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'B0nn' } });
    expect(onChange).not.toHaveBeenCalled();
  });
});
