// Counts visits with Vercel Web Analytics (no cookies). Only on the live site: on your own computer the script does not exist, and the tests would see that as an error.
// Kept apart from main.js on purpose: whatever happens here, the game has already started.
import { inject } from '@vercel/analytics';
const local = /^(localhost|127\.|10\.|192\.168\.|\[)/.test(location.hostname);
if (import.meta.env.PROD && !local) inject({ mode: 'production' });
