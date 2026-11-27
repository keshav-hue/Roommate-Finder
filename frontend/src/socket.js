import { io } from "socket.io-client";

/* =====================================================
   ✅ Socket.IO client (singleton)
   -----------------------------------------------------
   - One shared connection for the whole app
   - JWT sent on the handshake via auth.token
   - REST stays responsible for history; Socket.IO for
     live delivery and typing
   ===================================================== */

let socket = null;

export const connectSocket = (token) => {
  if (!token) return null;

  // Reuse the existing connection if it's alive
  if (socket && socket.connected) return socket;

  // Token changed / previous socket dead -> fresh connection
  if (socket) socket.disconnect();

  socket = io(import.meta.env.VITE_API_BASE_URL, {
    auth: { token },
    transports: ["websocket", "polling"], // websocket first, fallback allowed
  });

  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
