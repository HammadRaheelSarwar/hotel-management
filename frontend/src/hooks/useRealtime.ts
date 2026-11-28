import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSupabaseClient } from '@/services/supabase';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function useRealtimeSubscription(
  channels: Array<{ channel: string; queryKeys: string[][] }>
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = getSupabaseClient();
    const channelNames = new Set(channels.map((c) => c.channel));

    // 1. Supabase Realtime listener when connected to Supabase Cloud
    let sbChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      sbChannel = supabase.channel('grand-horizon-live');
      for (const cfg of channels) {
        sbChannel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: cfg.channel },
          () => {
            cfg.queryKeys.forEach((qk) => queryClient.invalidateQueries({ queryKey: qk }));
          }
        );
      }
      sbChannel.subscribe();
    }

    // 2. Backend SSE real-time stream (works locally & on Render/Node)
    const eventSource = new EventSource(`${API_BASE}/realtime/stream`);
    eventSource.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as { channel?: string };
        if (parsed.channel && channelNames.has(parsed.channel)) {
          const match = channels.find((c) => c.channel === parsed.channel);
          match?.queryKeys.forEach((qk) => queryClient.invalidateQueries({ queryKey: qk }));
        }
      } catch {
        // ignore keepalive parse errors
      }
    };

    return () => {
      eventSource.close();
      if (supabase && sbChannel) {
        supabase.removeChannel(sbChannel);
      }
    };
  }, [queryClient, channels]);
}
