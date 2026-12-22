'use server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { parseBaseline,normalizeCode,ZONES } from '@/lib/inventory/core.mjs';

async function requireInventory(adminOnly=false){
  const supabase=await createClient();const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user)redirect('/inventario/login');
  const {data:isAdmin,error:adminError}=await supabase.rpc('is_admin');
  if(adminError)throw new Error('No se pudo verificar el acceso.');
  if(isAdmin===true)return {supabase,user,isAdmin:true};
  if(adminOnly)redirect('/inventario');
  const {data:allowed,error:accessError}=await supabase.rpc('inventory_can_access');
  if(accessError||allowed!==true)redirect('/inventario/login?denied=1');
  return {supabase,user,isAdmin:false};
}
const message = (err) => {
  const value=String(err?.message ?? err ?? '');
  if (/UBICACION_YA_CONTADA|inventory_unique_active_location/.test(value)) return 'Este código ya fue contado en esa zona y ubicación. No se duplicó. Usa otra ubicación o rectifica el registro anterior.';
  if (/inventory_one_open/.test(value)) return 'Ya existe una auditoría abierta. Retómala antes de iniciar otra.';
  if (/AUDITORIA_CERRADA|AUDITORIA_NO_ABIERTA/.test(value)) return 'La auditoría está cerrada. Actualiza la pantalla.';
  if (/PGRST|does not exist|schema cache|Could not find|relation .* does not exist/i.test(value)) return 'El módulo aún no está instalado en Supabase. Ejecuta la migración de inventario.';
  if (/CUENTA_NO_EXISTE|CUENTA_AMBIGUA/.test(value)) return 'No se encontró una cuenta única con ese correo en Supabase. Comprueba el usuario.';
  if (/NO_AUTORIZADO|permission denied/i.test(value)) return 'No tienes permiso para realizar esta operación.';
  if (/DESCRIPCION_REQUERIDA/.test(value)) return 'Escribe la descripción del código que no está en la lista.';
  return 'No se pudo completar la operación. Comprueba la conexión y vuelve a intentar.';
};
async function listWith(supabase){
  const {data,error}=await supabase.from('inventory_audits').select('id,label,created_at,closed_at').order('created_at',{ascending:false}).limit(100);
  if(error) throw error;
  return data??[];
}
async function auditWith(supabase,id){
  const {data,error}=await supabase.rpc('inventory_read',{p_audit:id});
  if(error) throw error;
  if(!data?.audit||!Array.isArray(data.expected)||!Array.isArray(data.events))throw new Error('Inventario incompleto.');
  return data;
}
export async function inventoryInitial(){
  const {supabase,isAdmin}=await requireInventory();
  try{const audits=await listWith(supabase);return{audits,isAdmin,view:audits.length?await auditWith(supabase,(audits.find(x=>!x.closed_at)??audits[0]).id):null,error:null};}catch(err){return{audits:[],isAdmin,view:null,error:message(err)};}
}
export async function inventoryLoad(id){
  const {supabase}=await requireInventory();
  try{return{ok:true,view:await auditWith(supabase,id),audits:await listWith(supabase)};}catch(err){return{ok:false,error:message(err)};}
}
export async function inventoryStart(label,source){
  const {supabase}=await requireInventory(true);
  if(typeof label!=='string'||!label.trim()||label.length>100||typeof source!=='string'||source.length>500000)return{ok:false,error:'Nombre o lista de inventario inválidos.'};
  let rows;try{rows=parseBaseline(source);}catch(err){return{ok:false,error:err.message};}
  try{const {data,error}=await supabase.rpc('inventory_start',{p_label:label.trim(),p_rows:rows});if(error)throw error;return{ok:true,id:data};}catch(err){return{ok:false,error:message(err)};}
}
export async function inventoryRecord(input){
  const {supabase}=await requireInventory();
  const code=normalizeCode(input?.code);const units=input?.units;const location=typeof input?.location==='string'?input.location.trim().toUpperCase():'';
  if(!code||!ZONES.includes(input?.zone)||!location||location.length>60||!Number.isSafeInteger(units)||units<1||units>1000000||typeof input?.event!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(input.event))return{ok:false,error:'Revisa código, zona, ubicación y cantidad.'};
  const desc=typeof input.description==='string'?input.description.trim():'';if(desc.length>300)return{ok:false,error:'Descripción demasiado larga.'};
  try{const {error}=await supabase.rpc('inventory_record',{p_audit:input.audit,p_event:input.event,p_code:code,p_zone:input.zone,p_location:location,p_units:units,p_unknown_description:desc});if(error)throw error;return{ok:true};}catch(err){return{ok:false,error:message(err)};}
}
export async function inventoryVoid(audit,event,reason){
  const {supabase}=await requireInventory(true);
  if(typeof reason!=='string'||reason.trim().length<3||reason.trim().length>300)return{ok:false,error:'Indica el motivo de la rectificación.'};
  try{const {error}=await supabase.rpc('inventory_void',{p_audit:audit,p_event:event,p_reason:reason.trim()});if(error)throw error;return{ok:true};}catch(err){return{ok:false,error:message(err)};}
}
export async function inventoryClose(audit){
  const {supabase}=await requireInventory(true);
  try{const {error}=await supabase.rpc('inventory_close',{p_audit:audit});if(error)throw error;return{ok:true};}catch(err){return{ok:false,error:message(err)};}
}

export async function inventorySetOperator(email,enabled){
  const {supabase}=await requireInventory(true);
  if(typeof email!=='string'||email.length>254||!email.includes('@')||typeof enabled!=='boolean')return{ok:false,error:'Correo o acción inválida.'};
  try{const {error}=await supabase.rpc('inventory_set_operator',{p_email:email.trim(),p_enabled:enabled});if(error)throw error;return{ok:true};}catch(err){return{ok:false,error:message(err)};}
}
export async function inventoryLogin(formData){
  const email=String(formData.get('email')??'').trim(),password=String(formData.get('password')??'');
  if(!email||!password)redirect('/inventario/login?invalid=1');
  const supabase=await createClient();const {error}=await supabase.auth.signInWithPassword({email,password});
  if(error)redirect('/inventario/login?invalid=1');
  redirect('/inventario');
}
export async function inventoryLogout(){
  const supabase=await createClient();await supabase.auth.signOut();redirect('/inventario/login');
}
