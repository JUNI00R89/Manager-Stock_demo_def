import { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Check, Eye, EyeOff, Loader2, Package, X } from 'lucide-react';
import { toast } from 'sonner';
import { toastError } from '../utils/notifications';
import { asPaidPlan, PAID_PLAN_NAMES, rememberChosenPlan } from '../utils/chosenPlan';
import { looksLikeEmail, passwordChecks, passwordProblem, passwordStrength } from '../utils/passwordRules';

const inputClass = 'border-orange-200 focus:border-orange-400 focus:ring-orange-400';
const strengthColors = ['bg-gray-200', 'bg-red-500', 'bg-amber-500', 'bg-lime-500', 'bg-green-600'];

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="text-xs text-red-600">
      {children}
    </p>
  );
}

export function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const chosenPlan = asPaidPlan(params.get('plan'));

  const touch = (field: string) => setTouched(prev => ({ ...prev, [field]: true }));
  const errors = {
    name: name.trim().length < 2 ? 'Escribe tu nombre (mínimo 2 letras).' : '',
    email: !looksLikeEmail(email) ? 'Escribe un correo válido, por ejemplo nombre@correo.com.' : '',
    password: passwordProblem(password) ?? '',
    confirmPassword: !confirmPassword || confirmPassword !== password ? 'Las contraseñas no coinciden.' : '',
    acceptTerms: acceptTerms ? '' : 'Debes aceptar los Términos y la Política de datos.',
  };
  const isValid = Object.values(errors).every(error => !error);
  const show = (field: keyof typeof errors) => (touched[field] ? errors[field] : '');
  const strength = passwordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true, confirmPassword: true, acceptTerms: true });
    if (!isValid) return;

    setLoading(true);
    try {
      const success = await register(email.trim(), password, name.trim(), acceptTerms);
      if (success) {
        rememberChosenPlan(chosenPlan);
        const until = success.trialEndsAt
          ? ` hasta el ${new Date(success.trialEndsAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' })}`
          : '';
        toast.success(`¡Cuenta creada! Tienes 30 días de prueba gratis${until}.`, {
          description: 'Después eliges un plan y sigues con tus mismos datos.',
        });
        navigate('/business-setup', { replace: true });
      } else {
        toast.error('Error al crear la cuenta');
      }
    } catch (error) {
      toastError(error, 'No se pudo crear la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-scene min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/60 bg-white/95 p-8 shadow-[0_30px_90px_rgba(15,23,42,.35)] backdrop-blur-xl">
          {/* Logo and Title */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-orange-400 to-yellow-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
              <Package className="text-white" size={32} />
            </div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-orange-600 to-yellow-600 bg-clip-text text-transparent mb-2">
              Manager Stock
            </h1>
            <p className="text-gray-600">Crear Nueva Cuenta</p>
            <p className="mt-1 text-sm text-gray-500">30 días de prueba gratis, sin tarjeta.</p>
          </div>

          {chosenPlan && (
            <p className="mb-5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
              Elegiste el plan <strong>{PAID_PLAN_NAMES[chosenPlan]}</strong>. Empiezas con 30 días gratis; después de
              configurar tu negocio te mostramos cómo pagarlo.
            </p>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="name">Nombre Completo</Label>
              <Input
                id="name"
                type="text"
                autoComplete="name"
                placeholder="Juan Pérez"
                value={name}
                onChange={e => setName(e.target.value)}
                onBlur={() => touch('name')}
                aria-invalid={!!show('name')}
                aria-describedby={show('name') ? 'name-error' : undefined}
                className={inputClass}
              />
              {show('name') && <FieldError id="name-error">{show('name')}</FieldError>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Correo Electrónico</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="ejemplo@correo.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onBlur={() => touch('email')}
                aria-invalid={!!show('email')}
                aria-describedby={show('email') ? 'email-error' : undefined}
                className={inputClass}
              />
              {show('email') && <FieldError id="email-error">{show('email')}</FieldError>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Letras y números, mínimo 8"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onBlur={() => touch('password')}
                  aria-invalid={!!show('password')}
                  aria-describedby="password-rules"
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-700"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {password && (
                <div className="flex items-center gap-2" aria-live="polite">
                  <div className="flex flex-1 gap-1" aria-hidden="true">
                    {[1, 2, 3, 4].map(level => (
                      <span
                        key={level}
                        className={`h-1.5 flex-1 rounded-full ${strength.score >= level ? strengthColors[strength.score] : 'bg-gray-200'}`}
                      />
                    ))}
                  </div>
                  <span className="w-20 text-right text-xs font-medium text-gray-600">{strength.label}</span>
                </div>
              )}
              <ul id="password-rules" className="space-y-1">
                {passwordChecks(password).map(check => (
                  <li
                    key={check.label}
                    className={`flex items-center gap-1.5 text-xs ${check.ok ? 'text-green-700' : 'text-gray-500'}`}
                  >
                    {check.ok ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
                    {check.label}
                    <span className="sr-only">{check.ok ? ' (cumple)' : ' (falta)'}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
              <Input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                onBlur={() => touch('confirmPassword')}
                aria-invalid={!!show('confirmPassword')}
                aria-describedby={show('confirmPassword') ? 'confirm-error' : undefined}
                className={inputClass}
              />
              {show('confirmPassword') && <FieldError id="confirm-error">{show('confirmPassword')}</FieldError>}
            </div>

            <div className="space-y-1">
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={e => {
                    setAcceptTerms(e.target.checked);
                    touch('acceptTerms');
                  }}
                  aria-invalid={!!show('acceptTerms')}
                  className="mt-0.5 h-4 w-4 flex-shrink-0 accent-orange-600"
                />
                <span>
                  Acepto los{' '}
                  <a
                    href="/terminos"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-orange-600 underline"
                  >
                    Términos y condiciones
                  </a>{' '}
                  y autorizo el tratamiento de mis datos según la{' '}
                  <a
                    href="/privacidad"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-orange-600 underline"
                  >
                    Política de tratamiento de datos
                  </a>
                  .
                </span>
              </label>
              {show('acceptTerms') && <FieldError id="terms-error">{show('acceptTerms')}</FieldError>}
            </div>

            <Button
              type="submit"
              className="w-full bg-gradient-to-r from-orange-500 to-yellow-500 hover:from-orange-600 hover:to-yellow-600 text-white font-semibold py-6"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 animate-spin" size={20} />
                  Creando cuenta...
                </>
              ) : (
                'Crear Cuenta'
              )}
            </Button>
          </form>

          {/* Login Link */}
          <div className="mt-6 text-center">
            <p className="text-gray-600">
              ¿Ya tienes una cuenta?{' '}
              <Link to="/login" className="text-orange-600 hover:text-orange-700 font-semibold">
                Inicia sesión
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
