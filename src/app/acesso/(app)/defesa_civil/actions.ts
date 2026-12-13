'use server';

import { revalidatePath } from 'next/cache';
import { acl } from '@/lib/auth/acl';
import { marcarLidas, marcarTodasLidas } from '@/lib/hidrologia/transicoes-registro';

/** Quem vê a página da Defesa Civil (painel de alguma sala); senão, null. */
async function usuarioDefesaCivil(): Promise<number | null> {
  const a = await acl();
  return a.podeEmAlguma('visualizar_dashboard') ? a.usuario.id : null;
}

function revalidar() {
  revalidatePath('/acesso/defesa_civil');
  revalidatePath('/acesso/defesa_civil/notificacoes');
}

/** Marca como lidas as notificações dos campos "id" do formulário (uma ou as da página). */
export async function marcarLidaAcao(form: FormData): Promise<void> {
  const usuario = await usuarioDefesaCivil();
  if (usuario === null) return;
  const ids = form.getAll('id').map((v) => (typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : 0));
  await marcarLidas(usuario, ids);
  revalidar();
}

/** Marca como lidas todas as notificações recentes do usuário. */
export async function marcarTodasLidasAcao(): Promise<void> {
  const usuario = await usuarioDefesaCivil();
  if (usuario === null) return;
  await marcarTodasLidas(usuario);
  revalidar();
}
