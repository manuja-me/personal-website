import { copyFileSync, mkdirSync } from "node:fs";

// Serve both security policy URLs from the same generated content.
mkdirSync("dist/.well-known", { recursive: true });
copyFileSync("dist/security.txt", "dist/.well-known/security.txt");
