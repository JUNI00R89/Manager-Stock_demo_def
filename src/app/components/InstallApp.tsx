import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Download, MonitorSmartphone } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { installHelp, promptInstall, useInstallMode } from '../services/installApp';
import { isInstalledApp } from '../services/installedApp';

/** Abre el aviso del navegador y confirma cuando quedó instalada. */
export async function installWithNotice() {
  if ((await promptInstall()) === 'accepted')
    toast.success('Manager Stock quedó instalada.', {
      description: 'Ábrela desde la pantalla de inicio o el escritorio, como cualquier aplicación.',
    });
}

function IosStepsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Instalar en iPhone o iPad</DialogTitle>
          <DialogDescription>{installHelp().steps}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Hazlo desde Safari. Después la abres desde la pantalla de inicio, en su propia ventana.
        </p>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Botón compacto (encabezado e inicio de sesión). Solo aparece cuando instalar es un clic,
 * o en iPhone/iPad, que nunca avisa y necesita los pasos.
 */
export function InstallAppButton({ variant = 'header' }: { variant?: 'header' | 'login' }) {
  const mode = useInstallMode();
  const [showSteps, setShowSteps] = useState(false);
  const ios = mode === 'manual' && installHelp().ios;
  if (mode !== 'prompt' && !ios) return null;

  const onClick = () => (ios ? setShowSteps(true) : void installWithNotice());
  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={onClick}
          title="Instalar la aplicación en este equipo"
          aria-label="Instalar la aplicación"
          className="flex flex-shrink-0 items-center gap-1.5 rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-primary sm:border sm:border-border sm:px-3 sm:py-1.5"
        >
          <Download size={18} />
          <span className="hidden text-xs font-medium sm:inline">Instalar app</span>
        </button>
      ) : (
        <Button type="button" variant="outline" onClick={onClick} className="mt-4 h-11 w-full rounded-3xl">
          <Download className="mr-2 h-4 w-4" />
          Instalar la aplicación en este equipo
        </Button>
      )}
      {ios && <IosStepsDialog open={showSteps} onOpenChange={setShowSteps} />}
    </>
  );
}

/** Tarjeta de Mi cuenta: siempre dice cómo instalar, o que ya está instalada. */
export function InstallAppCard() {
  const mode = useInstallMode();
  // En la app de escritorio o Android ya se está usando una app: no hay nada que instalar.
  if (isInstalledApp()) return null;
  return (
    <Card className="rounded-2xl border-border/70 p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <MonitorSmartphone className="mt-1 h-5 w-5 flex-shrink-0 text-[var(--brand-primary)]" />
          <div>
            <h3 className="text-lg font-semibold">Instalar la aplicación</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === 'installed'
                ? 'La aplicación ya está instalada en este equipo.'
                : 'Queda con su ícono en el celular, tablet o computador, abre en su propia ventana y funciona aunque se caiga el internet.'}
            </p>
            {mode === 'manual' && <p className="mt-2 text-sm font-medium text-foreground">{installHelp().steps}</p>}
          </div>
        </div>
        {mode === 'installed' && <CheckCircle2 className="h-6 w-6 flex-shrink-0 text-emerald-500 sm:ml-auto" />}
        {mode === 'prompt' && (
          <Button type="button" className="sm:ml-auto" onClick={() => void installWithNotice()}>
            <Download size={16} />
            Instalar
          </Button>
        )}
      </div>
    </Card>
  );
}
