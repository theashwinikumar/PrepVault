import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createConnection } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const backend = fileURLToPath(new URL("../fastapi_backend/", import.meta.url));
const python = join(backend, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

function hasListener() {
  return new Promise(resolve => {
    const socket = createConnection({ host: "127.0.0.1", port: 8000 });
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
  });
}

// Development only. Never replace an existing listener or start a network-facing API.
export default function localApi() {
  return {
    name: "prepvault-local-api",
    apply: "serve",
    async configureServer(server) {
      if (process.env.PREPVAULT_SKIP_API === "1" || !server.httpServer || await hasListener()) return;
      if (!existsSync(python) || !existsSync(join(backend, ".env"))) {
        server.config.logger.warn("Start FastAPI on port 8000 or configure fastapi_backend/.venv and .env.");
        return;
      }
      const child = spawn(python, ["-B", "-m", "uvicorn", "app.main:app", "--env-file", ".env",
        "--host", "127.0.0.1", "--port", "8000"], {
        cwd: backend, stdio: "inherit", windowsHide: true,
      });
      const close = () => {
        if (child.exitCode === null && !child.killed) child.kill();
      };
      server.httpServer.once("close", close);
      process.once("exit", close);
      child.once("error", () => server.config.logger.error("Could not start local FastAPI."));
      child.once("exit", code => {
        process.off("exit", close);
        server.httpServer.off("close", close);
        if (code && !child.killed) server.config.logger.warn("FastAPI exited. Check the backend startup logs.");
      });
    },
  };
}
