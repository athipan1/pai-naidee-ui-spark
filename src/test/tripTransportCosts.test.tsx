import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import TripTransportCosts from '@/app/pages/TripTransportCosts';
import { FUEL_SOURCE } from '@/shared/utils/fuelReference';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  render(<QueryClientProvider client={client}><TripTransportCosts th={false} /></QueryClientProvider>);
}

it('does not fetch pricing for public transport and hands off to the named seller', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'Rayong' } });
  expect(screen.getByText(/Live fares are not available/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /check 12Go/ })).toHaveAttribute('href', 'https://12go.asia/en/travel/bangkok/khao-sok');
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('loads a dated reference only after choosing a vehicle and keeps manual overrides separate', async () => {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({
    status: 'success', data: { ptt: { oil_ptt_date: today, oil_ptt_gh95: '38.19' } },
  })));
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Drive yourself' }));
  expect(fetchSpy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Car' }));
  await screen.findByText(/38.19 THB\/L/);
  expect(fetchSpy).toHaveBeenCalledWith(FUEL_SOURCE, expect.anything());
  fireEvent.change(screen.getByLabelText('Outbound distance (km)'), { target: { value: '880' } });
  expect(screen.getByText(/2,401 THB/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Pump price (optional override)'), { target: { value: '35' } });
  expect(screen.getByText(/2,200 THB \(your pump price\)/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Motorcycle' }));
  expect(screen.queryByText(/Estimated outbound fuel cost/)).not.toBeInTheDocument();
});
