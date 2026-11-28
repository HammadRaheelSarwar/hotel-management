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
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [editEmp, setEditEmp] = useState<{ id: string; full_name: string; phone: string; department_id?: string; salary: string; employment_status: string } | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', phone: '', departmentId: '', salary: 4200, employmentStatus: 'active' });
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', departmentId: '', salary: 4200 });

  const { data: employees = [], refetch } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: () => apiRequest<Array<{ id: string; employee_code: string; full_name: string; email: string; phone: string; department_id?: string; department_name: string; position_title: string; salary: string; employment_status: string }>>('/employees'),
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

  const openEdit = (emp: typeof employees[number]) => {
    setEditEmp(emp);
    setEditForm({
      fullName: emp.full_name,
      phone: emp.phone,
      departmentId: emp.department_id || departments.find((d) => d.name === emp.department_name)?.id || departments[0]?.id || '',
      salary: Number(emp.salary),
      employmentStatus: emp.employment_status,
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp) return;
    try {
      await apiRequest(`/employees/${editEmp.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      toast.success('Employee updated');
      setEditEmp(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update employee');
    }
  };

  const filteredEmployees = employees.filter((e) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || e.full_name.toLowerCase().includes(q) || e.employee_code.toLowerCase().includes(q) || e.email.toLowerCase().includes(q);
    const matchDept = !deptFilter || e.department_name === deptFilter;
    return matchQ && matchDept;
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Human Resources</p>
          <h1 className="font-serif text-4xl text-[#292522]">Hotel Staff Directory ({filteredEmployees.length})</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Employee</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1] p-4 flex flex-wrap gap-3">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, code, email..." className="flex-1 min-w-[200px]" />
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="h-10 border border-[#E8DFD1] bg-white px-3 text-xs">
          <option value="">All Departments</option>
          {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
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
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEmployees.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-mono text-xs">{e.employee_code}</TableCell>
                <TableCell className="font-medium">{e.full_name}</TableCell>
                <TableCell className="text-xs">{e.department_name}</TableCell>
                <TableCell className="text-xs">{e.email}</TableCell>
                <TableCell className="font-medium">{formatCurrency(e.salary)}</TableCell>
                <TableCell><Badge variant={e.employment_status === 'active' ? 'success' : 'warning'}>{e.employment_status}</Badge></TableCell>
                <TableCell>
                  <Button size="sm" variant="outline" onClick={() => openEdit(e)}>Edit</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={Boolean(editEmp)} onOpenChange={(o) => !o && setEditEmp(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Update Employee — {editEmp?.full_name}</DialogTitle></DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Full Name</Label><Input required value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className="mt-1" /></div>
              <div><Label>Phone</Label><Input required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="mt-1" /></div>
              <div>
                <Label>Department</Label>
                <select value={editForm.departmentId} onChange={(e) => setEditForm({ ...editForm, departmentId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div><Label>Salary ($)</Label><Input type="number" required value={editForm.salary} onChange={(e) => setEditForm({ ...editForm, salary: Number(e.target.value) })} className="mt-1" /></div>
              <div className="col-span-2">
                <Label>Employment Status</Label>
                <select value={editForm.employmentStatus} onChange={(e) => setEditForm({ ...editForm, employmentStatus: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                </select>
              </div>
            </div>
            <Button type="submit" className="w-full">Save Changes</Button>
          </form>
        </DialogContent>
      </Dialog>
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
  const [attOpen, setAttOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [attForm, setAttForm] = useState({ employeeId: '', status: 'present' as 'present' | 'late' | 'absent' | 'half_day' | 'on_leave', hoursWorked: 8, notes: '' });
  const [leaveForm, setLeaveForm] = useState({ employeeId: '', leaveType: 'annual' as 'annual' | 'sick' | 'emergency' | 'unpaid' | 'maternity' | 'paternity', startDate: today, endDate: today, daysCount: 1, reason: '' });

  const { data: employees = [] } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: () => apiRequest<Array<{ id: string; full_name: string; employee_code: string }>>('/employees'),
  });

  const { data, refetch } = useQuery({
    queryKey: ['admin-attendance', date],
    queryFn: () =>
      apiRequest<{
        attendance: Array<{ id: string; employee_code: string; full_name: string; department_name: string; status: string; hours_worked: string }>;
        shifts?: Array<{ id: string; name: string; start_time: string; end_time: string }>;
        leaves: Array<{ id: string; full_name: string; leave_type: string; start_date: string; end_date: string; days_count: number; status: string }>;
      }>(`/attendance?date=${date}`),
  });

  const handleLeave = async (id: string, status: 'approved' | 'rejected') => {
    await apiRequest(`/attendance/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success(`Leave ${status}`);
    refetch();
  };

  const recordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/attendance', {
        method: 'POST',
        body: JSON.stringify({
          ...attForm,
          employeeId: attForm.employeeId || employees[0]?.id,
          attendanceDate: date,
        }),
      });
      toast.success('Attendance logged');
      setAttOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record attendance');
    }
  };

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/attendance/leaves', {
        method: 'POST',
        body: JSON.stringify({
          ...leaveForm,
          employeeId: leaveForm.employeeId || employees[0]?.id,
        }),
      });
      toast.success('Leave application submitted');
      setLeaveOpen(false);
      setLeaveForm({ ...leaveForm, reason: '' });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit leave');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Workforce Scheduling</p>
          <h1 className="font-serif text-4xl text-[#292522]">Shifts, Attendance &amp; Leaves</h1>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40 bg-white" />
          <Button variant="outline" onClick={() => setAttOpen(true)}>+ Log Attendance</Button>
          <Button onClick={() => setLeaveOpen(true)}>+ Request Leave</Button>
        </div>
      </div>

      {(data?.shifts || []).length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {(data?.shifts || []).map((s) => (
            <div key={s.id} className="bg-white border border-[#E8DFD1] p-3.5">
              <p className="font-serif text-lg text-[#292522]">{s.name}</p>
              <p className="text-[11px] text-[#8D8983]">{s.start_time.slice(0, 5)} &ndash; {s.end_time.slice(0, 5)}</p>
            </div>
          ))}
        </div>
      )}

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
            <p className="text-xs text-[#8D8983]">No leave applications found.</p>
          ) : (
            (data?.leaves || []).map((l) => (
              <div key={l.id} className="border-b border-[#E8DFD1] pb-2 text-xs space-y-1">
                <div className="flex justify-between items-center">
                  <p className="font-semibold">{l.full_name} ({l.leave_type})</p>
                  <Badge variant={l.status === 'approved' ? 'success' : l.status === 'rejected' ? 'danger' : 'gold'}>{l.status}</Badge>
                </div>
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

      <Dialog open={attOpen} onOpenChange={setAttOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Staff Attendance ({date})</DialogTitle></DialogHeader>
          <form onSubmit={recordAttendance} className="space-y-4">
            <div>
              <Label>Employee</Label>
              <select value={attForm.employeeId || employees[0]?.id || ''} onChange={(e) => setAttForm({ ...attForm, employeeId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} — {e.full_name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Status</Label>
                <select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value as typeof attForm.status })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="half_day">Half Day</option>
                  <option value="on_leave">On Leave</option>
                  <option value="absent">Absent</option>
                </select>
              </div>
              <div><Label>Hours Worked</Label><Input type="number" step="0.5" min="0" max="24" value={attForm.hoursWorked} onChange={(e) => setAttForm({ ...attForm, hoursWorked: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <div><Label>Notes</Label><Input value={attForm.notes} onChange={(e) => setAttForm({ ...attForm, notes: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Save Attendance</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit Leave Request</DialogTitle></DialogHeader>
          <form onSubmit={submitLeave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Employee</Label>
                <select value={leaveForm.employeeId || employees[0]?.id || ''} onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} — {e.full_name}</option>)}
                </select>
              </div>
              <div>
                <Label>Leave Type</Label>
                <select value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as typeof leaveForm.leaveType })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  <option value="annual">Annual</option>
                  <option value="sick">Sick</option>
                  <option value="emergency">Emergency</option>
                  <option value="unpaid">Unpaid</option>
                </select>
              </div>
              <div><Label>Start Date</Label><Input type="date" required value={leaveForm.startDate} onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })} className="mt-1" /></div>
              <div><Label>End Date</Label><Input type="date" required value={leaveForm.endDate} onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })} className="mt-1" /></div>
            </div>
            <div><Label>Days</Label><Input type="number" min="1" required value={leaveForm.daysCount} onChange={(e) => setLeaveForm({ ...leaveForm, daysCount: Number(e.target.value) })} className="mt-1" /></div>
            <div><Label>Reason</Label><Input required value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Submit Leave Application</Button>
          </form>
        </DialogContent>
      </Dialog>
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
