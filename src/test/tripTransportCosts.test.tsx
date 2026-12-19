import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import TripTransportCosts from '@/app/pages/TripTransportCosts';
import { FUEL_SOURCE } from '@/shared/utils/fuelReference';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function show(suggestedOrigin?: string, destinationId = 'khao-sok') {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  render(<QueryClientProvider client={client}><TripTransportCosts th={false} destinationId={destinationId} suggestedOrigin={suggestedOrigin} /></QueryClientProvider>);
}

function openAllDetails(container: ParentNode = document) {
  for (const details of container.querySelectorAll('details')) details.open = true;
}

it('starts with a short summary and keeps links behind the native disclosure', () => {
  show('Rayong');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  const ticket = screen.getByRole('article', { name: 'Through coach ticket to Khao Sok' });
  expect(ticket).toHaveTextContent('Change coaches at the same terminal on one ticket');
  expect(ticket).toHaveTextContent('2 separate bookings');
  expect(ticket).toHaveTextContent('Check some fares');
  // jsdom does not implement the browser's closed-details accessibility tree.
  const disclosure = ticket.querySelector('details');
  expect(disclosure).not.toHaveAttribute('open');
  expect(disclosure?.querySelector('summary')).toHaveTextContent('Show details');
  expect(disclosure?.querySelector('summary a')).toBeNull();
  expect(disclosure).toContainElement(screen.getByRole('link', { name: /BusX:/ }));
  openAllDetails(ticket);
  expect(disclosure).toHaveAttribute('open');
  expect(screen.getByRole('article', { name: 'Flight + ground transfer' }).querySelector('details')).not.toHaveAttribute('open');
});

it('compares verified coach and flight journeys without fetching fare data', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-07T12:00:00Z'));
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'Rayong' } });
  expect(screen.getByRole('heading', { name: 'Coach + onward transport' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Flight + ground transfer' })).toBeInTheDocument();
  openAllDetails();
  expect(screen.getByText('About 621 THB per person')).toBeInTheDocument();
  expect(screen.getByText('About 400 THB per person')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Vietjet: Suvarnabhumi/ })).toHaveAttribute('href', expect.stringContaining('vietjetair.com'));
  expect(screen.getByText(/Change terminals and arrange local transport/)).toBeInTheDocument();
  expect(screen.getAllByText(/Total unavailable/)).toHaveLength(3);
  expect(screen.queryByText(/Estimated outbound total/)).not.toBeInTheDocument();
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('links the combined BusX ticket once, with the Rayong feeder clearly separate', () => {
  show('Rayong');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  const ticket = screen.getByRole('article', { name: 'Through coach ticket to Khao Sok' });
  openAllDetails(ticket);
  expect(ticket).toHaveTextContent('Two coach legs on one ticket · Krung Siam Tour');
  expect(ticket).toHaveTextContent('Change coaches at Surat Thani Bus Terminal without changing terminals');
  expect(ticket).toHaveTextContent('Book the feeder to the coach terminal separately');
  expect(ticket).toHaveTextContent('Entrance Pavilion');
  expect(screen.getByRole('link', { name: /BusX:/ })).toHaveAttribute('href', expect.stringMatching(/\/718429$/));
  expect(screen.getAllByRole('link', { name: /BusX:/ })).toHaveLength(1);
});

it('does not require a separately booked feeder when starting in Bangkok', () => {
  show('Bangkok');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  expect(screen.getByRole('article', { name: 'Through coach ticket to Khao Sok' })).not.toHaveTextContent('2 separate bookings');
  expect(screen.getByRole('article', { name: 'Through coach ticket to Khao Sok' })).not.toHaveTextContent('Book the feeder');
  const ticket = screen.getByRole('article', { name: 'Through coach ticket to Khao Sok' });
  const links = within(ticket).getAllByRole('link', { name: /See departures and current prices.*BusX/ });
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute('href', expect.stringMatching(/\/718429$/));
  expect(links[0]).toHaveAttribute('target', '_blank');
  openAllDetails(ticket);
  expect(within(ticket).queryByRole('link', { name: /BusX:/ })).not.toBeInTheDocument();
});

it('keeps the links without displaying expired estimates', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-06T00:00:00+07:00'));
  show('Rayong');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  openAllDetails();
  expect(screen.queryByText(/About \d+ THB/)).not.toBeInTheDocument();
  expect(screen.getAllByRole('link')).toHaveLength(8);
});

it('reuses the same public transport hubs for Donsak, and does not invent options for an unknown origin', () => {
  show('Bangkok', 'donsak-seatran');
  fireEvent.click(screen.getByRole('button', { name: 'Public transport' }));
  openAllDetails();
  expect(screen.getAllByText(/ → Seatran Donsak Pier/)).toHaveLength(3);
  expect(screen.getByRole('article',{name:'Rail + onward transport'})).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'Bueng Kan' } });
  expect(screen.getByRole('status')).toHaveTextContent(/complete route for these places/);
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByRole('link',{name:'Search BKS coaches'})).toHaveAttribute('href','https://tstweb.transport.co.th/Home');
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
