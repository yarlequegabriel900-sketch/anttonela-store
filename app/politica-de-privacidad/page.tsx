import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "../_legal/LegalPage";
import styles from "../_legal/legal.module.css";

const title = "Política de Privacidad";
const description = "Cómo PRENDAS ANTTONELA trata tus datos cuando creas una cuenta, cotizas o consultas un pedido.";

export const metadata: Metadata = {
  title: `${title} | PRENDAS ANTTONELA`,
  description,
  robots: { index: false },
};

export default function PrivacyPage() {
  return (
    <LegalPage title={title} description={description}>
      <aside className={styles.notice}>
        Versión para revisión. Quedan por confirmar la identidad y el domicilio del responsable,
        el canal de privacidad, los bancos de datos, los plazos de conservación y las transferencias internacionales.
      </aside>

      <section>
        <h2>Quién trata tus datos</h2>
        <p>
          Esta política se refiere a la tienda mayorista que opera bajo la marca
          PRENDAS ANTTONELA, en Gamarra, Perú. El tratamiento se rige por la Ley N.º 29733,
          Ley de Protección de Datos Personales, y su Reglamento, aprobado por el Decreto
          Supremo N.º 016-2024-JUS.
        </p>
      </section>

      <section>
        <h2>Qué datos usamos y para qué</h2>
        <ul>
          <li><strong>Cuenta.</strong> Usamos tu nombre, correo y credenciales para registrar y autenticar tu cuenta. Si completas tu perfil, podemos usar tu teléfono y DNI para identificarte y facilitar futuras cotizaciones.</li>
          <li><strong>Cotizaciones y pedidos.</strong> Usamos el nombre, teléfono, DNI y los datos de destino, agencia o dirección que correspondan, junto con los productos, cantidades y datos del pedido, para gestionar la cotización, la reserva, la atención y la entrega.</li>
          <li><strong>Direcciones e historial.</strong> Si guardas una dirección, la asociamos a tu cuenta para reutilizarla. Usamos el número de pedido y la clave privada para permitir la recuperación de pedidos cuando corresponde.</li>
        </ul>
        <p>
          Los campos exigidos para el registro o la cotización son necesarios para completar ese trámite.
          Guardar una dirección o completar el perfil es opcional. Usamos los datos necesarios para
          atender tu solicitud o la relación comercial, y solicitaremos tu consentimiento cuando la ley lo exija.
        </p>
      </section>

      <section>
        <h2>Proveedores y destinatarios</h2>
        <p>
          Supabase presta los servicios de autenticación y base de datos y aloja imágenes públicas del catálogo.
          Vercel aloja la tienda y procesa las solicitudes técnicas necesarias para servirla.
          El equipo autorizado de PRENDAS ANTTONELA usa los datos para gestionar los pedidos.
        </p>
        <p>
          Al elegir continuar por WhatsApp, se abre ese servicio con un mensaje preparado para el asesor.
          Según el flujo, el mensaje puede incluir el número, el importe y un enlace privado al pedido.
          WhatsApp aplica su propia política de privacidad. Comparte el enlace privado solo con quien deba atender tu pedido.
        </p>
        <p>
          Estos servicios pueden tratar información fuera del Perú según la configuración contratada.
          Las ubicaciones y las garantías aplicables se confirmarán en la versión final.
        </p>
      </section>

      <section>
        <h2>Conservación y acceso</h2>
        <p>
          Los datos de cuenta y de pedidos se utilizan para prestar el servicio, atender consultas
          y cumplir las obligaciones legales aplicables. El acceso a la cuenta requiere autenticación
          y la recuperación de pedidos de invitado usa una clave privada.
          La <Link href="/politica-de-cookies">Política de Cookies</Link> explica qué información se conserva en tu navegador.
        </p>
      </section>

      <section>
        <h2>Tus derechos y cómo ejercerlos</h2>
        <p>
          Puedes solicitar información, acceso, rectificación, cancelación u oposición al tratamiento de tus datos
          y revocar tu consentimiento cuando corresponda. En tu solicitud, identifica el derecho que deseas ejercer
          y describe los datos concernidos sin enviar contraseñas ni claves privadas de pedidos.
          El canal para presentar estas solicitudes se indicará en la versión final.
        </p>
        <p>
          Si no recibes respuesta en el plazo aplicable o discrepas de ella, puedes solicitar tutela ante la
          Autoridad Nacional de Protección de Datos Personales.
          {" "}<a href="https://www.gob.pe/9269">Consultar el trámite oficial de tutela de derechos ARCO</a>.
        </p>
      </section>
    </LegalPage>
  );
}
