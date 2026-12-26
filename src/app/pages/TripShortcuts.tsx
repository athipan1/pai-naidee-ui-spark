import { CalendarDays, MessageCircle, SlidersHorizontal, Wallet } from 'lucide-react';

type Props = {
  th: boolean;
  edit: () => void;
  reply: () => void;
  itinerary?: () => void;
  budget?: () => void;
};

export function TripShortcuts({ th, edit, reply, itinerary, budget }: Props) {
  const actions = [
    { label: th ? 'แก้ไขทริป' : 'Edit trip', icon: SlidersHorizontal, go: edit },
    { label: th ? 'แผนล่าสุด' : 'Last plan', icon: CalendarDays, go: itinerary },
    { label: th ? 'ดูงบ' : 'Budget', icon: Wallet, go: budget },
    { label: th ? 'ข้อความล่าสุด' : 'Latest reply', icon: MessageCircle, go: reply },
  ];
  return (
    <nav aria-label={th ? 'ทางลัดในทริป' : 'Trip shortcuts'} className="shrink-0 border-b bg-card">
      <div className="mx-auto flex max-w-3xl gap-1 p-1">
        {actions.map(({ label, icon: Icon, go }) => go && (
          <button key={label} type="button" onClick={go}
            className="flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[12px] font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring active:bg-primary/15 motion-reduce:transition-none sm:flex-row sm:gap-2 sm:text-sm">
            <Icon aria-hidden size={16} />{label}
          </button>
        ))}
      </div>
    </nav>
  );
}
