# Carrot Battle Arena - Production Deployment Guide

## Prerequisites
- Node.js >= 20.x
- PostgreSQL >= 14 (or managed Cloud SQL)
- Port 3000 accessible with WebSocket upgrade support

## 1. Environment Configuration
Copy `.env.example` to `.env` and set:
```bash
PORT=3000
NODE_ENV=production
APP_URL=https://your-domain.com
DATABASE_URL=postgres://user:password@localhost:5432/carrot_arena
ADMIN_SECRET_KEY=CARROT_ADMIN_KEY_SECURE
```

## 2. Database Migration
Apply the PostgreSQL schema:
```bash
psql -U postgres -d carrot_arena -f src/server/schema.sql
```

## 3. Production Build & Start
```bash
npm run build
npm start
```

## 4. Reverse Proxy Setup (Nginx)
Configure Nginx for WebSocket upgrade headers:
```nginx
server {
    listen 80;
    server_name carrotarena.example.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 5. Health Check Endpoint
- Probe: `GET /api/health`
- Response: `{"status": "healthy", "uptime": 1245.2, "activeMatches": 3}`
