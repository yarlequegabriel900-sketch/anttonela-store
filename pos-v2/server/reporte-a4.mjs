const CAJAS = ["CAJA-1","CAJA-2","CAJA-3"];
const MAX_VENTAS = 5000;

export async function consultarReporteA4(db, datos, usuario) {
    // This report is never accessible from a cashier session, even through a direct request.
    if(usuario?.rol !== "ADMIN") return {ok:false,mensaje:"Reporte exclusivo del administrador"};
    const fecha=datos?.desde;
    const caja=datos?.vendedor || null;
    if(typeof fecha!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
        Number.isNaN(Date.parse(fecha)) || new Date(fecha).toISOString().slice(0,10)!==fecha ||
        datos.hasta!==fecha || (caja!==null && !CAJAS.includes(caja))) {
        return {ok:false,mensaje:"Seleccione una fecha y una caja validas."};
    }
    // One read-only statement: the sales and their payments belong to the same database snapshot.
    const r=await db.query(`
        WITH ventas AS (
            SELECT id,operation_id,sale_number,seller,created_at,
                   customer_name,total,change_amount
              FROM pos_v2.sales
             WHERE created_at >= ($1::date::timestamp AT TIME ZONE 'America/Lima')
               AND created_at < (($1::date + 1)::timestamp AT TIME ZONE 'America/Lima')
               AND seller IN ('CAJA-1','CAJA-2','CAJA-3')
               AND ($2::text IS NULL OR seller=$2::text)
             ORDER BY created_at DESC,id DESC
             LIMIT $3
        )
        SELECT v.operation_id AS "idOperacion",v.sale_number AS numero,
               v.seller AS caja,coalesce(nullif(v.customer_name,''),'GENERAL') AS cliente,
               to_char(v.created_at AT TIME ZONE 'America/Lima','HH24:MI:SS') AS hora,
               v.total::text AS total,v.change_amount::text AS vuelto,
               p.efectivo,p.yape,p.plin,p.otros,p.cantidad,p.invalidos
          FROM ventas v
          CROSS JOIN LATERAL (
              SELECT coalesce(sum(amount) FILTER(WHERE method='EFECTIVO'),0)::text AS efectivo,
                     coalesce(sum(amount) FILTER(WHERE method='YAPE'),0)::text AS yape,
                     coalesce(sum(amount) FILTER(WHERE method='PLIN'),0)::text AS plin,
                     coalesce(sum(amount) FILTER(WHERE method='OTROS'),0)::text AS otros,
                     count(*)::integer AS cantidad,
                     count(*) FILTER(WHERE method IS NULL OR method NOT IN ('EFECTIVO','YAPE','PLIN','OTROS')
                                        OR amount IS NULL OR amount<=0)::integer AS invalidos
                FROM pos_v2.payments
               WHERE sale_id=v.id
          ) p
         ORDER BY v.created_at DESC,v.id DESC
    `,[fecha,caja,MAX_VENTAS+1]);
    if(r.rows.length>MAX_VENTAS) return {ok:false,mensaje:"Hay mas de 5000 ventas en esta seleccion. Elija una caja individual. No se genero un reporte parcial."};
    return {ok:true,fecha,caja:caja||"TODAS",generado:new Date().toISOString(),ventas:r.rows};
}