import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { CountUp } from '../components/landing/HeroIntro';

// Drives setTimeout and requestAnimationFrame from the same fake clock.
function setupClock() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
}

afterEach(() => vi.useRealTimers());

describe('CountUp', () => {
  it('shows the value immediately when the intro is off', () => {
    render(<span data-testid="n"><CountUp to={42} delay={7.3} play={false} /></span>);
    expect(screen.getByTestId('n').textContent).toBe('42');
  });

  it('reaches the value when data arrives after the intro delay', () => {
    setupClock();
    const { rerender } = render(<span data-testid="n"><CountUp to={0} delay={1} play /></span>);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.getByTestId('n').textContent).toBe('0');

    // Late data: must animate right away, not wait another `delay`.
    rerender(<span data-testid="n"><CountUp to={50} delay={1} play /></span>);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByTestId('n').textContent).toBe('50');
  });
});
