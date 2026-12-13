import { fireEvent, render, screen } from '@solidjs/testing-library';
import { Input } from './input';

describe('Input', () => {
  it('forwards valid input', () => {
    const onChange = vi.fn();
    render(() => <Input value="" onChange={onChange} placeholder="City" pattern="^[A-Za-z ]+$" />);
    fireEvent.input(screen.getByLabelText('City'), { target: { value: 'Bonn' } });
    expect(onChange).toHaveBeenCalledWith('Bonn');
  });

  it('rejects input that does not match the pattern', () => {
    const onChange = vi.fn();
    render(() => <Input value="" onChange={onChange} placeholder="City" pattern="^[A-Za-z ]+$" />);
    const field = screen.getByLabelText('City') as HTMLInputElement;
    fireEvent.input(field, { target: { value: 'B0nn' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(field.value).toBe('');
  });
});
