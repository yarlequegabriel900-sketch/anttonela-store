import pg from "pg";

let pool;

export function obtenerBasePOS() {

    if (!process.env.POS_V2_DATABASE_URL) {
        throw new Error("Base POS no configurada");
    }

    if (!pool) {
        pool = new pg.Pool({
            connectionString:process.env.POS_V2_DATABASE_URL,
            max:5,
            idleTimeoutMillis:30000,
            connectionTimeoutMillis:5000,
            statement_timeout:15000
        });
    }

    return pool;
}
