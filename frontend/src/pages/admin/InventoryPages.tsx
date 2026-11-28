import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, Package, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface InventoryPayload {
  categories: Array<{ id: string; name: string }>;
  items: Array<{ id: string; sku: string; name: string; category_name: string; supplier_name: string; unit: string; current_stock: string; reorder_level: string; unit_cost: string; is_low_stock: boolean; stock_valuation: string }>;
  movements: Array<{ id: string; item_name: string; sku: string; movement_type: string; quantity_delta: string; stock_before: string; stock_after: string; reason: string; created_at: string }>;
}

export function InventoryPage() {
  const [movTarget, setMovTarget] = useState<{ id: string; name: string } | null>(null);
  const [movType, setMovType] = useState<'receipt' | 'issue' | 'adjustment' | 'waste' | 'return'>('receipt');
  const [movQty, setMovQty] = useState(1);
  const [movReason, setMovReason] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [itemForm, setItemForm] = useState({
    categoryId: '',
    supplierId: '',
    sku: '',
    name: '',
    unit: 'pcs',
    currentStock: 25,
    reorderLevel: 10,
    unitCost: 15,
    storageLocation: 'Main Vault A',
  });

  const { data, refetch } = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: () => apiRequest<InventoryPayload>('/inventory'),
  });
  const { data: suppliers = [] } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: () => apiRequest<Array<{ id: string; name: string }>>('/suppliers'),
  });

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movTarget) return;
    try {
      await apiRequest(`/inventory/${movTarget.id}/movement`, {
        method: 'POST',
        body: JSON.stringify({ movementType: movType, quantity: movQty, reason: movReason }),
      });
      toast.success('Stock movement recorded');
      setMovTarget(null);
      setMovReason('');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stock adjustment rejected');
    }
  };

  const createItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/inventory', {
        method: 'POST',
        body: JSON.stringify({
          ...itemForm,
          categoryId: itemForm.categoryId || data?.categories[0]?.id,
          supplierId: itemForm.supplierId || suppliers[0]?.id,
        }),
      });
      toast.success('Inventory SKU added');
      setAddOpen(false);
      setItemForm({ ...itemForm, sku: '', name: '' });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add inventory item');
    }
  };

  const filteredItems = (data?.items || []).filter((i) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q);
    const matchCat = !catFilter || i.category_name === catFilter;
    const matchLow = !lowOnly || i.is_low_stock;
    return matchQ && matchCat && matchLow;
  });

  const totalValuation = (data?.items || []).reduce((s, i) => s + Number(i.stock_valuation), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Vault &amp; Stock Control</p>
          <h1 className="font-serif text-4xl text-[#292522]">Inventory &amp; Movements</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white border border-[#C4A16A]/50 px-5 py-2 text-right">
            <p className="text-[10px] uppercase tracking-wider text-[#8D8983]">Total Inventory Valuation</p>
            <p className="font-serif text-2xl text-[#292522]">{formatCurrency(totalValuation)}</p>
          </div>
          <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add SKU</Button>
        </div>
      </div>

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock"><Package className="w-3.5 h-3.5 inline mr-1.5" /> Stock Items ({filteredItems.length})</TabsTrigger>
          <TabsTrigger value="movements"><ArrowDownUp className="w-3.5 h-3.5 inline mr-1.5" /> Movement Ledger ({data?.movements.length || 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="space-y-4">
          <div className="bg-white border border-[#E8DFD1] p-4 flex flex-wrap items-center gap-3">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU or item name..." className="flex-1 min-w-[200px]" />
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-10 border border-[#E8DFD1] bg-white px-3 text-xs">
              <option value="">All Categories</option>
              {(data?.categories || []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <label className="flex items-center gap-2 text-xs px-2 cursor-pointer">
              <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="accent-[#C4A16A]" />
              <span>Low Stock Only</span>
            </label>
          </div>
          <div className="bg-white border border-[#E8DFD1]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Category / Supplier</TableHead>
                  <TableHead>In Stock</TableHead>
                  <TableHead>Valuation</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-mono text-xs">{i.sku}</TableCell>
                    <TableCell className="font-medium">{i.name}</TableCell>
                    <TableCell className="text-xs">{i.category_name} • {i.supplier_name}</TableCell>
                    <TableCell>
                      <Badge variant={i.is_low_stock ? 'danger' : 'success'}>
                        {i.current_stock} {i.unit} {i.is_low_stock ? '(LOW)' : ''}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{formatCurrency(i.stock_valuation)}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" onClick={() => setMovTarget({ id: i.id, name: i.name })}>
                        Adjust / Issue
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="movements">
          <div className="bg-white border border-[#E8DFD1]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Delta</TableHead>
                  <TableHead>Before &rarr; After</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.movements || []).map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-xs">{formatDate(m.created_at)}</TableCell>
                    <TableCell className="font-medium text-xs">{m.item_name}</TableCell>
                    <TableCell><Badge variant="gold">{m.movement_type}</Badge></TableCell>
                    <TableCell className="font-mono text-xs">{Number(m.quantity_delta) > 0 ? `+${m.quantity_delta}` : m.quantity_delta}</TableCell>
                    <TableCell className="text-xs">{m.stock_before} &rarr; {m.stock_after}</TableCell>
                    <TableCell className="text-xs text-[#514238]">{m.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Inventory Item (SKU)</DialogTitle></DialogHeader>
          <form onSubmit={createItem} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>SKU</Label><Input required value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} className="mt-1" placeholder="SKU-X01" /></div>
              <div><Label>Item Name</Label><Input required value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="mt-1" /></div>
              <div>
                <Label>Category</Label>
                <select value={itemForm.categoryId || data?.categories[0]?.id || ''} onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {(data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <Label>Supplier</Label>
                <select value={itemForm.supplierId || suppliers[0]?.id || ''} onChange={(e) => setItemForm({ ...itemForm, supplierId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div><Label>Unit</Label><Input required value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} className="mt-1" /></div>
              <div><Label>Opening Stock</Label><Input type="number" step="0.01" required value={itemForm.currentStock} onChange={(e) => setItemForm({ ...itemForm, currentStock: Number(e.target.value) })} className="mt-1" /></div>
              <div><Label>Reorder Level</Label><Input type="number" step="0.01" required value={itemForm.reorderLevel} onChange={(e) => setItemForm({ ...itemForm, reorderLevel: Number(e.target.value) })} className="mt-1" /></div>
              <div><Label>Unit Cost ($)</Label><Input type="number" step="0.01" required value={itemForm.unitCost} onChange={(e) => setItemForm({ ...itemForm, unitCost: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <div><Label>Storage Location</Label><Input value={itemForm.storageLocation} onChange={(e) => setItemForm({ ...itemForm, storageLocation: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Save Inventory Item</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(movTarget)} onOpenChange={(o) => !o && setMovTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Stock Movement — {movTarget?.name}</DialogTitle></DialogHeader>
          <form onSubmit={submitMovement} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Movement Type</Label>
                <select value={movType} onChange={(e) => setMovType(e.target.value as typeof movType)} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  <option value="receipt">Stock Receipt (+)</option>
                  <option value="issue">Department Issue (-)</option>
                  <option value="waste">Spoilage / Waste (-)</option>
                  <option value="return">Supplier Return (+)</option>
                  <option value="adjustment">Audit Adjustment (+)</option>
                </select>
              </div>
              <div>
                <Label>Quantity</Label>
                <Input type="number" step="0.01" min="0.01" required value={movQty} onChange={(e) => setMovQty(Number(e.target.value))} className="mt-1" />
              </div>
            </div>
            <div><Label>Reason / Reference</Label><Input required value={movReason} onChange={(e) => setMovReason(e.target.value)} className="mt-1" placeholder="Kitchen requisition, monthly audit..." /></div>
            <Button type="submit" className="w-full">Apply Atomic Stock Movement</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SuppliersPage() {
  const { data: suppliers = [], refetch } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; contact_person: string; email: string; phone: string; payment_terms: string }>>('/suppliers'),
  });
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', contactPerson: '', email: '', phone: '', paymentTerms: 'Net 30' });

  const createSup = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/suppliers', { method: 'POST', body: JSON.stringify(form) });
    toast.success('Supplier registered');
    setAddOpen(false);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Vendor Network</p>
          <h1 className="font-serif text-4xl text-[#292522]">Approved Suppliers ({suppliers.length})</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Supplier</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliers.map((s) => (
          <div key={s.id} className="bg-white border border-[#E8DFD1] p-5 space-y-2">
            <h2 className="font-serif text-2xl">{s.name}</h2>
            <p className="text-xs text-[#514238]">{s.contact_person} • {s.phone}</p>
            <p className="text-xs text-[#8D8983]">{s.email} • {s.payment_terms}</p>
          </div>
        ))}
      </div>
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Register Supplier</DialogTitle></DialogHeader>
          <form onSubmit={createSup} className="space-y-4">
            <div><Label>Company Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Contact Person</Label><Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} className="mt-1" /></div>
              <div><Label>Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" /></div>
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" /></div>
              <div><Label>Terms</Label><Input value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} className="mt-1" /></div>
            </div>
            <Button type="submit" className="w-full">Save Supplier</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PurchasesPage() {
  const { data: orders = [], refetch } = useQuery({
    queryKey: ['admin-purchases'],
    queryFn: () => apiRequest<Array<{ id: string; po_number: string; supplier_name: string; status: string; total_amount: string; order_date: string }>>('/purchases'),
  });
  const { data: suppliers = [] } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: () => apiRequest<Array<{ id: string; name: string }>>('/suppliers'),
  });
  const { data: inv } = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: () => apiRequest<InventoryPayload>('/inventory'),
  });

  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ supplierId: '', inventoryItemId: '', quantityOrdered: 10, unitCost: 25 });

  const createPo = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/purchases', {
      method: 'POST',
      body: JSON.stringify({
        supplierId: form.supplierId || suppliers[0]?.id,
        items: [{ inventoryItemId: form.inventoryItemId || inv?.items[0]?.id, quantityOrdered: form.quantityOrdered, unitCost: form.unitCost }],
      }),
    });
    toast.success('Purchase Order issued');
    setNewOpen(false);
    refetch();
  };

  const receivePo = async (id: string) => {
    await apiRequest(`/purchases/${id}/receive`, { method: 'POST', body: JSON.stringify({}) });
    toast.success('Stock received & inventory updated');
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Procurement</p>
          <h1 className="font-serif text-4xl text-[#292522]">Purchase Orders &amp; Receipts</h1>
        </div>
        <Button onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Create Purchase Order</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>PO #</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((po) => (
              <TableRow key={po.id}>
                <TableCell className="font-semibold">{po.po_number}</TableCell>
                <TableCell>{po.supplier_name}</TableCell>
                <TableCell className="text-xs">{formatDate(po.order_date)}</TableCell>
                <TableCell>{formatCurrency(po.total_amount)}</TableCell>
                <TableCell><Badge variant={po.status === 'received' ? 'success' : 'gold'}>{po.status}</Badge></TableCell>
                <TableCell>
                  {po.status !== 'received' && <Button size="sm" onClick={() => receivePo(po.id)}>Receive Stock</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Issue Purchase Order</DialogTitle></DialogHeader>
          <form onSubmit={createPo} className="space-y-4">
            <div>
              <Label>Supplier</Label>
              <select value={form.supplierId || suppliers[0]?.id || ''} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Inventory Item</Label>
              <select value={form.inventoryItemId || inv?.items[0]?.id || ''} onChange={(e) => setForm({ ...form, inventoryItemId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                {(inv?.items || []).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Qty</Label><Input type="number" min="1" value={form.quantityOrdered} onChange={(e) => setForm({ ...form, quantityOrdered: Number(e.target.value) })} className="mt-1" /></div>
              <div><Label>Unit Cost ($)</Label><Input type="number" step="0.01" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <Button type="submit" className="w-full">Issue Purchase Order</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
