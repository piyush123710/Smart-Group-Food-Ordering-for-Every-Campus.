import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { createApiApp } from './server/app.js';
dotenv.config();
const PORT = 3000;
let io = null;
const app = createApiApp({
    hasRealtimeSocket: () => Boolean(io),
    emit: (event, payload) => {
        io?.emit(event, payload);
    },
});
const httpServer = http.createServer(app);
io = new SocketIOServer(httpServer, {
    cors: {
        origin: false,
    },
});
io.on('connection', (socket) => {
    socket.on('circle:join', (circleId) => {
        if (typeof circleId === 'string' && circleId.trim()) {
            socket.join(`circle:${circleId}`);
        }
    });
});
async function startServer() {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    }
    else {
        const distDir = path.resolve(process.cwd(), 'dist');
        app.use(express.static(distDir));
        app.get('*', (req, res, next) => {
            if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
                return next();
            }
            const indexFile = path.join(distDir, 'index.html');
            if (fs.existsSync(indexFile)) {
                res.sendFile(indexFile);
            }
            else {
                res.status(404).send('Build output not found.');
            }
        });
    }
    httpServer.listen(PORT, '0.0.0.0', () => {
        console.log(`CampusBite AI + Socket.IO server listening on http://0.0.0.0:${PORT}`);
    });
}
startServer().catch((err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
});
