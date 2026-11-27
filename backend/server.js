import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import connectDB from "./config/db.js";
import initChatSocket from "./socket/chatSocket.js";

import userRoutes from "./routes/userRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

dotenv.config();
connectDB();

const app = express();

/* ✅ Shared origins for REST + WebSocket */
const allowedOrigins = [
  "http://localhost:5173", // local dev
  "https://roommate-finder-ten.vercel.app", // vercel frontend
];

/* ✅ FIXED CORS (Production Ready) */
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

/* Middleware */
app.use(express.json());

/* Test Route */
app.get("/", (req, res) => {
  res.send("✅ API is running...");
});

/* Routes */
app.use("/api/users", userRoutes);
app.use("/api/profiles", profileRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/admin", adminRoutes);

/* Port */
const PORT = process.env.PORT || 8088;

/* ✅ Real-time chat — HTTP server shared by Express + Socket.IO */
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

initChatSocket(io);

httpServer.listen(PORT, () =>
  console.log(`✅ Server running on port ${PORT}`)
);
