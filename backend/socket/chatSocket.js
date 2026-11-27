import jwt from "jsonwebtoken";
import Message from "../models/Message.js";

/* =====================================================
   ✅ REAL-TIME CHAT (Socket.IO)
   -----------------------------------------------------
   - JWT verified on the handshake (same secret as REST)
   - One deterministic room per conversation pair:
       chat:<sorted user ids>
   - Messages are persisted in MongoDB (single source of
     truth), then pushed to everyone in the room.
   - Offline users simply load history from the REST API.
   ===================================================== */

const roomOf = (a, b) => `chat:${[String(a), String(b)].sort().join("__")}`;

export default function initChatSocket(io) {
  /* Track online users: userId -> Set<socketId>
     (in-memory, fine for one instance; use the Redis
     adapter when scaling to multiple instances) */
  const onlineUsers = new Map();

  /* ✅ Handshake auth — reject sockets without a valid JWT */
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Not authorized, no token"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      socket.userId = decoded.id; // attach identity to the socket

      next();
    } catch (error) {
      next(new Error("Not authorized, token invalid"));
    }
  });

  io.on("connection", (socket) => {
    /* ✅ Register this socket under its user */
    if (!onlineUsers.has(socket.userId)) {
      onlineUsers.set(socket.userId, new Set());
    }
    onlineUsers.get(socket.userId).add(socket.id);

    console.log(`🟢 User ${socket.userId} connected (${socket.id})`);

    /* ✅ Join the room for the open conversation */
    socket.on("join_chat", ({ otherUserId } = {}) => {
      if (!otherUserId) return;

      socket.join(roomOf(socket.userId, otherUserId));
    });

    /* ✅ Send message: persist first, then push to the room
       (sender included — every open tab gets the echo) */
    socket.on("send_message", async ({ receiverId, text } = {}, ack) => {
      try {
        if (!receiverId || !text || !text.trim()) {
          ack?.({ ok: false, error: "receiverId and text are required" });
          return;
        }

        const message = await Message.create({
          sender: socket.userId,
          receiver: receiverId,
          text: text.trim(),
        });

        io.to(roomOf(socket.userId, receiverId)).emit(
          "receive_message",
          message
        );

        ack?.({ ok: true, message });
      } catch (error) {
        console.error("❌ send_message error:", error.message);
        ack?.({ ok: false, error: "Message failed" });
      }
    });

    /* ✅ Typing indicator — forwarded to the other user only */
    socket.on("typing", ({ receiverId, isTyping } = {}) => {
      if (!receiverId) return;

      socket
        .to(roomOf(socket.userId, receiverId))
        .emit("typing", { userId: socket.userId, isTyping: !!isTyping });
    });

    /* ✅ Cleanup */
    socket.on("disconnect", () => {
      const sockets = onlineUsers.get(socket.userId);

      if (!sockets) return;

      sockets.delete(socket.id);

      if (sockets.size === 0) {
        onlineUsers.delete(socket.userId);
      }

      console.log(`🔴 User ${socket.userId} disconnected`);
    });
  });
}
