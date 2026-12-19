import pg from "pg";

let pool;

export function obtenerBasePOS() {

    if (!process.env.POS_V2_DATABASE_URL) {
        throw new Error("Base POS no configurada");
    }

    if (!process.env.POS_V2_DATABASE_CA) {
        throw new Error("Certificado TLS no configurado");
    }

    if (!pool) {

        const url = new URL(process.env.POS_V2_DATABASE_URL);

        for (const parametro of [
            "sslmode",
            "sslcert",
            "sslkey",
            "sslrootcert",
            "ssl"
        ]) {
            url.searchParams.delete(parametro);
        }

        pool = new pg.Pool({
            connectionString:url.toString(),

            ssl:{
                ca:process.env.POS_V2_DATABASE_CA,
                rejectUnauthorized:true
            },

            max:5,
            idleTimeoutMillis:30000,
            connectionTimeoutMillis:10000,
            statement_timeout:15000
        });
    }

    return pool;
}