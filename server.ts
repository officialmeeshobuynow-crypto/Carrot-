/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import { db } from './src/server/db.ts';
import { GameServerManager } from './src/server/gameServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 20000,
  pingInterval: 10000,
});

app.use(express.json());

// Initialize multiplayer game server
const gameServer = new GameServerManager(io);

// ==========================================
// REST API ROUTES
// ==========================================

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    activeMatches: (gameServer as any).activeMatches.size,
  });
});

// Auth endpoints
app.post('/api/auth/register', (req, res) => {
  try {
    const { username, password, avatar } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    const user = db.registerUser(username, password, avatar || '🥕');
    res.json({ user });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Registration failed' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    const user = db.loginUser(username, password);
    res.json({ user });
  } catch (err: any) {
    res.status(401).json({ error: err.message || 'Invalid credentials' });
  }
});

app.post('/api/auth/guest', (req, res) => {
  try {
    const { customName } = req.body;
    const user = db.createGuestUser(customName);
    res.json({ user });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create guest account' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const userId = req.headers['x-user-id'] as string;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const user = db.getUserAccount(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

app.put('/api/auth/profile', (req, res) => {
  const userId = req.headers['x-user-id'] as string;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const { displayName, avatar } = req.body;
  const updated = db.updateProfile(userId, displayName, avatar);
  res.json({ user: updated });
});

// Leaderboard endpoint
app.get('/api/leaderboard', (req, res) => {
  const period = (req.query.period as any) || 'all_time';
  const leaderboard = db.getLeaderboard(period);
  res.json({ leaderboard });
});

// Match history endpoint
app.get('/api/history', (req, res) => {
  const userId = req.query.userId as string;
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  const history = db.getMatchHistory(userId);
  res.json({ history });
});

// Admin endpoints
app.get('/api/admin/stats', (req, res) => {
  const adminKey = req.headers['x-admin-key'];
  if (adminKey !== 'CARROT_ADMIN_KEY_SECURE') {
    return res.status(403).json({ error: 'Forbidden. Admin credentials required.' });
  }
  const stats = db.getAdminStats();
  res.json({
    ...stats,
    currentConfig: gameServer.currentConfig,
  });
});

app.post('/api/admin/config', (req, res) => {
  const adminKey = req.headers['x-admin-key'];
  if (adminKey !== 'CARROT_ADMIN_KEY_SECURE') {
    return res.status(403).json({ error: 'Forbidden. Admin credentials required.' });
  }

  const { rotationSpeedRps, centerZoneRadius, matchDurationSeconds } = req.body;
  if (rotationSpeedRps !== undefined) gameServer.currentConfig.rotationSpeedRps = Number(rotationSpeedRps);
  if (centerZoneRadius !== undefined) gameServer.currentConfig.centerZoneRadius = Number(centerZoneRadius);
  if (matchDurationSeconds !== undefined) gameServer.currentConfig.matchDurationSeconds = Number(matchDurationSeconds);

  db.logAdminAction('admin', 'UPDATE_GAME_CONFIG', 'CONFIG', undefined, JSON.stringify(req.body));

  res.json({
    success: true,
    config: gameServer.currentConfig,
  });
});

// ==========================================
// VITE MIDDLEWARE / STATIC ASSETS
// ==========================================
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(`Carrot Battle Arena server running on port ${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
