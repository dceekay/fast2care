import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDbPool, initDatabase } from "./db/pool.js";

const config = loadConfig();
const pool = createDbPool(config);

async function bootstrap() {
  try {
    await initDatabase(pool);
    console.log(`Connected to MySQL database "${config.db.database}" and verified all tables.`);
  } catch (err) {
    console.error("MySQL initialization error:", err instanceof Error ? err.message : err);
    process.exit(1);
  }

  const app = createApp(config, pool);
  app.listen(config.port, () => {
    console.log(`Fast2Care API listening on http://localhost:${config.port}`);
  });
}

void bootstrap();
