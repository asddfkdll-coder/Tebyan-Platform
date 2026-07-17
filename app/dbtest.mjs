import mysql from "mysql2/promise";
import { config } from "dotenv";
config();
const url = new URL(process.env.DATABASE_URL);
console.log("host:", url.hostname, "port:", url.port);
try {
  const conn = await mysql.createConnection({
    host: url.hostname,
    port: Number(url.port),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectTimeout: 15000,
  });
  const [rows] = await conn.query("SELECT COUNT(*) AS c FROM users");
  console.log("CONNECTED, users:", rows[0].c);
  await conn.end();
} catch (e) {
  console.error("FAILED:", e.message, e.code);
}
