import { redirect } from 'next/navigation';

export default function GestionDeUsuariosRedirectPage() {
  redirect('/centro-de-ajustes/usuarios?tab=compania');
}
