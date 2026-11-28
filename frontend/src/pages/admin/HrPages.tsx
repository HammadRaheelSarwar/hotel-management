import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function EmployeesPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', departmentId: '', salary: 4200 });

  const { data: employees = [], refetch } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: () => apiRequest<Array<{ id: string; employee_code: string; full_name: string; email: string; phone: string; department_name: string; position_title: string; salary: string; employment_status: string }>>('/employees'),
  });
  const { data: departments = [] } = useQuery({
    queryKey: ['admin-departments'],
    queryFn: () => apiRequest<Array<{ id: string; name: string }>>('/departments'),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/employees', {
        method: 'POST',
        body: JSON.stringify({ ...form, departmentId: form.departmentId || departments[0]?.id }),
      });
      toast.success('Employee onboarded');
      setAddOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add employee');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Human Resources</p>
          <h1 className="font-serif text-4xl text-[#292522]">Hotel Staff Directory ({employees.length})</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Employee</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Monthly Salary</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-mono text-xs">{e.employee_code}</TableCell>
                <TableCell className="font-medium">{e.full_name}</TableCell>
                <TableCell className="text-xs">{e.department_name}</TableCell>
                <TableCell className="text-xs">{e.email}</TableCell>
                <TableCell className="font-medium">{formatCurrency(e.salary)}</TableCell>
                <TableCell><Badge variant="success">{e.employment_status}</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Onboard Employee</DialogTitle></DialogHeader>
          <form onSubmit={handleAdd} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Full Name</Label><Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1" /></div>
              <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" /></div>
              <div><Label>Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" /></div>
              <div>
                <Label>Department</Label>
                <select value={form.departmentId || departments[0]?.id || ''} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div><Label>Salary ($)</Label><Input type="number" required value={form.salary} onChange={(e) => setForm({ ...form, salary: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <Button type="submit" className="w-full">Save Employee</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function DepartmentsPage() {
  const { data: departments = [], refetch } = useQuery({
    queryKey: ['admin-departments'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; code: string; description: string; employee_count: number }>>('/departments'),
  });
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  const addDept = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/departments', { method: 'POST', body: JSON.stringify({ name, code }) });
    toast.success('Department created');
    setName('');
    setCode('');
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Organization Structure</p>
        <h1 className="font-serif text-4xl text-[#292522]">Hotel Departments</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {departments.map((d) => (
          <div key={d.id} className="bg-white border border-[#E8DFD1] p-5 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] uppercase tracking-widest text-[#C4A16A]">{d.code}</span>
              <Badge variant="gold"><Users className="w-3 h-3 mr-1" /> {d.employee_count}</Badge>
            </div>
            <h2 className="font-serif text-2xl">{d.name}</h2>
            <p className="text-xs text-[#8D8983]">{d.description}</p>
          </div>
        ))}
      </div>
      <form onSubmit={addDept} className="bg-white border border-[#E8DFD1] p-5 flex flex-wrap gap-3 items-end max-w-2xl">
        <div className="flex-1"><Label>New Department Name</Label><Input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1" /></div>
        <div className="w-36"><Label>Code</Label><Input required value={code} onChange={(e) => setCode(e.target.value)} className="mt-1" placeholder="EVENTS" /></div>
        <Button type="submit">Create</Button>
      </form>
    </div>
  );
}

export function AttendancePage() {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const { data, refetch } = useQuery({
    queryKey: ['admin-attendance', date],
    queryFn: () =>
      apiRequest<{
        attendance: Array<{ id: string; employee_code: string; full_name: string; department_name: string; status: string; hours_worked: string }>;
        leaves: Array<{ id: string; full_name: string; leave_type: string; start_date: string; end_date: string; days_count: number; status: string }>;
      }>(`/attendance?date=${date}`),
  });

  const handleLeave = async (id: string, status: 'approved' | 'rejected') => {
    await apiRequest(`/attendance/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success(`Leave ${status}`);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Workforce Scheduling</p>
          <h1 className="font-serif text-4xl text-[#292522]">Shifts, Attendance &amp; Leaves</h1>
        </div>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44 bg-white" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E8DFD1]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Hours</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.attendance || []).map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="text-xs font-mono">{a.employee_code}</TableCell>
                  <TableCell>{a.full_name}</TableCell>
                  <TableCell className="text-xs">{a.department_name}</TableCell>
                  <TableCell><Badge variant={a.status === 'present' ? 'success' : 'warning'}>{a.status}</Badge></TableCell>
                  <TableCell>{a.hours_worked}h</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="lg:col-span-4 bg-white border border-[#E8DFD1] p-5 space-y-3">
          <h2 className="font-serif text-2xl">Leave Requests</h2>
          {(data?.leaves || []).length === 0 ? (
            <p className="text-xs text-[#8D8983]">No pending leave applications.</p>
          ) : (
            (data?.leaves || []).map((l) => (
              <div key={l.id} className="border-b border-[#E8DFD1] pb-2 text-xs space-y-1">
                <p className="font-semibold">{l.full_name} ({l.leave_type})</p>
                <p className="text-[#8D8983]">{formatDate(l.start_date)} &rarr; {formatDate(l.end_date)} ({l.days_count}d)</p>
                {l.status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" onClick={() => handleLeave(l.id, 'approved')}>Approve</Button>
                    <Button size="sm" variant="destructive" onClick={() => handleLeave(l.id, 'rejected')}>Reject</Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function PayrollPage() {
  const { data: payroll = [], refetch } = useQuery({
    queryKey: ['admin-payroll'],
    queryFn: () =>
      apiRequest<Array<{ id: string; employee_code: string; full_name: string; department_name: string; pay_period_start: string; pay_period_end: string; base_salary: string; tax_withheld: string; net_salary: string; status: string }>>(
        '/payroll'
      ),
  });

  const generateRun = async () => {
    const start = new Date();
    start.setDate(1);
    const end = new Date();
    try {
      await apiRequest('/payroll/generate', {
        method: 'POST',
        body: JSON.stringify({
          payPeriodStart: start.toISOString().slice(0, 10),
          payPeriodEnd: end.toISOString().slice(0, 10),
        }),
      });
      toast.success('Current month payroll generated');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payroll already generated for this period');
    }
  };

  const disburse = async (id: string) => {
    await apiRequest(`/payroll/${id}/pay`, { method: 'PATCH' });
    toast.success('Salary disbursed & posted to Expenses');
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Compensation &amp; Ledger</p>
          <h1 className="font-serif text-4xl text-[#292522]">Payroll Management</h1>
        </div>
        <Button onClick={generateRun}>Generate Current Period Payroll</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Period</TableHead>
              <TableHead>Base</TableHead>
              <TableHead>Tax</TableHead>
              <TableHead>Net Pay</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payroll.map((p) => (
              <TableRow key={p.id}>
                <TableCell><span className="font-medium">{p.full_name}</span> <span className="text-xs text-[#8D8983]">({p.department_name})</span></TableCell>
                <TableCell className="text-xs">{formatDate(p.pay_period_start)} &rarr; {formatDate(p.pay_period_end)}</TableCell>
                <TableCell>{formatCurrency(p.base_salary)}</TableCell>
                <TableCell>{formatCurrency(p.tax_withheld)}</TableCell>
                <TableCell className="font-semibold">{formatCurrency(p.net_salary)}</TableCell>
                <TableCell><Badge variant={p.status === 'paid' ? 'success' : 'gold'}>{p.status}</Badge></TableCell>
                <TableCell>
                  {p.status !== 'paid' && (
                    <Button size="sm" onClick={() => disburse(p.id)}>Pay &amp; Post Expense</Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
