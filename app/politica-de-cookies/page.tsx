import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "../_legal/LegalPage";
import { CookiePreferencesButton } from "../_legal/CookieNotice";

const title = "Política de Cookies";
const description = "Qué guarda PRENDAS ANTTONELA en tu navegador y cómo puedes controlar ese almacenamiento.";

export const metadata: Metadata = {
  title: `${title} | PRENDAS ANTTONELA`,
  description,
  robots: { index: false },
};

export default function CookiesPage() {
  return (
    <LegalPage title={title} description={description}>
      <section>
        <h2>Cookies de sesión</h2>
        <p>
          Supabase Auth usa cookies de la tienda con nombres del tipo <code>sb-…-auth-token</code>.
          Pueden estar divididas en varias partes. Permiten reconocer tu sesión y renovarla
          al acceder a tu cuenta y a tus pedidos. La biblioteca configura por defecto un máximo
          de 400 días para la cookie. La validez de la sesión depende de la configuración de autenticación
          y puede terminar antes. Cerrar sesión elimina las cookies de esa sesión.
        </p>
      </section>

      <section>
        <h2>Almacenamiento del navegador</h2>
        <p>Estas funciones guardan información en el navegador mediante almacenamiento web.</p>
        <ul>
          <li><strong>Carrito.</strong> El almacenamiento local recuerda tus productos y cantidades entre visitas en el mismo navegador.</li>
          <li><strong>Historial local.</strong> El almacenamiento local conserva datos de cotizaciones y pedidos, incluidos datos de recuperación cuando corresponda. El historial distingue entre el acceso de invitado y el de una cuenta iniciada.</li>
          <li><strong>Borradores y confirmaciones.</strong> El almacenamiento de sesión conserva temporalmente los datos que ingresas en el carrito y el estado de la cotización mientras usas la pestaña.</li>
        </ul>
        <p>
          El almacenamiento local no tiene un plazo fijo de vencimiento en estas funciones y puede conservarse
          hasta que la tienda o el navegador lo borren. El almacenamiento de sesión suele eliminarse al cerrar la pestaña.
        </p>
      </section>

      <section>
        <h2>Analítica, publicidad y servicios externos</h2>
        <p>
          Si aceptas la medición opcional, usamos un identificador aleatorio en el almacenamiento
          de sesión para contar cuándo abres un carrito con prendas y cuándo ese carrito genera
          una cotización. La medición guarda ese identificador, la etapa y la fecha en Supabase.
          No incluye nombres, DNI, correos, teléfonos ni números de pedido. El equipo autorizado
          consulta estos datos en resúmenes semanales. Vercel Web Analytics sigue desactivado.
        </p>
        <p>
          La tienda solicita tipografías a Google Fonts. Al abrir WhatsApp, tu navegador pasa a un servicio
          externo que aplica sus propias reglas de privacidad y almacenamiento.
        </p>
      </section>

      <section>
        <h2>Cómo gestionar los datos en tu navegador</h2>
        <p>
          Guardamos tu elección de cookies en el almacenamiento local de este navegador.
          Puedes cambiarla aquí. La sesión, el carrito y las funciones esenciales
          siguen disponibles con cualquiera de las opciones.
        </p>
        <CookiePreferencesButton />
        <p>
          Puedes bloquear cookies o borrar los datos de la tienda desde los ajustes de tu navegador.
          Al hacerlo, puedes perder la sesión, el carrito, los borradores y el historial guardado en ese dispositivo.
          Borrar los datos locales no elimina los pedidos vinculados a tu cuenta ni los registros de la tienda.
        </p>
        <p>Para saber cómo tratamos tus datos personales, consulta la <Link href="/politica-de-privacidad">Política de Privacidad</Link>.</p>
      </section>
    </LegalPage>
  );
}
