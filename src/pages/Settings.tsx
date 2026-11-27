import { useEffect, useState } from 'react';
import { api, IS_STATIC } from '../lib/api';
import { useLibrary } from '../lib/library';
import { useTheme } from '../lib/theme';
import { useAsync } from '../lib/hooks';
import { Moon, Sun, Trash, External } from '../components/icons';

interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }>; }

export default function Settings() {
  const { theme, toggle } = useTheme();
  const { history, clearHistory } = useLibrary();
  const health = useAsync(() => api.health(), []);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [token, setToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); setInstallEvent(e as InstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', handler);
    setInstalled(window.matchMedia('(display-mode: standalone)').matches);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const recognition = health.data?.recognition as { configured: boolean; provider?: string; note?: string; tokenHint?: string } | undefined;

  const saveToken = async (value: string) => {
    setSaving(true);
    setSaveNote(null);
    try {
      const res = await api.saveRecognitionToken(value);
      setSaveNote(res.recognition?.configured ? 'Key saved. Press Listen to try it.' : 'Key cleared.');
      setToken('');
      health.reload();
    } catch (err) {
      setSaveNote(err instanceof Error ? err.message : 'Could not save the key.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 860 }}>
      <div className="stack gap-12" style={{ marginBottom: 26 }}>
        <span className="eyebrow">Settings</span>
        <h1 className="display" style={{ fontSize: 'clamp(1.9rem, 4.5vw, 2.7rem)' }}>Preferences</h1>
      </div>

      <div className="stack gap-16">
        <div className="card card-pad">
          <div className="row between wrap gap-12">
            <div>
              <div className="h3" style={{ fontSize: 16 }}>Appearance</div>
              <div className="small muted">Currently {theme}. The warm dark theme is the default; light is for daylight listening.</div>
            </div>
            <button type="button" className="btn btn-ghost" onClick={toggle}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} Switch to {theme === 'dark' ? 'light' : 'dark'}
            </button>
          </div>
        </div>

        <div className="card card-pad">
          <div className="h3" style={{ fontSize: 16, marginBottom: 6 }}>Recognition provider</div>
          <div className="small muted" style={{ marginBottom: 12 }}>
            {recognition?.provider ?? 'AudD'} — {recognition?.configured ? 'configured for live listening' : 'not configured'}
          </div>
          {recognition?.note && <div className={`notice ${recognition.configured ? '' : 'notice-warn'}`}>{recognition.note}</div>}
          {IS_STATIC && (
            <div className="notice" style={{ marginTop: 12 }}>
              This is the static edition hosted on GitHub Pages. Search and reference data work; live recognition needs the
              self-hosted app or the desktop build.
            </div>
          )}
          {!IS_STATIC && (
            <form
              className="stack gap-8"
              style={{ marginTop: 14 }}
              onSubmit={(e) => { e.preventDefault(); if (token.trim()) saveToken(token.trim()); }}
            >
              <label className="tiny muted" htmlFor="audd-token">Your AudD key {recognition?.tokenHint ? `(saved: ${recognition.tokenHint})` : ''}</label>
              <div className="row gap-8 wrap">
                <div className="field" style={{ flex: 1, minWidth: 220 }}>
                  <input
                    id="audd-token"
                    type="password"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste the key from your AudD dashboard"
                    autoComplete="off"
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !token.trim()}>
                  {saving ? 'Saving…' : 'Save key'}
                </button>
                {recognition?.configured && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveToken('')} disabled={saving}>
                    Remove
                  </button>
                )}
              </div>
              {saveNote && <div className="tiny" style={{ color: 'var(--ok)' }}>{saveNote}</div>}
              <div className="tiny muted">
                Stored in the app's data folder on this machine, never in the page. Free keys: 300 requests, no card.
              </div>
            </form>
          )}
          <div className="row gap-12 wrap" style={{ marginTop: 14 }}>
            <a className="btn btn-ghost btn-sm" href="https://dashboard.audd.io/" target="_blank" rel="noreferrer">
              <External size={14} /> AudD dashboard
            </a>
            <span className="tiny muted">A self-hosted server can also read the key from <code>AUDD_TOKEN</code> in its environment.</span>
          </div>
        </div>

        <div className="card card-pad">
          <div className="row between wrap gap-12">
            <div>
              <div className="h3" style={{ fontSize: 16 }}>Install as an app</div>
              <div className="small muted">
                {installed
                  ? 'Already running as an installed app.'
                  : 'On iPhone or iPad use Share → Add to Home Screen. On desktop use the install icon in the address bar.'}
              </div>
            </div>
            {installEvent && !installed && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={async () => { await installEvent.prompt(); setInstallEvent(null); }}
              >
                Install
              </button>
            )}
          </div>
        </div>

        <div className="card card-pad">
          <div className="row between wrap gap-12">
            <div>
              <div className="h3" style={{ fontSize: 16 }}>Your data</div>
              <div className="small muted">{history.length} identifications stored on this device. No account, no sync, no analytics.</div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => { await clearHistory(); }}
              disabled={history.length === 0}
            >
              <Trash size={15} /> Clear history
            </button>
          </div>
        </div>

        <div className="card card-pad">
          <div className="h3" style={{ fontSize: 16, marginBottom: 6 }}>About this build</div>
          <div className="small muted">
            {health.data?.counts
              ? `${health.data.counts.ragas.toLocaleString()} ragas · ${health.data.counts.talas} talas · ${health.data.counts.songs.toLocaleString()} songs`
              : 'Loading library counts…'}
          </div>
          <div className="tiny muted" style={{ marginTop: 8 }}>
            Music data compiled from Wikipedia (CC BY-SA). Fonts: Fraunces, Inter, Noto Sans Tamil (SIL OFL).
          </div>
        </div>
      </div>
    </div>
  );
}
