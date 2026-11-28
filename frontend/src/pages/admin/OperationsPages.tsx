import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Plus, Sparkles, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { useRealtimeSubscription } from '@/hooks/useRealtime';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface HousekeepingTask {
  id: string;
  room_id: string;
  room_number: string;
  category_name: string;
  task_type: string;
  priority: string;
  status: string;
  assigned_to: string | null;
  assigned_name: string | null;
  notes: string | null;
  lost_and_found_notes: string | null;
  checklist: Array<{ id: string; item_label: string; is_completed: boolean }>;
}

export function HousekeepingPage() {
  useRealtimeSubscription([{ channel: 'housekeeping_tasks', queryKeys: [['admin-housekeeping']] }]);

  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ roomId: '', taskType: 'daily_refresh', priority: 'normal', assignedTo: '', notes: '' });

  const { data: tasks = [], refetch } = useQuery({
    queryKey: ['admin-housekeeping'],
    queryFn: () => apiRequest<HousekeepingTask[]>('/housekeeping'),
  });
  const { data: rooms = [] } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiRequest<Array<{ id: string; room_number: string; status: string }>>('/rooms'),
  });
  const { data: employees = [] } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: () => apiRequest<Array<{ id: string; full_name: string; department_code: string }>>('/employees'),
  });

  const hkStaff = employees.filter((e) => e.department_code === 'HOUSEKEEPING');

  const updateTask = async (id: string, payload: Record<string, unknown>) => {
    try {
      await apiRequest(`/housekeeping/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      toast.success('Housekeeping updated');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/housekeeping', {
        method: 'POST',
        body: JSON.stringify({
          roomId: form.roomId || rooms[0]?.id,
          taskType: form.taskType,
          priority: form.priority,
          assignedTo: form.assignedTo || undefined,
          notes: form.notes || undefined,
        }),
      });
      toast.success('Cleaning task dispatched');
      setNewOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create task');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Room Readiness Workflow</p>
          <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2">
            <Sparkles className="w-7 h-7 text-[#C4A16A]" /> Housekeeping Dispatch
          </h1>
        </div>
        <Button onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Assign Cleaning Task</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {tasks.map((t) => (
          <div key={t.id} className="bg-white border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-serif text-2xl text-[#292522]">Room {t.room_number} ({t.category_name})</h2>
                <p className="text-[11px] uppercase tracking-wider text-[#C4A16A]">{t.task_type.replace('_', ' ')} • {t.priority}</p>
              </div>
              <Badge variant={t.status === 'ready' || t.status === 'clean' ? 'success' : 'warning'}>{t.status.replace('_', ' ')}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={t.assigned_to || ''}
                onChange={(e) => updateTask(t.id, { assignedTo: e.target.value || null, status: e.target.value && t.status === 'dirty' ? 'assigned' : t.status })}
                className="h-9 border border-[#E8DFD1] bg-[#F6F2EB] px-2 text-xs"
              >
                <option value="">Unassigned</option>
                {(hkStaff.length ? hkStaff : employees).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                ))}
              </select>
              <select
                value={t.status}
                onChange={(e) => updateTask(t.id, { status: e.target.value })}
                className="h-9 border border-[#E8DFD1] bg-[#F6F2EB] px-2 text-xs"
              >
                <option value="dirty">Dirty</option>
                <option value="assigned">Cleaning Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="inspection">Inspection</option>
                <option value="clean">Clean</option>
                <option value="ready">Ready / Inspected</option>
              </select>
            </div>

            {t.checklist.length > 0 && (
              <div className="space-y-1.5 border-t border-[#E8DFD1] pt-3">
                {t.checklist.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={c.is_completed}
                      onChange={(e) => updateTask(t.id, { checklistUpdates: [{ id: c.id, isCompleted: e.target.checked }] })}
                      className="accent-[#C4A16A]"
                    />
                    <span className={c.is_completed ? 'line-through text-[#8D8983]' : 'text-[#292522]'}>
                      <CheckSquare className="w-3 h-3 inline mr-1 text-[#C4A16A]" />{c.item_label}
                    </span>
                  </label>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E8DFD1]">
              <span className="text-[#8D8983]">{t.lost_and_found_notes ? `Lost & Found: ${t.lost_and_found_notes}` : t.notes || 'Standard protocol'}</span>
              <button
                type="button"
                className="text-[#C4A16A] hover:underline"
                onClick={() => {
                  const lf = window.prompt('Lost & Found note:', t.lost_and_found_notes || '');
                  if (lf !== null) updateTask(t.id, { lostAndFoundNotes: lf });
                }}
              >
                Lost &amp; Found
              </button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign Housekeeping Task</DialogTitle></DialogHeader>
          <form onSubmit={createTask} className="space-y-4">
            <div>
              <Label>Room</Label>
              <select value={form.roomId || rooms[0]?.id || ''} onChange={(e) => setForm({ ...form, roomId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number} ({r.status})</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Task Type</Label>
                <select value={form.taskType} onChange={(e) => setForm({ ...form, taskType: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  <option value="turnover">Turnover</option>
                  <option value="daily_refresh">Daily Refresh</option>
                  <option value="deep_clean">Deep Clean</option>
                  <option value="inspection">Inspection</option>
                  <option value="turndown">Evening Turndown</option>
                </select>
              </div>
              <div>
                <Label>Assign Attendant</Label>
                <select value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  <option value="">Unassigned</option>
                  {(hkStaff.length ? hkStaff : employees).map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              </div>
            </div>
            <div><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Dispatch Task</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function MaintenancePage() {
  const [newOpen, setNewOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [form, setForm] = useState({ roomId: '', equipmentName: '', location: '', issueDescription: '', priority: 'normal', estimatedCost: 150, blockRoom: false });

  const { data: requests = [], refetch } = useQuery({
    queryKey: ['admin-maintenance'],
    queryFn: () =>
      apiRequest<Array<{ id: string; request_number: string; room_number: string | null; equipment_name: string | null; location: string; issue_description: string; priority: string; status: string; assigned_technician_id?: string | null; technician_name: string | null; actual_cost: string; estimated_cost: string }>>(
        '/maintenance'
      ),
  });
  const { data: rooms = [] } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiRequest<Array<{ id: string; room_number: string }>>('/rooms'),
  });
  const { data: employees = [] } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: () => apiRequest<Array<{ id: string; full_name: string; department_code: string }>>('/employees'),
  });

  const engStaff = employees.filter((e) => e.department_code === 'MAINT' || e.department_code === 'HK');
  const techOptions = engStaff.length ? engStaff : employees;

  const createOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/maintenance', {
        method: 'POST',
        body: JSON.stringify({ ...form, roomId: form.roomId || undefined }),
      });
      toast.success('Maintenance work order logged');
      setNewOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to log request');
    }
  };

  const assignTech = async (id: string, assignedTechnicianId: string) => {
    if (!assignedTechnicianId) return;
    await apiRequest(`/maintenance/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ assignedTechnicianId, status: 'assigned' }),
    });
    toast.success('Technician assigned');
    refetch();
  };

  const updateOrder = async (id: string, status: string) => {
    let actionTaken: string | undefined;
    let actualCost: number | undefined;
    if (status === 'completed') {
      actionTaken = window.prompt('Resolution / work performed:') || 'Repaired and verified';
      const costStr = window.prompt('Actual repair cost ($):', '120');
      actualCost = costStr ? Number(costStr) : 0;
    }
    await apiRequest(`/maintenance/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, actionTaken, actualCost }),
    });
    toast.success(`Work order ${status}`);
    refetch();
  };

  const filteredRequests = requests.filter((m) => {
    const matchStatus = statusFilter === 'all' || m.status === statusFilter;
    const matchPrio = priorityFilter === 'all' || m.priority === priorityFilter;
    return matchStatus && matchPrio;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Engineering &amp; Facilities</p>
          <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2">
            <Wrench className="w-7 h-7 text-[#C4A16A]" /> Maintenance Work Orders ({filteredRequests.length})
          </h1>
        </div>
        <Button onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Log Maintenance Issue</Button>
      </div>

      <div className="bg-white border border-[#E8DFD1] p-4 flex flex-wrap gap-3 items-center">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 border border-[#E8DFD1] bg-white px-3 text-xs">
          <option value="all">All Statuses</option>
          <option value="reported">Reported</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="waiting_for_parts">Waiting for Parts</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="h-9 border border-[#E8DFD1] bg-white px-3 text-xs">
          <option value="all">All Priorities</option>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredRequests.map((m) => (
          <div key={m.id} className="bg-white border border-[#E8DFD1] p-5 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#C4A16A]">{m.request_number} • {m.priority}</p>
                <h2 className="font-serif text-2xl">{m.location}</h2>
                {m.equipment_name && <p className="text-xs text-[#514238]">{m.equipment_name}</p>}
              </div>
              <Badge variant={m.status === 'completed' ? 'success' : m.priority === 'critical' ? 'danger' : 'warning'}>
                {m.status.replace('_', ' ')}
              </Badge>
            </div>
            <p className="text-xs text-[#514238]">{m.issue_description}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8DFD1] text-xs">
              <span>Est: {formatCurrency(m.estimated_cost)} • Actual: {formatCurrency(m.actual_cost)}</span>
              <div className="flex gap-2">
                <select
                  value={m.assigned_technician_id || ''}
                  onChange={(e) => assignTech(m.id, e.target.value)}
                  className="h-8 border border-[#E8DFD1] bg-white px-2 max-w-[160px]"
                  aria-label="Assign technician"
                >
                  <option value="">{m.technician_name || 'Assign Tech...'}</option>
                  {techOptions.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
                <select value={m.status} onChange={(e) => updateOrder(m.id, e.target.value)} className="h-8 border border-[#E8DFD1] bg-[#F6F2EB] px-2">
                  <option value="reported">Reported</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="waiting_for_parts">Waiting for Parts</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Maintenance Work Order</DialogTitle></DialogHeader>
          <form onSubmit={createOrder} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Room (Optional)</Label>
                <select value={form.roomId} onChange={(e) => setForm({ ...form, roomId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  <option value="">General Property</option>
                  {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number}</option>)}
                </select>
              </div>
              <div>
                <Label>Priority</Label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="critical">Critical (Hold Room)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Location</Label><Input required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="mt-1" placeholder="e.g. Suite 502 Bath" /></div>
              <div><Label>Equipment</Label><Input value={form.equipmentName} onChange={(e) => setForm({ ...form, equipmentName: e.target.value })} className="mt-1" placeholder="HVAC / Fixture" /></div>
            </div>
            <div><Label>Issue Description</Label><Input required value={form.issueDescription} onChange={(e) => setForm({ ...form, issueDescription: e.target.value })} className="mt-1" /></div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.blockRoom} onChange={(e) => setForm({ ...form, blockRoom: e.target.checked })} className="accent-[#C4A16A]" />
              <span>Place room on Maintenance Hold</span>
            </label>
            <Button type="submit" className="w-full">Submit Work Order ({employees.length} Staff)</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
