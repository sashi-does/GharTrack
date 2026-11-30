import type { FastifyInstance, FastifyRequest } from 'fastify';
import { applyEntries, demoProject, isoDate, newProject, syncMilestones, type Design, type NewEntriesInput, type Project } from '@ghartrack/core';
import { requireAuth } from '../auth.js';
import { repo } from '../db.js';
import { persistPhoto } from '../photos.js';
import { createProjectSchema, entriesSchema, milestonePatchSchema, updateDesignSchema } from '../schemas.js';

/** Loads a project the signed-in user owns (404 otherwise — never reveal other users' ids). */
function owned(req: FastifyRequest<{ Params: { id: string } }>): Project {
  const owner = repo.ownerOf(req.params.id);
  const p = owner === req.userId ? repo.get(req.params.id) : null;
  if (!p) throw Object.assign(new Error('Project not found'), { statusCode: 404 });
  return p;
}

function persistNew(p: Project, userId: string): Project {
  for (const e of p.entries) e.photo = persistPhoto(e.photo);
  repo.create(p, userId);
  return repo.get(p.id)!;
}

type P = { Params: { id: string } };

export async function projectRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.get('/projects', async (req) => repo.list(req.userId));

  app.post('/projects', async (req, reply) => {
    const body = createProjectSchema.parse(req.body);
    reply.code(201);
    return persistNew(newProject(body.design as Design, body.name), req.userId);
  });

  app.post('/projects/demo', async (req, reply) => {
    reply.code(201);
    return persistNew(demoProject(), req.userId);
  });

  app.get<P>('/projects/:id', async (req) => owned(req));

  app.delete<P>('/projects/:id', async (req, reply) => {
    owned(req);
    repo.remove(req.params.id);
    return reply.code(204).send();
  });

  app.put<P>('/projects/:id/design', async (req) => {
    const p = owned(req);
    const body = updateDesignSchema.parse(req.body);
    const design = body.design as Design;
    repo.updateDesign(p.id, design, body.changes, syncMilestones(p.milestones, design), design.budget || p.budget, body.name);
    return repo.get(p.id);
  });

  app.post<P>('/projects/:id/entries', async (req, reply) => {
    const p = owned(req);
    const body = entriesSchema.parse(req.body) as NewEntriesInput;
    const result = applyEntries(p, { ...body, photo: persistPhoto(body.photo), date: body.date || isoDate() });
    repo.insertEntries(p.id, result.entries);
    repo.upsertMilestones(p.id, result.milestones);
    repo.touch(p.id);
    reply.code(201);
    return { ...result, project: repo.get(p.id) };
  });

  app.delete<{ Params: { id: string; entryId: string } }>('/projects/:id/entries/:entryId', async (req, reply) => {
    owned(req);
    if (!repo.deleteEntry(req.params.id, req.params.entryId)) return reply.code(404).send({ error: 'Entry not found' });
    return repo.get(req.params.id);
  });

  app.patch<{ Params: { id: string; mid: string } }>('/projects/:id/milestones/:mid', async (req, reply) => {
    const p = owned(req);
    const body = milestonePatchSchema.parse(req.body);
    const m = p.milestones.find((x) => x.id === req.params.mid);
    if (!m) return reply.code(404).send({ error: 'Milestone not found' });
    m.status = body.status;
    m.date = body.status === 'done' ? body.date || m.date || isoDate() : body.status === 'pending' ? null : m.date;
    repo.upsertMilestones(p.id, [m]);
    return repo.get(p.id);
  });
}
