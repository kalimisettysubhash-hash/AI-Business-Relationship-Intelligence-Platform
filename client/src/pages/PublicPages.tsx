import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, BrainCircuit, Check, ChevronRight, Eye, EyeOff, Menu, MessageSquareText, ShieldCheck, Sparkles, X } from 'lucide-react';
import { api } from '../api/client';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (options: { client_id: string; callback: (response: GoogleCredentialResponse) => void }) => void;
      renderButton: (
        element: HTMLElement,
        options: { theme: 'outline'; size: 'large'; text: 'continue_with'; shape: 'rectangular'; width: number },
      ) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

function loadGoogleIdentityServices(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve();

  return new Promise((resolve, reject) => {
    let script = document.getElementById('google-identity-services') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'google-identity-services';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
    }

    script.addEventListener('load', () => {
      if (window.google?.accounts.id) resolve();
      else reject(new Error('Google Identity Services did not initialize.'));
    }, { once: true });
    script.addEventListener('error', () => {
      script?.remove();
      reject(new Error('Google Identity Services could not be loaded.'));
    }, { once: true });

    if (!script.isConnected) document.head.appendChild(script);
  });
}

const Icon = ({ children }: { children: React.ReactNode }) => <span className="landing-icon">{children}</span>;

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const links = [['About', '#about'], ['Features', '#features'], ['How it works', '#how-it-works'], ['Benefits', '#benefits'], ['Contact', '#contact']];
  return <div className="landing-page">
    <header className="landing-header"><Link to="/" className="landing-brand"><span className="brand-mark"><MessageSquareText size={20}/></span>SupportMind<span>AI</span></Link>
      <button className="landing-menu-toggle" aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X/> : <Menu/>}</button>
      <nav className={menuOpen ? 'landing-nav is-open' : 'landing-nav'}>{links.map(([label, href]) => <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>)}<Link className="nav-signin" to="/sign-in">Sign in</Link><Link className="button button-small" to="/sign-in">Get started <ArrowRight size={15}/></Link></nav>
    </header>
    <main>
      <section id="home" className="landing-hero"><div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> RELATIONSHIPS, WITH CONTEXT</div><h1>Every customer conversation moves you <em>forward.</em></h1><p>Keep the details, commitments, and next steps of every business relationship in one clear view.</p><div className="hero-actions"><Link className="button" to="/sign-in">Open your workspace <ArrowRight size={17}/></Link><a className="button button-quiet" href="#features">Explore the platform <ChevronRight size={17}/></a></div><div className="hero-note"><ShieldCheck size={16}/> Sign in with your workspace account to access customer information.</div></div>
        <div className="hero-visual" aria-label="Illustrative customer relationship workspace"><div className="visual-glow"/><div className="visual-card card-back"><span className="card-label">ACCOUNT OVERVIEW</span><div className="pulse-row"><span className="pulse-dot"/> Relationship health <strong>Tracked</strong></div><div className="pulse-line"><i/><i/><i/><i/><i/><i/><i/></div><div className="card-foot"><span>Interaction history</span><b>View trends</b></div></div><div className="visual-card card-front"><div className="visual-card-head"><span className="customer-avatar">C</span><div><b>Example customer</b><small>Relationship profile</small></div><span className="status-pill">Active</span></div><div className="insight-box"><span className="insight-spark"><Sparkles size={14}/></span><div><b>Context to carry forward</b><p>Review recent conversations and confirm the next follow-up.</p></div></div><div className="visual-divider"/><div className="visual-task"><span className="task-check"><Check size={13}/></span><div><b>Customer commitment</b><small>Owner and due date visible</small></div><ChevronRight size={16}/></div><div className="visual-task"><span className="task-icon"><MessageSquareText size={13}/></span><div><b>Conversation history</b><small>Recorded account context</small></div><ChevronRight size={16}/></div></div><div className="floating-chip chip-memory"><BrainCircuit size={15}/> Relationship memory</div><div className="floating-chip chip-insight"><span className="pulse-dot"/> Clear next steps</div></div>
      </section>
      <section id="about" className="landing-intro"><div className="section-kicker">A BETTER WAY TO FOLLOW THROUGH</div><h2>Good relationships are built on the details.</h2><p>SupportMind AI brings customer history, commitments, and account insights together, so your team can show up prepared and keep promises visible.</p></section>
      <section id="features" className="feature-section"><div className="section-heading"><div><div className="section-kicker">BUILT FOR THE WHOLE RELATIONSHIP</div><h2>From conversation to next step.</h2></div><p>One workspace for the context your team needs to maintain momentum with customers.</p></div><div className="feature-grid">
        <article className="feature-card"><Icon><BrainCircuit/></Icon><h3>Customer context</h3><p>Bring account profiles and relationship history together for a fuller picture before the next interaction.</p></article>
        <article className="feature-card"><Icon><MessageSquareText/></Icon><h3>Conversation history</h3><p>Capture interaction notes and keep requirements, decisions, and customer preferences easy to revisit.</p></article>
        <article className="feature-card"><Icon><Check/></Icon><h3>Visible commitments</h3><p>Track promises, owners, and due dates so important follow-ups do not disappear between meetings.</p></article>
        <article className="feature-card"><Icon><BarChart3/></Icon><h3>Relationship insights</h3><p>Review account health, emerging risks, and recommended actions grounded in the information your team records.</p></article>
      </div></section>
      <section id="how-it-works" className="steps-section"><div className="section-kicker">A CLEARER WORKING RHYTHM</div><h2>Keep the relationship moving.</h2><div className="steps-grid"><div><span>01</span><h3>Capture the conversation</h3><p>Record an interaction and the context your team wants to retain.</p></div><div><span>02</span><h3>Connect the details</h3><p>Review extracted facts, commitments, and account history in one place.</p></div><div><span>03</span><h3>Follow through</h3><p>Use the shared view to prepare for meetings and act on the next step.</p></div></div></section>
      <section id="benefits" className="benefit-section"><div className="benefit-panel"><div><div className="section-kicker">BETTER PREPARED, EVERY TIME</div><h2>Make customer context part of the everyday workflow.</h2><p>SupportMind AI helps teams carry forward what was discussed, what matters, and what needs to happen next.</p><Link className="button button-light" to="/sign-in">Go to sign in <ArrowRight size={16}/></Link></div><ul><li><Check/> Prepare with account history at hand</li><li><Check/> Keep ownership and follow-ups visible</li><li><Check/> Spot relationship changes earlier</li><li><Check/> Turn recorded context into practical next steps</li></ul><div className="benefit-orb"/></div></section>
      <section id="contact" className="contact-section"><div><div className="section-kicker">GET STARTED</div><h2>Bring more context to your next customer conversation.</h2></div><div><p>SupportMind AI workspaces are currently accessed through administrator-provisioned accounts. Ask your workspace administrator for access.</p><Link className="button" to="/sign-in">Sign in to your workspace <ArrowRight size={16}/></Link></div></section>
    </main>
    <footer className="landing-footer"><Link to="/" className="landing-brand"><span className="brand-mark"><MessageSquareText size={18}/></span>SupportMind<span>AI</span></Link><span>Customer relationships, with context.</span><div><a href="#about">About</a><a href="#features">Features</a><Link to="/sign-in">Sign in</Link></div></footer>
  </div>;
}

function AuthFrame({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return <main className="auth-page"><div className="auth-aside"><Link to="/" className="landing-brand"><span className="brand-mark"><MessageSquareText size={19}/></span>SupportMind<span>AI</span></Link><div className="auth-aside-copy"><div className="eyebrow"><Sparkles size={14}/> RELATIONSHIPS, WITH CONTEXT</div><h1>Show up knowing what matters.</h1><p>Keep the history, commitments, and next steps behind every customer relationship close at hand.</p></div><div className="auth-aside-foot"><ShieldCheck size={16}/> Private workspace access</div><div className="auth-decoration"/></div><section className="auth-main"><div className="auth-form-wrap"><div className="auth-mobile-brand"><Link to="/" className="landing-brand"><span className="brand-mark"><MessageSquareText size={19}/></span>SupportMind<span>AI</span></Link></div><div className="auth-heading"><div className="section-kicker">YOUR WORKSPACE</div><h2>{title}</h2><p>{subtitle}</p></div>{children}<p className="auth-footnote">Need access? Contact your workspace administrator.</p></div></section></main>;
}

export function SignInPage() {
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const navigate = useNavigate(); const location = useLocation();
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleLoading, setGoogleLoading] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [googleSuccess, setGoogleSuccess] = useState('');
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleBusyRef = useRef(false);
  const googleRedirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const config = await api.get<{ clientId: string }>('/auth/google/config');
        if (!config.clientId) throw new Error('Google Sign-In is not configured.');
        await loadGoogleIdentityServices();
        if (!cancelled) setGoogleClientId(config.clientId);
      } catch {
        if (!cancelled) setGoogleError('Google sign-in is unavailable. You can still sign in with your workspace username and password.');
      } finally {
        if (!cancelled) setGoogleLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const googleId = window.google?.accounts.id;
    const button = googleButtonRef.current;
    if (!googleClientId || !googleId || !button) return;

    button.replaceChildren();
    googleId.initialize({
      client_id: googleClientId,
      callback: (response) => {
        if (googleBusyRef.current) return;
        if (!response.credential) {
          setGoogleError('Google did not return an ID token. Please try again.');
          return;
        }

        googleBusyRef.current = true;
        setGoogleBusy(true);
        setGoogleError('');
        setGoogleSuccess('');
        void (async () => {
          try {
            await api.post<{ authenticated: boolean; role: 'admin' | 'member' }>('/auth/google', {
              credential: response.credential,
            });
            const session = await api.session<{ authenticated: boolean; role: 'admin' | 'member' }>();
            if (!session.authenticated) throw new Error('Your session could not be refreshed. Please try signing in again.');
            setGoogleSuccess('Signed in successfully. Opening your workspace…');
            const next = new URLSearchParams(location.search).get('next');
            googleRedirectTimerRef.current = window.setTimeout(
              () => navigate(next?.startsWith('/app/') ? next : '/app/overview', { replace: true }),
              350,
            );
          } catch (err) {
            setGoogleError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
          } finally {
            googleBusyRef.current = false;
            setGoogleBusy(false);
          }
        })();
      },
    });
    googleId.renderButton(button, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', width: 320 });
    return () => {
      if (googleRedirectTimerRef.current !== null) window.clearTimeout(googleRedirectTimerRef.current);
    };
  }, [googleClientId, location.search, navigate]);

  const submit = async (event: FormEvent) => { event.preventDefault(); setError(''); setBusy(true); try { await api.login(username.trim(), password); const next = new URLSearchParams(location.search).get('next'); navigate(next?.startsWith('/app/') ? next : '/app/overview', { replace: true }); } catch { setError('We could not sign you in. Check your username and password, then try again.'); } finally { setBusy(false); } };
  return <AuthFrame title="Welcome back" subtitle="Sign in to continue to your customer workspace."><form onSubmit={submit} className="auth-form"><label>Username<input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Your workspace username"/></label><label>Password<span className="password-wrap"><input autoComplete="current-password" required type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password"/><button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label><div className="auth-row"><Link to="/forgot-password">Forgot password?</Link></div>{error && <p role="alert" className="auth-error">{error}</p>}<button className="button auth-submit" type="submit" disabled={busy}>{busy ? <><span className="spinner"/>Signing in…</> : <>Sign in <ArrowRight size={16}/></>}</button><div className="auth-divider"><span>OR</span></div><div ref={googleButtonRef} aria-busy={googleLoading || googleBusy}/>{googleLoading && <p role="status" className="oauth-note">Loading Google sign-in…</p>}{googleBusy && <p role="status" className="auth-success">Completing Google sign-in…</p>}{googleError && <p role="alert" className="auth-error">{googleError}</p>}{googleSuccess && <p role="status" className="auth-success">{googleSuccess}</p>}<p className="oauth-note">Only administrator-provisioned Google accounts can access this workspace.</p></form></AuthFrame>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState(''); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); setMessage(''); setError(''); setBusy(true); try { const result = await api.post<{ message: string }>('/auth/password-recovery/request', { email }); setMessage(result.message); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to request a reset link.'); } finally { setBusy(false); } };
  return <AuthFrame title="Reset your password" subtitle="Enter the email address configured for your workspace account."><form onSubmit={submit} className="auth-form"><label>Email address<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com"/></label>{message && <p role="status" className="auth-success">{message}</p>}{error && <p role="alert" className="auth-error">{error}</p>}<button className="button auth-submit" type="submit" disabled={busy}>{busy ? <><span className="spinner"/>Sending…</> : <>Send reset link <ArrowRight size={16}/></>}</button><Link className="auth-back" to="/sign-in">Back to sign in</Link></form></AuthFrame>;
}

export function ResetPasswordPage() {
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [error, setError] = useState(''); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false); const location = useLocation(); const token = new URLSearchParams(location.search).get('token') || '';
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(''); if (password !== confirm) { setError('The passwords do not match.'); return; } setBusy(true); try { await api.post('/auth/password-recovery/reset', { token, password }); setDone(true); } catch (err) { setError(err instanceof Error ? err.message : 'This reset link is invalid or expired.'); } finally { setBusy(false); } };
  return <AuthFrame title="Choose a new password" subtitle="Use at least 12 characters. Your other active sessions will be signed out.">{done ? <div className="auth-form"><p className="auth-success">Password updated. Sign in with your new password.</p><Link className="button auth-submit" to="/sign-in">Continue to sign in <ArrowRight size={16}/></Link></div> : <form onSubmit={submit} className="auth-form"><label>New password<input type="password" autoComplete="new-password" minLength={12} maxLength={200} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 12 characters"/></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} maxLength={200} required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Enter it again"/></label>{!token && <p role="alert" className="auth-error">This reset link is missing its token. Request a new link.</p>}{error && <p role="alert" className="auth-error">{error}</p>}<button className="button auth-submit" type="submit" disabled={busy || !token}>{busy ? <><span className="spinner"/>Updating…</> : <>Update password <ArrowRight size={16}/></>}</button><Link className="auth-back" to="/forgot-password">Request another link</Link></form>}</AuthFrame>;
}
