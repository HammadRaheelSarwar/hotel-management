import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';

interface DemoAccount {
  email: string;
  full_name: string;
  role_name: string;
  role_slug: string;
}

export function LoginPage() {
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const demoEnabled = import.meta.env.VITE_DEMO_LOGIN_ENABLED !== 'false';
  const { data: demoAccounts = [] } = useQuery({
    queryKey: ['demo-accounts'],
    queryFn: () => apiRequest<DemoAccount[]>('/auth/demo-accounts'),
    enabled: demoEnabled,
    retry: false,
  });

  const redirectAfterAuth = (roles: string[]) => {
    const isStaff = roles.some((r) => r !== 'guest');
    if (!isStaff) {
      navigate('/my-account');
      return;
    }
    if (roles.includes('kitchen_staff') || roles.includes('kitchen_manager')) {
      navigate('/admin/kitchen');
    } else if (roles.includes('waiter') || roles.includes('cashier')) {
      navigate('/admin/pos');
    } else if (roles.includes('housekeeping_staff') || roles.includes('housekeeping_manager')) {
      navigate('/admin/housekeeping');
    } else {
      navigate('/admin/dashboard');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.fullName}`);
      redirectAfterAuth(user.roles);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (roleSlug: string) => {
    setLoading(true);
    try {
      const user = await demoLogin(roleSlug);
      toast.success(`Signed in as ${user.fullName} (${roleSlug.replace('_', ' ')})`);
      redirectAfterAuth(user.roles);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Demo login unavailable');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-[85vh] py-16 px-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-6 bg-white border border-[#E8DFD1] p-8 shadow-luxury space-y-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Grand Horizon Portal</p>
            <h1 className="font-serif text-4xl text-[#292522] mt-1">Sign In</h1>
          </div>
          <div>
            <Label>Email Address</Label>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" placeholder="you@example.com" />
          </div>
          <div>
            <Label>Password</Label>
            <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
          </div>
          <div className="flex justify-between items-center text-xs">
            <Link to="/forgot-password" className="text-[#514238] hover:text-[#C4A16A]">Forgot Password?</Link>
            <Link to="/register" className="text-[#C4A16A] font-medium hover:underline">Create Guest Account</Link>
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? 'Authenticating...' : 'Sign In'}
          </Button>
        </form>

        {demoEnabled && demoAccounts.length > 0 && (
          <div className="lg:col-span-6 bg-[#292522] text-white border border-[#C4A16A]/40 p-7 space-y-4">
            <div className="flex items-center gap-2 text-[#C4A16A]">
              <Shield className="w-4 h-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Development Demo Access (All 18 Roles)</span>
            </div>
            <p className="text-xs text-[#E8DFD1]/80 leading-relaxed">
              Test role-based dashboards, strict backend permissions, and guest self-service directly with seeded hotel personas.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.role_slug}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemo(acc.role_slug)}
                  className="text-left p-2.5 bg-[#514238]/50 hover:bg-[#C4A16A] hover:text-[#292522] border border-[#C4A16A]/25 transition-colors"
                >
                  <p className="text-[10px] uppercase tracking-wider font-semibold truncate">{acc.role_name}</p>
                  <p className="text-[10px] opacity-75 truncate">{acc.full_name}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', country: 'Switzerland', password: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form);
      toast.success('Guest account created. Welcome to Grand Horizon!');
      navigate('/my-account');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-[80vh] py-16 px-6">
      <form onSubmit={handleSubmit} className="max-w-lg mx-auto bg-white border border-[#E8DFD1] p-8 shadow-luxury space-y-5">
        <div>
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Resident Membership</p>
          <h1 className="font-serif text-4xl text-[#292522] mt-1">Create Guest Account</h1>
        </div>
        <div>
          <Label>Full Name</Label>
          <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Email</Label>
            <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label>Phone</Label>
            <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" />
          </div>
        </div>
        <div>
          <Label>Country</Label>
          <Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="mt-1" />
        </div>
        <div>
          <Label>Password (min 8 chars)</Label>
          <Input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-1" />
        </div>
        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? 'Creating Account...' : 'Register'}
        </Button>
        <p className="text-xs text-center text-[#8D8983]">
          Already registered? <Link to="/login" className="text-[#C4A16A] hover:underline">Sign In</Link>
        </p>
      </form>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const navigate = useNavigate();

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ resetToken?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      toast.success('Reset token issued.');
      if (res.resetToken) setResetToken(res.resetToken);
      setStep('reset');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed');
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, password: newPassword }),
      });
      toast.success('Password updated. Please sign in.');
      navigate('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-[75vh] py-16 px-6">
      <div className="max-w-md mx-auto bg-white border border-[#E8DFD1] p-8 shadow-luxury space-y-5">
        <div className="flex items-center gap-2 text-[#C4A16A]">
          <KeyRound className="w-5 h-5" />
          <span className="text-[11px] uppercase tracking-[0.22em]">Account Recovery</span>
        </div>
        <h1 className="font-serif text-3xl text-[#292522]">Reset Password</h1>

        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <div>
              <Label>Account Email</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit" className="w-full">Send Recovery Token</Button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="space-y-4">
            <div>
              <Label>Reset Token</Label>
              <Input required value={resetToken} onChange={(e) => setResetToken(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>New Password (min 8 chars)</Label>
              <Input type="password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit" className="w-full">Update Password</Button>
          </form>
        )}
      </div>
    </div>
  );
}
