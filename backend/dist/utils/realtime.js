const sseClients = new Set();
export function registerRealtimeClient(res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ channel: 'system', event: 'CONNECTED', timestamp: new Date().toISOString() })}\n\n`);
    sseClients.add(res);
    res.on('close', () => {
        sseClients.delete(res);
    });
}
export function broadcastRealtimeEvent(channel, event, payload) {
    const data = {
        channel,
        event,
        payload,
        timestamp: new Date().toISOString(),
    };
    const serialized = `data: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
        try {
            client.write(serialized);
        }
        catch {
            sseClients.delete(client);
        }
    }
}
//# sourceMappingURL=realtime.js.map