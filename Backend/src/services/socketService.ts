import type { Server } from "socket.io";

let io: Server | null = null;

export const setSocketServer = (server: Server): void => {
  io = server;
  console.log("Socket server initialized.");
};

export const emitToUser = (
  userId: string,
  event: string,
  payload: unknown
): void => {
  const room = `user:${userId}`;

  if (!io) {
    console.error("Socket server is not initialized.");
    return;
  }

  io.to(room).emit(event, payload);
};