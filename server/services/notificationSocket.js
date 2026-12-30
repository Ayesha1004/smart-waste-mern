import crypto from "crypto";
import { Server } from "socket.io";

let io;
const tickets = new Map();
const TTL = 60_000;

function room(userId) {
  return `resident-notifications:${String(userId)}`;
}

// One-time tickets are issued ONLY by the existing authenticated REST API.
// Never trust a user ID supplied by a client. No JWT storage-key assumptions.
export function issueSocketTicket(userId) {
  const now = Date.now();
  for (const [key, value] of tickets) {
    if (value.expires <= now) tickets.delete(key);
  }
  // Bound memory even if an authenticated user repeatedly requests tickets.
  if (tickets.size >= 10_000) throw new Error("Too many outstanding socket tickets");
  const ticket = crypto.randomBytes(32).toString("hex");
  tickets.set(ticket, { userId: String(userId), expires: now + TTL });
  return ticket;
}

export function initNotificationSocket(httpServer, allowedOrigins) {
  io = new Server(httpServer, {
    cors: { origin: allowedOrigins, credentials: true },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  });
  io.use((socket, next) => {
    const ticket = socket.handshake.auth?.ticket;
    const record = typeof ticket === "string" ? tickets.get(ticket) : undefined;
    if (!record || record.expires <= Date.now()) {
      if (record) tickets.delete(ticket);
      return next(new Error("Unauthorized notification connection"));
    }
    tickets.delete(ticket);
    socket.data.userId = record.userId;
    next();
  });
  io.on("connection", (socket) => {
    socket.join(room(socket.data.userId));
  });
  return io;
}

// Send only an invalidation, not report details. GET /notifications must still
// authenticate and scope all records to the logged-in user.
export function notifyUser(userId) {
  io?.to(room(userId)).emit("notifications:changed");
}
