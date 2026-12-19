# Carrot Battle Arena - Installation & Setup Guide

## Quick Start (Development)

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Start Dev Server (Full Stack with Express & WebSockets)**:
   ```bash
   npm run dev
   ```
   The application runs on `http://localhost:3000`.

3. **Run Automated Test Suites**:
   ```bash
   npm test
   # Or directly:
   node --test src/game/*.test.ts
   ```

4. **Build Production Bundle**:
   ```bash
   npm run build
   ```

## Architecture Overview
- **Frontend**: React 19, TypeScript, HTML5 2D Canvas, Tailwind CSS, Lucide icons, Canvas-Confetti, Web Audio API Sound Synthesizer.
- **Backend**: Node.js, Express.js, Socket.IO real-time multiplayer server.
- **Physics Engine**: Server-authoritative continuous rotation and geometric collision detection distinguishing safe side touches from direct center hits.
- **Database**: PostgreSQL production schema (`src/server/schema.sql`) and file-backed transactional relational engine (`data/carrot_arena_store.json`).
- **Authentication**: Guest one-click access and password-hashed user registration.
- **Admin Operations**: Protected dashboard accessible via `CARROT_ADMIN_KEY_SECURE`.
