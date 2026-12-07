import dotenv from 'dotenv';
import { createApiApp } from '../server/app.js';
dotenv.config();
const app = createApiApp();
export default function handler(req, res) {
    if (req.url) {
        const parsed = new URL(req.url, 'http://localhost');
        const vpath = parsed.searchParams.get('__vpath');
        if (vpath !== null) {
            parsed.searchParams.delete('__vpath');
            const cleanPath = vpath.replace(/^\/+/, '');
            const qs = parsed.searchParams.toString();
            req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
        }
    }
    return app(req, res);
}
