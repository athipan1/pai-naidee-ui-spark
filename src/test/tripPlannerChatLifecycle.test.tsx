import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, MemoryRouter } from 'react-router-dom';
import TripPlanner from '@/app/pages/TripPlanner';

vi.mock('@/services/railway-api.service', () => ({
  getRailwayPlaceFacets: vi.fn(async () => ({ provinces: ['เชียงใหม่'], categories: [] })),
}));
vi.mock('@/app/pages/TripTimelineMap', () => ({ default: () => null }));
vi.mock('@/shared/hooks/useAttractionQueries', () => ({
  useAttractionDetail: (id?: string) => ({
    isLoading: false,
    data: id ? {
      id, name: id, nameLocal: id === 'first' ? 'สถานที่แรก' : 'สถานที่ที่สอง',
      province: 'เชียงใหม่', provinceEn: 'Chiang Mai',
    } : undefined,
  }),
}));

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

afterEach(() => {
  cleanup();
  if (originalScrollIntoView) {
    Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
  } else {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  }
});

function mountChat(initialEntry = '/trip-planner') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Link to="/trip-planner?place=second">Change place</Link>
        <TripPlanner currentLanguage="th" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Trip Planner chat lifecycle', () => {
  it('does not treat scrollIntoView return values as a React effect cleanup on new chat', async () => {
    // Some browser integrations return a Promise rather than undefined.
    // React must never attempt to call that return value as an effect cleanup.
    const scrollIntoView = vi.fn(() => Promise.resolve());
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    mountChat();
    fireEvent.change(screen.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' }), {
      target: { value: 'สวัสดี' },
    });
    const send = screen.getByRole('button', { name: 'ส่งข้อความ' });
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    expect(await screen.findByText('อยากไปเที่ยวจังหวัดไหนครับ?')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'เริ่มแชตใหม่' }));

    expect(screen.getByRole('heading', { name: 'อยากไปเที่ยวที่ไหน?' })).toBeVisible();
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('keeps the chat usable when the browser refuses to scroll', async () => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(() => { throw new Error('scroll refused'); }),
    });

    mountChat();
    fireEvent.change(screen.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' }), {
      target: { value: 'สวัสดี' },
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'ส่งข้อความ' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'ส่งข้อความ' }));

    expect(await screen.findByText('อยากไปเที่ยวจังหวัดไหนครับ?')).toBeVisible();
    expect(screen.getByText('สวัสดี')).toBeVisible();
  });
  it('updates the place handoff on the same route without overwriting an edited draft', async () => {
    mountChat('/trip-planner?place=first');
    const composer = screen.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
    await waitFor(() => expect(composer).toHaveValue('อยากเที่ยวเชียงใหม่ โดยสนใจ สถานที่แรก'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'เพิ่มเป็นจุดแวะที่สนใจ' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'เพิ่มเป็นจุดแวะที่สนใจ' }));
    fireEvent.change(composer, { target: { value: 'ข้อความที่ฉันกำลังพิมพ์' } });
    fireEvent.click(screen.getByRole('link', { name: 'Change place' }));
    expect(await screen.findByRole('link', { name: 'สถานที่ที่สอง' })).toBeVisible();
    expect(composer).toHaveValue('ข้อความที่ฉันกำลังพิมพ์');
    expect(screen.getByRole('button', { name: 'เพิ่มเป็นจุดแวะที่สนใจ' })).toHaveAttribute('aria-pressed', 'false');
  });

});
