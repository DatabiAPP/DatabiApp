import { redirect } from 'next/navigation';

export default function MatrizDePermisosRedirectPage() {
  redirect('/centro-de-ajustes/roles-y-permisos?tab=matriz');
}
