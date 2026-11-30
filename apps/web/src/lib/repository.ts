// Data access layer.
// - "server": the GharTrack API (Fastify + SQLite) — used with docker compose / any Node host.
// - "browser": a self-contained backend that runs the same @ghartrack/core logic and stores data in
//   this browser. Used automatically on static hosts (e.g. Vercel) where no API is present.
import {
  applyEntries, demoProject, isoDate, newId, newProject, syncMilestones,
  type Design, type Entry, type LangCode, type Milestone, type MilestoneStatus, type NewEntriesInput, type Project,
} from '@ghartrack/core';
import { useAuth, type User } from '../store/auth';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface ProjectSummary { id: string; name: string; startDate: string; budget: number; updatedAt: string }
type Session = { token: string; user: User };
type EntriesResult = { entries: Entry[]; milestones: Milestone[]; project: Project };

interface Backend {
  mode: 'server' | 'browser';
  login(email: string, password: string): Promise<Session>;
  signup(name: string, email: string, password: string, lang: string): Promise<Session>;
  demo(): Promise<Session>;
  me(): Promise<User>;
  updateMe(patch: Partial<Pick<User, 'name' | 'lang'>>): Promise<User>;
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<Project>;
  create(design: Design, name?: string): Promise<Project>;
  createDemo(): Promise<Project>;
  remove(id: string): Promise<void>;
  updateDesign(id: string, design: Design, changes: Project['changes'], name?: string): Promise<Project>;
  addEntries(id: string, input: NewEntriesInput): Promise<EntriesResult>;
  deleteEntry(id: string, entryId: string): Promise<Project>;
  setMilestone(id: string, milestoneId: string, status: MilestoneStatus): Promise<Project>;
}

// ---------------- Server backend ----------------
export async function http<T>(method: string, url: string, body?: unknown): Promise<T> {
  const token = useAuth.getState().token;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, 'You appear to be offline. Please check your connection.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) useAuth.getState().logout();
  if (!res.ok) throw new ApiError(res.status, data.issues?.[0]?.message || data.error || `Request failed (${res.status})`);
  return data as T;
}

const server: Backend = {
  mode: 'server',
  login: (email, password) => http('POST', '/api/auth/login', { email, password }),
  signup: (name, email, password, lang) => http('POST', '/api/auth/signup', { name, email, password, lang }),
  demo: () => http('POST', '/api/auth/demo'),
  me: () => http('GET', '/api/auth/me'),
  updateMe: (patch) => http('PATCH', '/api/auth/me', patch),
  list: () => http('GET', '/api/projects'),
  get: (id) => http('GET', `/api/projects/${id}`),
  create: (design, name) => http('POST', '/api/projects', { design, name }),
  createDemo: () => http('POST', '/api/projects/demo'),
  remove: (id) => http('DELETE', `/api/projects/${id}`),
  updateDesign: (id, design, changes, name) => http('PUT', `/api/projects/${id}/design`, { design, changes, name }),
  addEntries: (id, input) => http('POST', `/api/projects/${id}/entries`, input),
  deleteEntry: (id, entryId) => http('DELETE', `/api/projects/${id}/entries/${entryId}`),
  setMilestone: (id, milestoneId, status) => http('PATCH', `/api/projects/${id}/milestones/${milestoneId}`, { status }),
};

// ---------------- Browser backend ----------------
type StoredUser = User & { salt: string; hash: string };
const K = { users: 'gt.users', projects: (uid: string) => `gt.projects.${uid}`, project: (id: string) => `gt.project.${id}` };
const read = <T>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) || '') as T; } catch { return fallback; } };

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch {
    // storage full: drop the oldest inline photos of this project and retry once
    const p = value as Project;
    const withPhoto = p?.entries?.filter((e) => e.photo?.startsWith('data:image/jpeg')) || [];
    if (!withPhoto.length) throw new ApiError(507, 'This browser’s storage is full. Delete an old home or some photos.');
    withPhoto.slice(0, Math.ceil(withPhoto.length / 3)).forEach((e) => (e.photo = null));
    localStorage.setItem(key, JSON.stringify(p));
  }
}

async function pwHash(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 120_000 }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

const delay = () => new Promise((r) => setTimeout(r, 120));
const publicUser = ({ salt: _s, hash: _h, ...u }: StoredUser): User => (void _s, void _h, u);

function currentUserId(): string {
  const t = useAuth.getState().token;
  if (!t?.startsWith('local.')) throw new ApiError(401, 'Please sign in');
  return t.slice(6);
}
function ownedProject(id: string): Project {
  const uid = currentUserId();
  if (!read<string[]>(K.projects(uid), []).includes(id)) throw new ApiError(404, 'Project not found');
  const p = read<Project | null>(K.project(id), null);
  if (!p) throw new ApiError(404, 'Project not found');
  return p;
}
function saveProject(p: Project, uid = currentUserId()): Project {
  const ids = read<string[]>(K.projects(uid), []);
  if (!ids.includes(p.id)) write(K.projects(uid), [p.id, ...ids]);
  (p as Project & { updatedAt?: string }).updatedAt = new Date().toISOString();
  write(K.project(p.id), p);
  return structuredClone(p);
}

const browser: Backend = {
  mode: 'browser',
  async signup(name, email, password, lang) {
    await delay();
    email = email.trim().toLowerCase();
    if (name.trim().length < 2) throw new ApiError(400, 'Please enter your name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Please enter a valid email');
    if (password.length < 6) throw new ApiError(400, 'Password must be at least 6 characters');
    const users = read<StoredUser[]>(K.users, []);
    if (users.some((u) => u.email === email)) throw new ApiError(409, 'An account with this email already exists. Please sign in.');
    const salt = newId();
    const user: StoredUser = { id: newId(), name: name.trim(), email, lang: lang as LangCode, salt, hash: await pwHash(password, salt) };
    write(K.users, [...users, user]);
    return { token: `local.${user.id}`, user: publicUser(user) };
  },
  async login(email, password) {
    await delay();
    const u = read<StoredUser[]>(K.users, []).find((x) => x.email === email.trim().toLowerCase());
    if (!u || (await pwHash(password, u.salt)) !== u.hash) throw new ApiError(401, 'Email or password is incorrect');
    return { token: `local.${u.id}`, user: publicUser(u) };
  },
  async demo() {
    const id = newId();
    const user: StoredUser = { id, name: 'Ravi Kumar', email: `demo-${id}@demo.ghartrack.app`, lang: 'en', salt: '', hash: '' };
    write(K.users, [...read<StoredUser[]>(K.users, []), user]);
    saveProject(demoProject(), id);
    return { token: `local.${id}`, user: publicUser(user) };
  },
  async me() {
    const uid = currentUserId();
    const u = read<StoredUser[]>(K.users, []).find((x) => x.id === uid);
    if (!u) { useAuth.getState().logout(); throw new ApiError(401, 'Please sign in'); }
    return publicUser(u);
  },
  async updateMe(patch) {
    const uid = currentUserId();
    const users = read<StoredUser[]>(K.users, []).map((u) => (u.id === uid ? { ...u, ...patch } : u));
    write(K.users, users);
    return publicUser(users.find((u) => u.id === uid)!);
  },
  async list() {
    return read<string[]>(K.projects(currentUserId()), []).map((id) => read<(Project & { updatedAt?: string }) | null>(K.project(id), null)).filter(Boolean)
      .map((p) => ({ id: p!.id, name: p!.name, startDate: p!.startDate, budget: p!.budget, updatedAt: p!.updatedAt || '' }));
  },
  async get(id) { return ownedProject(id); },
  async create(design, name) { return saveProject(newProject(design, name)); },
  async createDemo() { return saveProject(demoProject()); },
  async remove(id) {
    const uid = currentUserId();
    ownedProject(id);
    write(K.projects(uid), read<string[]>(K.projects(uid), []).filter((x) => x !== id));
    localStorage.removeItem(K.project(id));
  },
  async updateDesign(id, design, changes, name) {
    const p = ownedProject(id);
    p.design = design; p.changes = changes; p.milestones = syncMilestones(p.milestones, design);
    if (design.budget) p.budget = design.budget;
    if (name) p.name = name;
    return saveProject(p);
  },
  async addEntries(id, input) {
    const p = ownedProject(id);
    const r = applyEntries(p, { ...input, date: input.date || isoDate() });
    return { ...r, project: saveProject(p) };
  },
  async deleteEntry(id, entryId) {
    const p = ownedProject(id);
    p.entries = p.entries.filter((e) => e.id !== entryId);
    return saveProject(p);
  },
  async setMilestone(id, milestoneId, status) {
    const p = ownedProject(id);
    const m = p.milestones.find((x) => x.id === milestoneId);
    if (m) { m.status = status; m.date = status === 'done' ? m.date || isoDate() : status === 'pending' ? null : m.date; }
    return saveProject(p);
  },
};

// ---------------- Backend selection ----------------
let chosen: Promise<Backend> | null = null;
export function backend(): Promise<Backend> {
  if (!chosen) {
    const forced = import.meta.env.VITE_BACKEND as string | undefined;
    chosen = forced === 'browser' ? Promise.resolve(browser) : forced === 'server' ? Promise.resolve(server)
      : fetch('/api/health', { signal: AbortSignal.timeout(3000) })
        .then((r) => r.json())
        .then((j) => (j?.ok ? server : browser))
        .catch(() => browser);
  }
  return chosen;
}
export const backendMode = async () => (await backend()).mode;

export const authApi = {
  login: async (email: string, password: string) => (await backend()).login(email, password),
  signup: async (name: string, email: string, password: string, lang: string) => (await backend()).signup(name, email, password, lang),
  demo: async () => (await backend()).demo(),
  me: async () => (await backend()).me(),
  update: async (patch: Partial<Pick<User, 'name' | 'lang'>>) => (await backend()).updateMe(patch),
};

export const projectApi = {
  list: async () => (await backend()).list(),
  get: async (id: string) => (await backend()).get(id),
  create: async (design: Design, name?: string) => (await backend()).create(design, name),
  createDemo: async () => (await backend()).createDemo(),
  remove: async (id: string) => (await backend()).remove(id),
  updateDesign: async (id: string, design: Design, changes: Project['changes'], name?: string) => (await backend()).updateDesign(id, design, changes, name),
  addEntries: async (id: string, input: NewEntriesInput) => (await backend()).addEntries(id, input),
  deleteEntry: async (id: string, entryId: string) => (await backend()).deleteEntry(id, entryId),
  setMilestone: async (id: string, milestoneId: string, status: MilestoneStatus) => (await backend()).setMilestone(id, milestoneId, status),
};

/** Back-compat helper used by flow controllers. */
export const getRepository = async () => projectApi;
