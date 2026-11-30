import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { TERMS_VERSION } from '../utils/legal';

// BORRADOR: estos textos deben revisarse con un abogado antes de tener clientes reales, y completar
// los datos marcados entre corchetes. Si se cambia el contenido, sube TERMS_VERSION (frontend y backend)
// para que las cuentas existentes vuelvan a aceptarlos.
const COMPANY = {
  name: '[Razón social del responsable]',
  nit: '[NIT]',
  address: '[Dirección]',
  email: '[correo de contacto para datos personales]',
  phone: '[Teléfono]',
};

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-800">
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-sm sm:p-10">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-orange-600 hover:underline"
        >
          <ArrowLeft size={16} /> Volver
        </Link>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">Versión vigente: {TERMS_VERSION}</p>
        <div className="mt-6 space-y-5 leading-relaxed [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </article>
    </main>
  );
}

export function Terms() {
  return (
    <LegalPage title="Términos y condiciones">
      <p>
        Estos términos regulan el uso de Manager Stock, un servicio en línea para administrar inventario, ventas, caja y
        operación de negocios, prestado por {COMPANY.name} (NIT {COMPANY.nit}). Al crear una cuenta los aceptas.
      </p>
      <h2>1. La cuenta</h2>
      <ul>
        <li>Quien se registra es el propietario de la cuenta y responde por los usuarios que cree para su negocio.</li>
        <li>Debes dar datos verdaderos y mantener tu contraseña en secreto. Avísanos si sospechas un uso indebido.</li>
        <li>
          La opción «Mantener sesión iniciada» deja la sesión abierta hasta 30 días en ese equipo: no la uses en equipos
          compartidos.
        </li>
      </ul>
      <h2>2. Uso permitido</h2>
      <ul>
        <li>El servicio es para la gestión de tu propio negocio y debe usarse conforme a la ley colombiana.</li>
        <li>
          No está permitido intentar acceder a datos de otros negocios, afectar el funcionamiento ni revender el acceso.
        </li>
      </ul>
      <h2>3. Planes y pagos</h2>
      <ul>
        <li>
          Los planes, sus límites y precios se muestran en la sección Suscripción. Cada pago verificado suma 30 días.
        </li>
        <li>
          Si un plan pago vence y no se renueva, la cuenta pasa a los límites del plan disponible sin borrar tus datos.
        </li>
      </ul>
      <h2>4. Tus datos y los de tus clientes</h2>
      <p>
        La información que registras (productos, ventas, clientes) es de tu negocio. Para los datos personales de tus
        clientes, tú eres el responsable del tratamiento y Manager Stock actúa como encargado: los guarda y procesa solo
        para prestarte el servicio. El tratamiento de tus propios datos se rige por la{' '}
        <Link to="/privacidad" className="text-orange-600 underline">
          Política de tratamiento de datos
        </Link>
        .
      </p>
      <h2>5. Facturación electrónica</h2>
      <p>
        Manager Stock prepara borradores internos de facturación. La emisión de facturas electrónicas válidas ante la
        DIAN requiere un proveedor tecnológico habilitado y no está incluida mientras no se indique expresamente.
      </p>
      <h2>6. Disponibilidad y respaldo</h2>
      <p>
        Procuramos que el servicio esté disponible y hacemos copias de seguridad, pero puede haber interrupciones por
        mantenimiento o fallas de terceros. Te recomendamos exportar periódicamente los reportes que necesites
        conservar.
      </p>
      <h2>7. Terminación</h2>
      <p>
        Puedes dejar de usar el servicio cuando quieras. Podemos suspender una cuenta que incumpla estos términos,
        informando el motivo; el propietario podrá consultarlo y comunicarse con soporte.
      </p>
      <h2>8. Cambios</h2>
      <p>
        Si estos términos cambian, publicaremos la nueva versión y te pediremos aceptarla al iniciar sesión. Contacto:{' '}
        {COMPANY.email}.
      </p>
    </LegalPage>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Política de tratamiento de datos personales">
      <p>
        En cumplimiento de la Ley 1581 de 2012 y sus decretos reglamentarios, {COMPANY.name}, NIT {COMPANY.nit},
        domiciliado en {COMPANY.address}, correo {COMPANY.email}, teléfono {COMPANY.phone}, como responsable del
        tratamiento, informa cómo trata los datos personales de quienes usan Manager Stock.
      </p>
      <h2>1. Datos que tratamos</h2>
      <ul>
        <li>De la cuenta: nombre, correo electrónico, contraseña (guardada cifrada, nunca en texto plano) y rol.</li>
        <li>Del negocio: nombre, tipo de negocio, configuración y datos de suscripción y pagos.</li>
        <li>De uso: fecha de inicio de sesión, acciones registradas en la bitácora y dirección IP para seguridad.</li>
      </ul>
      <h2>2. Finalidades</h2>
      <ul>
        <li>Crear y administrar la cuenta y prestar el servicio contratado.</li>
        <li>Proteger la cuenta: autenticación, prevención de accesos indebidos y registro de actividad.</li>
        <li>Gestionar planes, pagos y soporte, y enviar avisos sobre el servicio.</li>
        <li>Cumplir obligaciones legales y atender requerimientos de autoridades competentes.</li>
      </ul>
      <h2>3. Datos de los clientes de tu negocio</h2>
      <p>
        Los datos de los clientes que registres en Manager Stock los trata tu negocio como responsable; Manager Stock
        actúa como encargado y solo los usa para prestarte el servicio. Tu negocio debe contar con la autorización de
        sus clientes y atender sus solicitudes.
      </p>
      <h2>4. Derechos del titular</h2>
      <ul>
        <li>Conocer, actualizar y rectificar sus datos.</li>
        <li>Solicitar prueba de la autorización otorgada.</li>
        <li>Ser informado sobre el uso que se ha dado a sus datos.</li>
        <li>
          Revocar la autorización y solicitar la supresión, cuando no exista un deber legal o contractual de
          conservarlos.
        </li>
        <li>Acceder en forma gratuita a sus datos.</li>
        <li>Presentar quejas ante la Superintendencia de Industria y Comercio.</li>
      </ul>
      <h2>5. Consultas y reclamos</h2>
      <p>Se presentan por correo a {COMPANY.email}, indicando nombre, correo de la cuenta y la solicitud.</p>
      <ul>
        <li>
          Consultas: se responden en máximo 10 días hábiles, prorrogables 5 días hábiles más informando el motivo.
        </li>
        <li>
          Reclamos (corrección, actualización, supresión o incumplimiento): se atienden en máximo 15 días hábiles,
          prorrogables 8 días hábiles más informando el motivo.
        </li>
      </ul>
      <h2>6. Seguridad</h2>
      <p>
        Las contraseñas se guardan cifradas, el acceso exige sesión y permisos por rol, y se registran las acciones
        sensibles. Ningún sistema es infalible: si detectamos un incidente que afecte tus datos te lo informaremos.
      </p>
      <h2>7. Vigencia</h2>
      <p>
        Esta política rige desde su publicación. Los datos se conservan mientras la cuenta esté activa y durante el
        tiempo que exijan las normas aplicables. Los cambios se publicarán en esta página y se pedirá aceptarlos al
        iniciar sesión.
      </p>
    </LegalPage>
  );
}
