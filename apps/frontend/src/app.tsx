import { useEffect, useRef, useState } from 'react';
import { Brand } from './components/brand';
import { Chat } from './pages/chat';
import { Guest } from './pages/guest';
import { AccountPage } from './pages/account';
import type { AccountPageName } from './pages/account';
import { accessTranslations } from './pages/access-copy';
import { translations } from './i18n';
import type { Language } from './i18n';
import { api, ApiError } from './services/api';
import type { Session } from './services/api';

function preferredLanguage(): Language {
  try { return localStorage.getItem('chatbot.language') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}

function currentPage(): AccountPageName | 'guest' {
  const page = window.location.hash.slice(1);
  return page === 'sign-in' || page === 'register' || page === 'reset-password' ? page : 'guest';
}

function promptWasDismissed() {
  try { return sessionStorage.getItem('chatbot.guest-prompt') === 'dismissed'; }
  catch { return false; }
}

export function App() {
  const [language, setLanguage] = useState<Language>(preferredLanguage);
  const [session, setSession] = useState<Session | null>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(currentPage);
  const [promptDismissed, setPromptDismissed] = useState(promptWasDismissed);
  const copy = translations[language];
  const access = accessTranslations[language];
  const signOut = useRef(() => { setSession(null); window.location.hash = 'guest'; }).current;

  function dismissPrompt() {
    setPromptDismissed(true);
    try { sessionStorage.setItem('chatbot.guest-prompt', 'dismissed'); }
    catch { /* The prompt is still dismissed in this view. */ }
  }

  useEffect(() => {
    const changePage = () => setPage(currentPage());
    window.addEventListener('hashchange', changePage);
    return () => window.removeEventListener('hashchange', changePage);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('chatbot.language', language); } catch { /* The page can still switch languages. */ }
  }, [language]);

  useEffect(() => {
    const controller = new AbortController();
    api.session(controller.signal).then(setSession).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) setSession(null);
      else setLoadError(true);
    });
    return () => controller.abort();
  }, [retry]);

  const switchLanguage = () => setLanguage((current) => current === 'ar' ? 'en' : 'ar');
  if (session === undefined) return <main className="startup">
    <Brand />
    {loadError ? <><p role="alert">{copy.requestError}</p><button className="primary" onClick={() => {
      setLoadError(false);
      setRetry((count) => count + 1);
    }}>{copy.retry}</button></> : <p role="status">{copy.loading}</p>}
  </main>;

  if (session) return <Chat session={session} copy={copy} language={language} switchLanguage={switchLanguage} onSignOut={signOut} />;
  return <>
    <div hidden={page !== 'guest'}>
      <Guest copy={copy} access={access} language={language} switchLanguage={switchLanguage}
        showPrompt={page === 'guest' && !promptDismissed} dismissPrompt={dismissPrompt} />
    </div>
    {page !== 'guest' && <AccountPage key={page} page={page} copy={copy} access={access}
      switchLanguage={switchLanguage} onSignIn={(identity) => {
        dismissPrompt();
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        setPage('guest');
        setSession(identity);
      }} />}
  </>;
}
