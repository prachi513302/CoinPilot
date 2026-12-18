import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const projectRoot = path.resolve(backendRoot, "..");

// Root .env holds app secrets. Backend/.env holds SMTP settings.
// Existing variables are kept, so the root file wins on duplicates.
dotenv.config({ path: path.join(projectRoot, ".env") });
dotenv.config({ path: path.join(backendRoot, ".env") });
