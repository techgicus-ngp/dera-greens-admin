import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { COLLECTIONS } from '@/config/constants';
import { createFirstAdmin, hasAnyUser } from '@/services/authService';
import { errorMessage } from '@/utils/format';
import { Spinner } from '@/components/ui/Spinner';
import { AuthLayout } from '@/components/layout/AuthLayout';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [firstRun, setFirstRun] = useState(false); // true while the users collection is empty

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // One tiny read: if nobody has an account yet, offer to create the first admin.
  useEffect(() => {
    hasAnyUser().then((any) => setFirstRun(!any)).catch((e) => toast.error(errorMessage(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (firstRun) {
        if (form.password.trim().length < 6) throw new Error('Password must be at least 6 characters.');
        await createFirstAdmin(form);
      }
      await login(form.email, form.password); // PublicOnly redirects on success
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <form className="auth-card" onSubmit={submit}>
        <span className="auth-chip">{firstRun ? 'First-time setup' : 'Admin Portal'}</span>
        <h1>{firstRun ? 'Create the first admin' : 'Welcome back'}</h1>
        <p className="muted">
          {firstRun
            ? `There are no accounts in "${COLLECTIONS.users}" yet. This account will be the admin.`
            : 'Sign in to continue to your dashboard.'}
        </p>

        {firstRun && (
          <label className="input-icon">
            <User size={19} />
            <input placeholder="Full name" value={form.name} onChange={set('name')} required autoFocus />
          </label>
        )}
        <label className="input-icon">
          <Mail size={19} />
          <input type="email" placeholder="Email address" value={form.email} onChange={set('email')} required autoComplete="username" autoFocus={!firstRun} />
        </label>
        <label className="input-icon">
          <Lock size={19} />
          <input type={showPass ? 'text' : 'password'} placeholder="Password" value={form.password} onChange={set('password')} required autoComplete={firstRun ? 'new-password' : 'current-password'} />
          <button type="button" className="icon-btn" onClick={() => setShowPass((s) => !s)} aria-label={showPass ? 'Hide password' : 'Show password'}>
            {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </label>

        <button className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? <Spinner size={20} light /> : firstRun ? 'Create admin & sign in' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}
