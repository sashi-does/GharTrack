import { authApi, projectApi } from '../lib/repository';
import { useApp } from '../store/app';
import { useAuth } from '../store/auth';
import { useAnswer } from './trackFlow';

/** Loads the signed-in user's homes and opens the last-used one. */
export async function bootstrap() {
  const s = useApp.getState();
  if (!useAuth.getState().token) return;
  s.patch({ loadingProject: true });
  try {
    const me = await authApi.me();
    useAuth.getState().setUser(me);
    const projects = await projectApi.list();
    s.patch({ projects });
    const id = projects.some((p) => p.id === s.projectId) ? s.projectId : projects[0]?.id;
    s.setProject(id ? await projectApi.get(id) : null);
  } catch (e) {
    s.notify((e as Error).message, 'warn');
  } finally {
    useApp.getState().patch({ loadingProject: false });
  }
}

export async function selectProject(id: string) {
  const s = useApp.getState();
  s.patch({ loadingProject: true });
  try {
    s.setProject(await projectApi.get(id));
    s.resetDraft();
    useAnswer.getState().clear();
  } finally { useApp.getState().patch({ loadingProject: false }); }
}

export async function loadDemo() {
  const p = await projectApi.createDemo();
  const s = useApp.getState();
  s.resetDraft();
  s.setProject(p);
  useAnswer.getState().clear();
  s.notify('Sample home added: G+1 house, 4 months into construction', 'info');
}

/** Begins a brand-new home: clears the active project so the voice brief starts fresh. */
export function startNewHome() {
  const s = useApp.getState();
  s.resetDraft();
  s.patch({ project: null, projectId: null });
  useAnswer.getState().clear();
}

export async function deleteProject(id: string) {
  await projectApi.remove(id);
  const s = useApp.getState();
  const projects = s.projects.filter((p) => p.id !== id);
  s.patch({ projects });
  if (s.projectId === id) {
    if (projects[0]) await selectProject(projects[0].id);
    else s.patch({ project: null, projectId: null });
  }
}

export function signOut() {
  useAuth.getState().logout();
  useApp.getState().resetDraft();
  useApp.getState().patch({ project: null, projectId: null, projects: [] });
  useAnswer.getState().clear();
}
