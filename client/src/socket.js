import { io } from 'socket.io-client';

const API_BASE_URL =
    import.meta.env.VITE_API_URL || 'http://localhost:5000';

const socket = io(API_BASE_URL, {
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
});

export default socket;