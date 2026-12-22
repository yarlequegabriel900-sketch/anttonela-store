export const CATEGORIES = ['DAMA','VARÓN','NIÑO','NIÑA','ACCESORIOS','UNISEX','SIN CLASIFICAR'];
export const ZONES = [...CATEGORIES.slice(0,5),'NOVEDADES','UNISEX','SIN CLASIFICAR'];
export function normalizeCode(input) {
  let value = String(input ?? '').trim().toUpperCase().replace(/^\*([^*]+)\*$/, '$1');
  if (/^\d{1,4}$/.test(value)) value = 'A' + value.padStart(4,'0');
  return /^A\d{4}$/.test(value) ? value : '';
}
export function parseBaseline(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/,'').split(/\r?\n/).filter(line => line.trim());
  if (lines.length > 2001) throw new Error('Máximo 2.000 códigos por auditoría.');
  const rows = [], seen = new Set();
  for (let i=0;i<lines.length;i++) {
    const cells=lines[i].split('\t');
    if (i===0 && /^(C[ÓO]DIGO|N[°º])$/i.test(cells[0].trim())) continue;
    if (cells.length===8) cells.shift(); // A:H: número, código, descripción, stock, conteo, diferencia, ubicación, categoría
    if (cells.length!==7 && cells.length!==4) throw new Error(`Fila ${i+1}: copia las columnas B:H del inventario físico.`);
    const code=normalizeCode(cells[0]);
    const description=cells[1].trim();
    let raw=cells[2].trim();
    if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) raw=raw.replace(/[.,]/g,'');
    const erp_units=Number(raw);
    let category=(cells[cells.length-1]??'').trim().toUpperCase() || 'SIN CLASIFICAR';
    if (category==='VARON') category='VARÓN';
    if (!code || !description || description.length>300 || !/^\d+$/.test(raw) || !Number.isSafeInteger(erp_units) || erp_units>2147483647 || !CATEGORIES.includes(category)) throw new Error(`Fila ${i+1}: código, descripción, stock o categoría inválidos.`);
    if (seen.has(code)) throw new Error(`Código duplicado: ${code}. Corrige la lista antes de iniciar.`);
    seen.add(code);rows.push({code,description,category,erp_units});
  }
  if (!rows.length) throw new Error('No hay códigos para importar.');
  return rows;
}
export function summarize(expected,events) {
  const result = new Map(expected.map(x=>[x.code,{...x,physical_units:null,locations:[],status:'SIN CONTAR'}]));
  for (const e of events) {
    if (e.voided_at) continue;
    const row = result.get(e.code) ?? {code:e.code,description:e.description,category:'SIN CLASIFICAR',erp_units:null,physical_units:null,locations:[],status:'SOBRANTE / FUERA DE LISTA'};
    row.physical_units=(row.physical_units??0)+e.units;
    row.locations.push(`${e.zone} / ${e.location} (${e.units})`);
    if (row.erp_units!==null) row.status=row.physical_units===row.erp_units?'COINCIDE':'CON DIFERENCIA';
    result.set(e.code,row);
  }
  return [...result.values()].map(x=>({...x,difference:x.erp_units===null||x.physical_units===null?null:x.physical_units-x.erp_units}));
}
export function countUnits(dozens,loose) {
  const a=Number(dozens),b=Number(loose);const total=a*12+b;
  return Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(b)&&b>=0&&Number.isSafeInteger(total)&&total>0&&total<=1000000?total:0;
}
