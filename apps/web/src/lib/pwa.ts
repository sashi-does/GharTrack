// Captures the browser's install prompt so the app can offer "Install GharTrack".
import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export const usePwa = create<{ prompt: BeforeInstallPromptEvent | null; installed: boolean }>(() => ({
  prompt: null,
  installed: typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches,
}));

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); usePwa.setState({ prompt: e as BeforeInstallPromptEvent }); });
window.addEventListener('appinstalled', () => usePwa.setState({ prompt: null, installed: true }));

export async function installApp() {
  const p = usePwa.getState().prompt;
  if (!p) return false;
  await p.prompt();
  const { outcome } = await p.userChoice;
  usePwa.setState({ prompt: null, installed: outcome === 'accepted' });
  return outcome === 'accepted';
}
