import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Stepper } from './Stepper';

afterEach(() => cleanup());

describe('<Stepper />', () => {
  it('weight stepper bumps ±2.5 kg and reports kg', () => {
    const onChange = vi.fn();
    render(<Stepper label="WEIGHT" value={80} onChange={onChange} mode="kg-value" unit="kg" />);
    fireEvent.click(screen.getByRole('button', { name: /increase weight/i }));
    expect(onChange).toHaveBeenLastCalledWith(82.5);
    fireEvent.click(screen.getByRole('button', { name: /decrease weight/i }));
    expect(onChange).toHaveBeenLastCalledWith(77.5);
  });

  it('lb mode steps in 5 lb (≈2.27 kg)', () => {
    const onChange = vi.fn();
    render(<Stepper label="WEIGHT" value={100} onChange={onChange} mode="kg-value" unit="lb" />);
    fireEvent.click(screen.getByRole('button', { name: /increase weight/i }));
    // display 220.5 lb + 5 lb = 225.5 lb → 102.29 kg stored
    expect(onChange).toHaveBeenLastCalledWith(102.29);
  });

  it('reps stepper is integer; the − control disables at the floor', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Stepper label="REPS" value={1} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /decrease reps/i }));
    expect(onChange).toHaveBeenLastCalledWith(0);

    // parent stores 0 → the control clamps at the floor
    rerender(<Stepper label="REPS" value={0} onChange={onChange} />);
    const dec = screen.getByRole('button', { name: /decrease reps/i }) as HTMLButtonElement;
    expect(dec).toBeDisabled();
  });

  it('tap-to-type opens a decimal keypad input', () => {
    const onChange = vi.fn();
    render(<Stepper label="WEIGHT" value={80} onChange={onChange} mode="kg-value" unit="kg" />);
    fireEvent.click(screen.getByRole('button', { name: /edit weight/i }));
    const input = screen.getByRole('textbox', { name: /type weight/i }) as HTMLInputElement;
    expect(input).toHaveValue('80');
    expect(input.inputMode).toBe('decimal');
    fireEvent.change(input, { target: { value: '102.5' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenLastCalledWith(102.5);
  });

  it('typed garbage is rejected, not committed', () => {
    const onChange = vi.fn();
    render(<Stepper label="WEIGHT" value={80} onChange={onChange} mode="kg-value" unit="kg" />);
    fireEvent.click(screen.getByRole('button', { name: /edit weight/i }));
    const input = screen.getByRole('textbox', { name: /type weight/i });
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows the unit label for weight steppers', () => {
    render(<Stepper label="WEIGHT" value={80} onChange={vi.fn()} mode="kg-value" unit="kg" />);
    expect(screen.getByText('KG')).toBeInTheDocument();
  });
});
