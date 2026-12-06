import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import TripTransportCosts from '@/app/pages/TripTransportCosts';
import { FUEL_SOURCE } from '@/shared/utils/fuelReference';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function show(pilotOrigin?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  render(<QueryClientProvider client={client}><TripTransportCosts th={false} pilotOrigin={pilotOrigin} /></QueryClientProvider>);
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

it('shows just distance and calculated cost for the Rayong car pilot', async () => {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({
    status: 'success', data: { ptt: { oil_ptt_date: today, oil_ptt_gh95: '38.19' } },
  })));
  show('ระยอง');
  fireEvent.click(screen.getByRole('button', { name: 'Drive yourself' }));
  expect(fetchSpy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Car' }));
  await screen.findByText(/2,401 THB/);
  expect(fetchSpy).toHaveBeenCalledWith(FUEL_SOURCE, expect.anything());
  expect(screen.getByText('Outbound distance about 880 km')).toBeInTheDocument();
  expect(screen.queryByLabelText(/Fuel efficiency|Fuel type|Pump price/)).not.toBeInTheDocument();
  expect(screen.queryByText(/EPPO reference|38.19 THB/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Motorcycle' }));
  expect(screen.queryByText(/880 km|Estimated outbound fuel cost/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Outbound distance (km)'), { target: { value: '900' } });
  expect(screen.getByText('Outbound distance 900 km')).toBeInTheDocument();
  expect(screen.getByText(/982 THB/)).toBeInTheDocument();
});

it('keeps the distance but does not invent a cost when the feed fails', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 503 }));
  show('ระยอง');
  fireEvent.click(screen.getByRole('button', { name: 'Drive yourself' }));
  fireEvent.click(screen.getByRole('button', { name: 'Car' }));
  await screen.findByRole('button', { name: 'Retry' });
  expect(screen.getByText('Outbound distance about 880 km')).toBeInTheDocument();
  expect(screen.getByText('Fuel estimate unavailable')).toBeInTheDocument();
  expect(screen.queryByText(/Estimated outbound fuel cost/)).not.toBeInTheDocument();
});
