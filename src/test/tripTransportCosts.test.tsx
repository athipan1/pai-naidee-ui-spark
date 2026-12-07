import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import TripTransportCosts from '@/app/pages/TripTransportCosts';
import { FUEL_SOURCE } from '@/shared/utils/fuelReference';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function show(suggestedOrigin?: string, destinationId = 'khao-sok') {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  render(<QueryClientProvider client={client}><TripTransportCosts th={false} destinationId={destinationId} suggestedOrigin={suggestedOrigin} /></QueryClientProvider>);
}

it('compares verified coach and flight journeys without fetching fare data', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-07T12:00:00Z'));
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'Rayong' } });
  expect(screen.getByRole('heading', { name: 'Coach + onward transport' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Flight + ground transfer' })).toBeInTheDocument();
  expect(screen.getByText('About 621 THB per person')).toBeInTheDocument();
  expect(screen.getByText('About 400 THB per person')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Vietjet: Suvarnabhumi/ })).toHaveAttribute('href', expect.stringContaining('vietjetair.com'));
  expect(screen.getByText(/Change terminals and arrange local transport/)).toBeInTheDocument();
  expect(screen.getAllByText(/Total unavailable/)).toHaveLength(2);
  expect(screen.queryByText(/Estimated outbound total/)).not.toBeInTheDocument();
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('keeps the links without displaying expired estimates', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-06T00:00:00+07:00'));
  show('Rayong');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  expect(screen.queryByText(/About \d+ THB/)).not.toBeInTheDocument();
  expect(screen.getAllByRole('link')).toHaveLength(6);
});

it('reuses the same public transport hubs for Donsak, and does not invent options for an unknown origin', () => {
  show('Bangkok', 'donsak-seatran');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  expect(screen.getAllByText(/ → Seatran Donsak Pier/)).toHaveLength(2);
  fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'Chiang Mai' } });
  expect(screen.getByRole('status')).toHaveTextContent('No complete route');
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

it('does not apply the Khao Sok road distance to another destination', () => {
  show('Rayong', 'donsak-seatran');
  fireEvent.click(screen.getByRole('button', { name: 'Drive yourself' }));
  fireEvent.click(screen.getByRole('button', { name: 'Car' }));
  expect(screen.getByLabelText('Outbound distance (km)')).toBeInTheDocument();
  expect(screen.queryByText(/880 km/)).not.toBeInTheDocument();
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
