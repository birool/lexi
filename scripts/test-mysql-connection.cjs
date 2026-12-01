require("dotenv").config();
const mariadb = require("mariadb");

const u = new URL(process.env.DATABASE_URL);

const pool = mariadb.createPool({
  host: "127.0.0.1",
  port: Number(u.port || 3306),
  user: decodeURIComponent(u.username),
  password: decodeURIComponent(u.password),
  database: decodeURIComponent(u.pathname.slice(1)),
  connectionLimit: 1,
  connectTimeout: 5000
});

(async () => {
  try {
    const conn = await pool.getConnection();
    const rows = await conn.query(
      "SELECT VERSION() AS version, DATABASE() AS db"
    );

    console.log("MYSQL CONNECTION SUCCESS");
    console.log(rows[0]);

    conn.release();
  } catch (e) {
    console.log("MYSQL CONNECTION FAILED");
    console.log("Code:", e.code || "unknown");
    console.log("Message:", e.message);
  } finally {
    await pool.end();
  }
})();
