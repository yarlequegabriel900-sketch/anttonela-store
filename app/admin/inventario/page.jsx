import Link from 'next/link';
import InventoryClient from './InventoryClient';
import { inventoryInitial, inventoryLogout } from './actions';
import './inventory.css';
export const dynamic='force-dynamic';
export default async function InventoryPage(){
  const initial=await inventoryInitial();
  return <main className="inv-page"><header className="inv-header"><div className="inv-brand"><span>PA</span><div><strong>PRENDAS ANTTONELA</strong><small>Operaciones · Mayorista</small></div></div>{initial.isAdmin?<Link href="/admin" className="inv-back">Volver al panel</Link>:<form action={inventoryLogout}><button className="inv-button secondary">Cerrar sesión</button></form>}</header><div className="inv-content"><InventoryClient initial={initial}/></div></main>;
}
