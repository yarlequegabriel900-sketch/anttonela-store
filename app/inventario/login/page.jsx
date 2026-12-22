import {inventoryLogin} from '../../admin/inventario/actions';
import '../../admin/inventario/inventory.css';
export default async function InventoryLogin({searchParams}){
 const params=await searchParams;
 return <main className="inv-page"><div className="inv-content" style={{maxWidth:480,paddingTop:64}}><div className="inv-brand" style={{marginBottom:24}}><span>PA</span><div><strong>PRENDAS ANTTONELA</strong><small>Inventario físico</small></div></div><section className="inv-card"><h1>Acceso de conteo</h1><p>Inicia sesión con tu cuenta individual autorizada por oficina.</p>{params?.denied&&<div className="inv-notice error" role="alert">Esta cuenta no tiene permiso de inventario.</div>}{params?.invalid&&<div className="inv-notice error" role="alert">No fue posible iniciar sesión. Comprueba tus datos.</div>}<form action={inventoryLogin}><label>Correo<input type="email" name="email" required autoComplete="username"/></label><label>Contraseña<input type="password" name="password" required autoComplete="current-password"/></label><button className="inv-button inv-save" style={{marginTop:18}} type="submit">Ingresar</button></form></section></div></main>;
}
