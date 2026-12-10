import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "../_legal/LegalPage";
import styles from "../_legal/legal.module.css";

const privacyEmail = "prendasaanttonela.pe@gmail.com";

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
        El banco de datos personales de clientes está inscrito en el Registro Nacional
        de Protección de Datos Personales con el código PN-2026-765.
      </aside>

      <section>
        <h2>Quién trata tus datos</h2>
        <p>
          Flor Jeniliz Alarcon Quispe, persona natural con negocio que opera la tienda
          mayorista PRENDAS ANTTONELA, es responsable del tratamiento de tus datos.
          Su dirección de atención es Galería La Trece, sótano 2, Agustín Gamarra 1331,
          La Victoria, Lima 15018, Perú.
        </p>
        <p>
          El tratamiento se rige por la Ley N.º 29733,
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
          Para crear una cuenta, el formulario solicita nombre, correo y contraseña. Para generar
          una cotización desde el carrito, el formulario exige nombre completo, DNI, teléfono,
          destino, agencia y dirección. Si omites un campo obligatorio, el formulario no permite
          completar el registro o la cotización, según corresponda. Guardar una dirección o
          completar el perfil es opcional. Usamos los datos necesarios para
          atender tu solicitud o la relación comercial, y solicitaremos tu consentimiento cuando la ley lo exija.
        </p>
      </section>

      <section>
        <h2>Proveedores y destinatarios</h2>
        <p>
          Supabase presta los servicios de autenticación y base de datos y aloja imágenes públicas del catálogo.
          Vercel aloja la tienda y procesa las solicitudes necesarias para mostrar sus páginas,
          incluida la consulta del detalle de un pedido mediante su enlace privado.
          Las funciones de la tienda están configuradas en Washington, D. C.,
          Estados Unidos (región iad1).
          El equipo autorizado de PRENDAS ANTTONELA usa los datos para gestionar los pedidos.
        </p>
        <p>
          Para preparar y registrar el despacho, el equipo utiliza una ficha interna impresa
          y hojas de cálculo de Google Sheets donde figura el DNI completo del cliente.
          Cuando eliges Shalom, le proporcionamos tu DNI para que la agencia consulte
          los datos del destinatario en su sistema y registre el envío.
        </p>
        <p>
          Al elegir continuar por WhatsApp, se abre el servicio de WhatsApp LLC
          con un mensaje preparado para el asesor.
          Según el flujo, el enlace que abre WhatsApp puede contener el número, el importe y
          un enlace privado al pedido. Puedes revisar el mensaje antes de enviarlo.
          WhatsApp aplica su propia política de privacidad. Comparte el enlace privado solo con quien deba atender tu pedido.
        </p>
        <p>
          Para presentar un reclamo, autorizas que el asesor use el número de
          celular registrado en ese pedido para contactarte por llamada o WhatsApp,
          aclarar la incidencia y comunicarte la solución. Usaremos ese número
          únicamente para gestionar el reclamo y su seguimiento, no para publicidad.
          Si eliges WhatsApp, podrás revisar el mensaje antes de enviarlo y WhatsApp
          tratará tus datos conforme a su propia política de privacidad.
        </p>
        <p>
          Usamos Brevo SAS, empresa francesa, para enviar los correos de autenticación de tu cuenta.
          Brevo trata tu dirección de correo electrónico y el contenido del mensaje para entregarlo.
          Según nos informó Brevo para nuestra cuenta, sus bases de datos se alojan en la Unión Europea,
          con infraestructura de Google Cloud en Bélgica y de OVH en Francia.
        </p>
        <p>
          Para prestar soporte y realizar tareas de mantenimiento, personal autorizado de Brevo en
          Estados Unidos e India puede acceder a los datos de forma remota. Algunos de sus
          subencargados también pueden tratar datos fuera de la Unión Europea. Brevo indica que
          aplica cláusulas contractuales tipo a estas transferencias. El acuerdo de tratamiento
          de datos se aplica a nuestra cuenta como parte de sus{" "}
          <a href="https://www.brevo.com/legal/termsofuse/#annex">Condiciones de Uso</a>.
        </p>
        <p>
          La base de datos principal de la tienda está alojada por Supabase en Ohio,
          Estados Unidos (región us-east-2). Esto implica que los datos almacenados allí
          se tratan fuera del Perú. Las garantías aplicables y las ubicaciones de tratamiento
          que aún estén pendientes de verificación se detallarán en la versión final.
        </p>
      </section>

      <section>
        <h2>Conservación y acceso</h2>
        <p>
          La ficha impresa acompaña tu paquete. Puedes usar el número de pedido que figura en ella
          para consultar una compra o comunicar una incidencia a tu asesor.
          Los pedidos enviados y anulados quedan en el historial de la tienda y en las hojas de gestión.
        </p>
        <p>
          El plazo de conservación del historial operativo de cada pedido es de hasta 12 meses
          desde que tu asesor registra el envío con la guía de la agencia de transporte. Si el
          pedido se anula, el plazo se cuenta desde la anulación. El historial comprende el número de pedido, productos, cantidades, importe
          y fechas necesarios para atender consultas, cambios y reclamos. Si hay un reclamo abierto,
          se conservarán los datos necesarios para atenderlo hasta su cierre. Los comprobantes y
          sustentos tributarios se conservan durante los plazos legales que les correspondan.
        </p>
        <p>
          El DNI completo se utiliza para gestionar el despacho, el recojo y las incidencias
          que requieran identificar al destinatario. La tienda revisa cada día los pedidos
          enviados y retira el DNI de sus copias operativas en Supabase y SALIDAS WEB cuando
          han transcurrido 90 días desde el registro del envío. Para los pedidos anulados antes
          del despacho, la revisión diaria aplica desde el cierre de la anulación.
          Si hay un reclamo abierto o una devolución registrada como pendiente, se conserva
          el DNI hasta que se resuelva.
        </p>
        <p>
          Al cumplirse los 12 meses, se retiran los datos de identificación y contacto
          del historial operativo del pedido en Supabase y SALIDAS WEB. Se conservan las
          líneas de productos, cantidades e importes necesarios para el registro comercial.
          Si hay un reclamo abierto o una devolución registrada como pendiente, se conservan
          los datos necesarios hasta que se resuelva.
        </p>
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
          Puedes enviar tu solicitud a <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a>
          {" "}o presentarla en la dirección de atención indicada en esta política.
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
