import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Brand } from '../components/brand';
import type { Copy } from '../i18n';
import { api, ApiError } from '../services/api';
import type { Session } from '../services/api';
import type { AccessCopy } from './access-copy';

export type AccountPageName = 'sign-in' | 'register' | 'reset-password';
type Notice = keyof AccessCopy | 'loginError' | 'retryLater' | 'requestError';
type Complete = 'created' | 'resetDone';

function digits(code: string) {
  return code.trim().replace(/[٠-٩۰-۹]/g, (digit) =>
    String((digit.codePointAt(0) ?? 0) & 15));
}

function PasswordField({ label, name, login = false, toggle, access }: {
  label: string; name: string; login?: boolean; toggle?: boolean; access: AccessCopy;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return <div className="password-field">
    <label htmlFor={id}>{label}</label>
    <div className={toggle ? 'password-with-toggle' : undefined}>
      <input id={id} name={name} type={visible ? 'text' : 'password'} dir="ltr"
        autoComplete={login ? 'current-password' : 'new-password'} minLength={login ? undefined : 15}
        maxLength={1024} required />
      {toggle && <button className="password-toggle" type="button" aria-controls={id}
        aria-label={visible ? access.hidePassword : access.showPassword} onClick={() => setVisible(!visible)}>
        <i className={'eye-icon' + (visible ? ' eye-off' : '')} aria-hidden="true" />
      </button>}
    </div>
  </div>;
}

export function AccountPage({ page, copy, access, switchLanguage, onSignIn }: {
  page: AccountPageName; copy: Copy; access: AccessCopy; switchLanguage: () => void; onSignIn: (session: Session) => void;
}) {
  const [notice, setNotice] = useState<Notice>();
  const [completed, setCompleted] = useState<Complete>();
  const [pending, setPending] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [deadline, setDeadline] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const login = page === 'sign-in';
  const registration = page === 'register';
  const confirming = page === 'reset-password' && Boolean(resetEmail);
  const heading = login ? copy.welcome : registration ? access.register : access.reset;

  useEffect(() => { if (confirming) codeInput.current?.focus(); }, [confirming]);

  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [deadline]);

  function showError(error: unknown) {
    if (error instanceof ApiError) {
      if (error.status === 429) { setNotice('retryLater'); return; }
      if (error.status === 401 && login) { setNotice('loginError'); return; }
      if (error.status === 409) { setNotice('unavailable'); return; }
      if (error.status === 503 && page === 'reset-password') { setNotice('recoveryUnavailable'); return; }
      if (error.status === 400) { setNotice(confirming ? 'invalidCode' : 'invalidFields'); return; }
    }
    setNotice('requestError');
  }

  async function requestCode(email: string) {
    setNotice(undefined);
    setPending(true);
    try {
      const { expiresIn } = await api.requestReset(email);
      setResetEmail(email);
      setEmailDraft(email);
      setSeconds(expiresIn);
      setDeadline(Date.now() + expiresIn * 1000);
    } catch (error) { showError(error); }
    finally { setPending(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    if (!login && !registration && !confirming) {
      await requestCode(email);
      return;
    }
    const username = String(form.get('username') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const code = digits(String(form.get('code') ?? ''));
    if (!login) {
      if (password !== form.get('confirmation')) { setNotice('mismatch'); return; }
      if (Array.from(password).length < 15 || new TextEncoder().encode(password).length > 1024) {
        setNotice('invalidPassword');
        return;
      }
      if (confirming && (!seconds || !/^\d{8}$/.test(code))) { setNotice('invalidCode'); return; }
    }
    setNotice(undefined);
    setPending(true);
    try {
      if (login) onSignIn(await api.signIn(username, password));
      else if (registration) {
        await api.register(username, email, password);
        setCompleted('created');
      } else {
        await api.resetPassword(resetEmail, code, password);
        setCompleted('resetDone');
      }
    } catch (error) { showError(error); }
    finally { setPending(false); }
  }

  const submitLabel = login ? copy.signIn : registration ? access.register : confirming ? access.savePassword : access.sendCode;
  const alertText = notice && (notice in access ? access[notice as keyof AccessCopy] : copy[notice as keyof Pick<Copy, 'loginError' | 'retryLater' | 'requestError'>]);

  return <main className="sign-in">
    <aside className="sign-in-brand">
      <Brand tagline={copy.tagline} />
      <div className="sign-in-intro"><span className="brand-mark auth-mark" aria-hidden="true"><i /><i /><i /></span>
        <p>{copy.workspace}</p>
      </div>
      <div className="brand-orbit" aria-hidden="true" />
    </aside>
    <section className="sign-in-main">
      <button className="language-button" onClick={switchLanguage}>{copy.switchLanguage}</button>
      {completed ? <section className="login-form">
        <h1>{heading}</h1>
        <p role="status">{access[completed]}</p>
        <a className="primary account-primary-link" href="#sign-in">{copy.signIn}</a>
        <a href="#guest">{access.continueGuest}</a>
      </section> : <form className="login-form" onSubmit={(event) => void submit(event)}>
        {(login || registration) && <nav className="account-switch">
          <a href="#sign-in" aria-current={login ? 'page' : undefined}>{copy.signIn}</a>
          <a href="#register" aria-current={registration ? 'page' : undefined}>{access.register}</a>
        </nav>}
        <h1>{heading}</h1>
        {login && <p>{copy.intro}</p>}
        {(login || registration) && <label>{copy.username}
          <input name="username" dir="ltr" autoComplete="username" required minLength={3} maxLength={64} />
        </label>}
        {!login && !confirming && <label>{access.email}
          <input name="email" dir="ltr" type="email" autoComplete="email" defaultValue={emailDraft} required maxLength={254} />
        </label>}
        {confirming && <>
          <p>{access.codeHint}</p>
          <div className="recovery-address">
            <bdi>{resetEmail}</bdi>
            <button className="account-text-button" type="button" disabled={pending} onClick={() => {
              setResetEmail(''); setDeadline(0); setSeconds(0); setNotice(undefined);
            }}>{access.changeEmail}</button>
          </div>
          <label>{access.code}
            <input ref={codeInput} className="code-input" name="code" dir="ltr" inputMode="numeric"
              autoComplete="one-time-code" required maxLength={8} />
          </label>
          <p>{seconds ? <>{access.expires} <span dir="ltr">{seconds}</span></> : access.expired}</p>
        </>}
        {(login || registration || confirming) && <PasswordField label={confirming ? access.newPassword : copy.password}
          name="password" login={login} toggle access={access} />}
        {(registration || confirming) && <PasswordField label={access.confirmation} name="confirmation" access={access} />}
        {alertText && <p className="notice" role="alert">{alertText}</p>}
        <button className="primary" type="submit" disabled={pending || (confirming && !seconds)}>{pending ? copy.loading : submitLabel}</button>
        {confirming && <button className="account-text-button" type="button" disabled={pending || seconds > 0}
          onClick={() => void requestCode(resetEmail)}>{access.resend}</button>}
        <nav className="account-links">
          {login && <a href="#reset-password">{access.forgot}</a>}
          {!login && !registration && <a href="#sign-in">{copy.signIn}</a>}
          <a href="#guest">{access.continueGuest}</a>
        </nav>
      </form>}
    </section>
  </main>;
}
