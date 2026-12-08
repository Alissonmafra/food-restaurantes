// Lista os domínios próprios prontos para ativar (DNS verificado + restaurante publicado). Usado por deploy/sync-domains.sh.
import { db } from "../db.js";
for (const r of db.prepare("SELECT custom_domain FROM restaurants WHERE custom_domain IS NOT NULL AND domain_ok = 1 AND published = 1 ORDER BY custom_domain").all())
  console.log(r.custom_domain);
