// Cópia diária do banco (consistente, com o app rodando) em /data/backups; mantém 14 dias.
import { backup } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { db, DATA_DIR } from "../db.js";
const dir = path.join(DATA_DIR, "backups");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `food-${new Date().toISOString().slice(0, 10)}.db`);
await backup(db, file);
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".db")).sort().slice(0, -14)) fs.rmSync(path.join(dir, f));
console.log("backup:", file);
