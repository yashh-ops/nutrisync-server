import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js"; // validates environment variables on import
import { createApp } from "./app.js";

await connectDB();

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`NutriSync API listening on port ${env.port} (${env.nodeEnv})`);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) =>
  console.error("Unhandled rejection:", reason),
);
