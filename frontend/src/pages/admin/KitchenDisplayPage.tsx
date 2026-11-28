import { useQuery } from '@tanstack/react-query';
import { ChefHat, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { useRealtimeSubscription } from '@/hooks/useRealtime';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface KitchenOrder {
  id: string;
  order_number: string;
  table_or_room_label: string;
  status: 'new' | 'accepted' | 'preparing' | 'ready' | 'served';
  priority: 'normal' | 'high' | 'rush';
  estimated_minutes: number;
  notes: string | null;
  created_at: string;
  items: Array<{ id: string; item_name: string; quantity: number; notes: string | null }>;
}

const COLUMNS: Array<{
  key: KitchenOrder['status'];
  title: string;
  nextStatus?: KitchenOrder['status'];
  actionLabel?: string;
}> = [
  { key: 'new', title: 'New Orders', nextStatus: 'accepted', actionLabel: 'Accept Order' },
  { key: 'accepted', title: 'Accepted', nextStatus: 'preparing', actionLabel: 'Start Prep' },
  { key: 'preparing', title: 'Preparing', nextStatus: 'ready', actionLabel: 'Mark Ready' },
  { key: 'ready', title: 'Ready', nextStatus: 'served', actionLabel: 'Mark Served' },
  { key: 'served', title: 'Served' },
];

export function KitchenDisplayPage() {
  useRealtimeSubscription([
    { channel: 'kitchen_orders', queryKeys: [['admin-kitchen']] },
    { channel: 'orders', queryKeys: [['admin-kitchen']] },
  ]);

  const { data: tickets = [], refetch } = useQuery({
    queryKey: ['admin-kitchen'],
    queryFn: () => apiRequest<KitchenOrder[]>('/kitchen/orders'),
    refetchInterval: 10000,
  });

  const advanceTicket = async (id: string, status: KitchenOrder['status']) => {
    try {
      await apiRequest(`/kitchen/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(`Ticket moved to ${status.toUpperCase()}`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update kitchen ticket');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Real-Time Culinary Dispatch</p>
          <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-3">
            <ChefHat className="w-8 h-8 text-[#C4A16A]" /> Kitchen Display System (KDS)
          </h1>
        </div>
        <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] uppercase tracking-[0.18em]">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Live Sync Active
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
        {COLUMNS.map((col) => {
          const colTickets = tickets.filter((t) => t.status === col.key);
          return (
            <div key={col.key} className="bg-[#E8DFD1]/55 border border-[#E8DFD1] p-3 space-y-3 min-h-[480px]">
              <div className="flex items-center justify-between border-b border-[#C4A16A]/40 pb-2">
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#292522]">{col.title}</h2>
                <Badge variant="dark">{colTickets.length}</Badge>
              </div>

              <div className="space-y-3">
                {colTickets.map((t) => (
                  <div
                    key={t.id}
                    className={`bg-white border p-3.5 space-y-2.5 shadow-subtle ${
                      t.priority === 'rush' ? 'border-rose-500 border-l-4' : 'border-[#E8DFD1]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-[#292522]">{t.order_number}</p>
                        <p className="text-xs text-[#C4A16A] font-medium">{t.table_or_room_label}</p>
                      </div>
                      <Badge variant={t.priority === 'rush' ? 'danger' : t.priority === 'high' ? 'warning' : 'default'}>
                        {t.priority}
                      </Badge>
                    </div>

                    <div className="text-[11px] text-[#8D8983] flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> {new Date(t.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Est {t.estimated_minutes}m
                    </div>

                    <ul className="space-y-1.5 border-y border-[#E8DFD1]/70 py-2 text-xs">
                      {t.items.map((item) => (
                        <li key={item.id}>
                          <span className="font-semibold text-[#292522]">{item.quantity}x</span> {item.item_name}
                          {item.notes && <p className="text-[10px] text-rose-700 italic">Note: {item.notes}</p>}
                        </li>
                      ))}
                    </ul>

                    {t.notes && <p className="text-[11px] bg-[#F6F2EB] p-2 text-[#514238]">{t.notes}</p>}

                    {col.nextStatus && col.actionLabel && (
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => advanceTicket(t.id, col.nextStatus!)}
                      >
                        {col.actionLabel}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
