import { Link } from 'react-router';
import { Clock3, Lock } from 'lucide-react';
import type { AuthUser } from '../services/dataService';

const DAY_MS = 24 * 60 * 60 * 1000;

type NoticeUser = Pick<AuthUser, 'role'> & Partial<Pick<AuthUser, 'readOnly' | 'trialEndsAt'>>;
export interface SubscriptionNoticeContent {
  tone: 'info' | 'warning' | 'blocked';
  text: string;
  /** Versión corta para el celular, donde el aviso completo ocupa varias líneas. */
  shortText?: string;
  canChoosePlan: boolean;
}

/** El aviso de la prueba gratis o del modo solo consulta; null si no hay nada que avisar. */
export function subscriptionNotice(user: NoticeUser, now = new Date()): SubscriptionNoticeContent | null {
  if (user.role === 'superadmin') return null;
  const isOwner = user.role === 'owner';
  if (user.readOnly) {
    return {
      tone: 'blocked',
      text: isOwner
        ? 'Tu prueba gratis o tu plan terminó: solo puedes consultar tus datos. Para vender y hacer cambios, elige un plan; todo sigue guardado.'
        : 'La prueba gratis o el plan del negocio terminó: solo puedes consultar. Pídele al propietario que elija un plan.',
      canChoosePlan: isOwner,
    };
  }
  if (!user.trialEndsAt) return null;
  const ends = new Date(user.trialEndsAt);
  const days = Math.max(1, Math.ceil((ends.getTime() - now.getTime()) / DAY_MS));
  const until = ends.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' });
  const left = days === 1 ? 'Te queda 1 día' : `Te quedan ${days} días`;
  return {
    tone: days <= 7 ? 'warning' : 'info',
    text: `${left} de prueba gratis (hasta el ${until}). Después, elige un plan para seguir vendiendo; tus datos se conservan.`,
    shortText: `Prueba gratis: ${days === 1 ? '1 día' : `${days} días`} (hasta el ${until})`,
    canChoosePlan: isOwner,
  };
}

const toneClasses: Record<SubscriptionNoticeContent['tone'], string> = {
  info: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-100',
  warning:
    'border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-100',
  blocked: 'border-rose-300/60 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-100',
};

export function SubscriptionNotice({ user }: { user: NoticeUser }) {
  const notice = subscriptionNotice(user);
  if (!notice) return null;
  const Icon = notice.tone === 'blocked' ? Lock : Clock3;
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-2 text-center text-xs font-medium ${toneClasses[notice.tone]}`}
    >
      <Icon size={14} className="shrink-0" aria-hidden="true" />
      {notice.shortText ? (
        <>
          <span className="sm:hidden">{notice.shortText}</span>
          <span className="hidden sm:inline">{notice.text}</span>
        </>
      ) : (
        <span>{notice.text}</span>
      )}
      {notice.canChoosePlan && (
        <Link to="/subscription" className="font-semibold underline underline-offset-2">
          Elegir un plan
        </Link>
      )}
    </div>
  );
}
