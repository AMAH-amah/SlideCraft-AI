import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { readJSON, writeJSON, deleteFile, dataPath } from '../fileStore.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();
router.use(verifyToken);

const isValidUUID = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

const getUserDir = (userId) => path.join(dataPath, 'projects', userId);
const getIndexFile = (userId) => path.join(getUserDir(userId), 'index.json');
const getProjectFile = (userId, projectId) => path.join(getUserDir(userId), `${projectId}.json`);

const writeLocks = new Set();
const acquireLock = async (userId) => {
  while (writeLocks.has(userId)) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  writeLocks.add(userId);
};
const releaseLock = (userId) => writeLocks.delete(userId);

// 1. Get all projects (lightweight list from index.json)
router.get('/', async (req, res) => {
  try {
    const indexFile = getIndexFile(req.user.userId);
    const projects = await readJSON(indexFile, []);
    projects.sort((a, b) => b.updatedAt - a.updatedAt);
    res.json(projects);
  } catch (error) {
    console.error('Fetch projects error:', error);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

// 2. Get single project (full data)
router.get('/:id', async (req, res) => {
  if (!isValidUUID(req.params.id)) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  try {
    const projFile = getProjectFile(req.user.userId, req.params.id);
    const project = await readJSON(projFile);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json(project);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

// 3. Create or update a project (Full Save)
router.put('/:id', async (req, res) => {
  if (!isValidUUID(req.params.id)) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  const userId = req.user.userId;
  const projectId = req.params.id;
  const projectData = req.body;

  if (projectId !== projectData.id) {
    return res.status(400).json({ error: 'ID mismatch' });
  }

  projectData.updatedAt = Date.now();

  await acquireLock(userId);
  try {
    const projFile = getProjectFile(userId, projectId);
    await writeJSON(projFile, projectData);

    const indexFile = getIndexFile(userId);
    let index = await readJSON(indexFile, []);

    const indexEntry = {
      id: projectData.id,
      name: projectData.name,
      currentStep: projectData.currentStep,
      slideCount: projectData.slides?.length || 0,
      createdAt: projectData.createdAt,
      updatedAt: projectData.updatedAt
    };

    const existingIdx = index.findIndex(p => p.id === projectId);
    if (existingIdx >= 0) {
      index[existingIdx] = indexEntry;
    } else {
      index.push(indexEntry);
    }

    await writeJSON(indexFile, index);
    res.json(projectData);
  } catch (error) {
    console.error('Save project error:', error);
    res.status(500).json({ error: 'Failed to save project' });
  } finally {
    releaseLock(userId);
  }
});

// 4. Create new project (POST)
router.post('/', async (req, res) => {
  const userId = req.user.userId;
  const projectData = req.body;

  if (!projectData.id) projectData.id = crypto.randomUUID();
  if (!projectData.createdAt) projectData.createdAt = Date.now();
  projectData.updatedAt = Date.now();

  await acquireLock(userId);
  try {
    const projFile = getProjectFile(userId, projectData.id);
    await writeJSON(projFile, projectData);

    const indexFile = getIndexFile(userId);
    let index = await readJSON(indexFile, []);

    index.unshift({
      id: projectData.id,
      name: projectData.name,
      currentStep: projectData.currentStep,
      slideCount: projectData.slides?.length || 0,
      createdAt: projectData.createdAt,
      updatedAt: projectData.updatedAt
    });

    await writeJSON(indexFile, index);
    res.status(201).json(projectData);
  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ error: 'Failed to create project' });
  } finally {
    releaseLock(userId);
  }
});

// 5. Delete project
router.delete('/:id', async (req, res) => {
  if (!isValidUUID(req.params.id)) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  const userId = req.user.userId;
  const projectId = req.params.id;

  await acquireLock(userId);
  try {
    const projFile = getProjectFile(userId, projectId);
    await deleteFile(projFile);

    const indexFile = getIndexFile(userId);
    let index = await readJSON(indexFile, []);
    index = index.filter(p => p.id !== projectId);
    await writeJSON(indexFile, index);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ error: 'Failed to delete project' });
  } finally {
    releaseLock(userId);
  }
});

// 6. Duplicate project
router.post('/:id/duplicate', async (req, res) => {
  if (!isValidUUID(req.params.id)) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  const userId = req.user.userId;
  const srcId = req.params.id;

  await acquireLock(userId);
  try {
    const srcFile = getProjectFile(userId, srcId);
    const srcProject = await readJSON(srcFile);

    if (!srcProject) {
      releaseLock(userId);
      return res.status(404).json({ error: 'Source project not found' });
    }

    const newProject = {
      ...srcProject,
      id: crypto.randomUUID(),
      name: `${srcProject.name} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const destFile = getProjectFile(userId, newProject.id);
    await writeJSON(destFile, newProject);

    const indexFile = getIndexFile(userId);
    let index = await readJSON(indexFile, []);
    index.unshift({
      id: newProject.id,
      name: newProject.name,
      currentStep: newProject.currentStep,
      slideCount: newProject.slides?.length || 0,
      createdAt: newProject.createdAt,
      updatedAt: newProject.updatedAt
    });
    await writeJSON(indexFile, index);

    res.status(201).json(newProject);
  } catch (error) {
    console.error('Duplicate error:', error);
    res.status(500).json({ error: 'Failed to duplicate project' });
  } finally {
    releaseLock(userId);
  }
});

export default router;