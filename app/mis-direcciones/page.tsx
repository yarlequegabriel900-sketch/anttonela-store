
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/client";

type CustomerProfile = {
  id: string;
  full_name: string;
  phone: string;
  dni: string | null;
};

type CustomerAddress = {
  id: string;
  customer_id: string;
  label: string;
  destination: string;
  agency: string;
  address: string;
  is_default: boolean;
  created_at: string;
};

type AddressForm = {
  label: string;
  destination: string;
  agency: string;
  address: string;
};

const emptyForm: AddressForm = {
  label: "",
  destination: "",
  agency: "",
  address: "",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "14px 15px",
  border: "1px solid #d9ccbd",
  borderRadius: 4,
  background: "#ffffff",
  color: "#30231c",
  fontSize: 15,
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 1,
  marginBottom: 8,
  color: "#6c5b50",
};

export default function MisDireccionesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [addresses, setAddresses] = useState<
    CustomerAddress[]
  >([]);

  const [form, setForm] = useState<AddressForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(
    null
  );

  const [showForm, setShowForm] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const supabase = createClient();

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (!active) return;

        if (authError || !user) {
          window.location.replace("/login");
          return;
        }

        const { data: profileData, error: profileError } =
          await supabase.rpc("get_my_customer_profile");

        if (!active) return;

        if (profileError) {
          setErrorMessage(
            "No se pudo consultar tu perfil."
          );
          return;
        }

        const profile =
          profileData as CustomerProfile | null;

        if (!profile?.id) {
          setErrorMessage(
            "Primero debes completar tus datos en Mi cuenta."
          );
          return;
        }

        setCustomerId(profile.id);

        const { data, error } = await supabase
          .from("customer_addresses")
          .select(
            "id, customer_id, label, destination, agency, address, is_default, created_at"
          )
          .eq("customer_id", profile.id)
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: true });

        if (!active) return;

        if (error) {
          setErrorMessage(
            "No se pudieron cargar tus direcciones."
          );
          return;
        }

        setAddresses((data ?? []) as CustomerAddress[]);
      } catch {
        if (active) {
          setErrorMessage(
            "No se pudo conectar con Supabase."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  async function refreshAddresses(id: string) {
    const supabase = createClient();

    const { data, error } = await supabase
      .from("customer_addresses")
      .select(
        "id, customer_id, label, destination, agency, address, is_default, created_at"
      )
      .eq("customer_id", id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error("No se pudieron actualizar las direcciones.");
    }

    setAddresses((data ?? []) as CustomerAddress[]);
  }

  function updateField(
    field: keyof AddressForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function newAddress() {
    setEditingId(null);
    setForm(emptyForm);
    setErrorMessage("");
    setSuccessMessage("");
    setShowForm(true);
  }

  function editAddress(item: CustomerAddress) {
    setEditingId(item.id);

    setForm({
      label: item.label,
      destination: item.destination,
      agency: item.agency,
      address: item.address,
    });

    setErrorMessage("");
    setSuccessMessage("");
    setShowForm(true);
  }

  function cancelForm() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(false);
  }

  async function saveAddress(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving || !customerId) return;

    setErrorMessage("");
    setSuccessMessage("");

    const values = {
      label: form.label.trim(),
      destination: form.destination.trim(),
      agency: form.agency.trim(),
      address: form.address.trim(),
    };

    if (
      !values.label ||
      !values.destination ||
      !values.agency ||
      !values.address
    ) {
      setErrorMessage("Completa todos los campos.");
      return;
    }

    if (
      values.label.length > 80 ||
      values.destination.length > 150 ||
      values.agency.length > 150 ||
      values.address.length > 500
    ) {
      setErrorMessage(
        "Uno de los campos supera el límite permitido."
      );
      return;
    }

    setSaving(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setErrorMessage(
          "Tu sesión terminó. Inicia sesión nuevamente."
        );
        return;
      }

      if (editingId) {
        const { error } = await supabase
          .from("customer_addresses")
          .update(values)
          .eq("id", editingId)
          .eq("customer_id", customerId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("customer_addresses")
          .insert({
            ...values,
            customer_id: customerId,
            is_default: addresses.length === 0,
          });

        if (error) throw error;
      }

      await refreshAddresses(customerId);

      cancelForm();

      setSuccessMessage(
        editingId
          ? "Dirección actualizada correctamente."
          : "Dirección guardada correctamente."
      );
    } catch (error) {
      console.error("Error guardando dirección:", error);

      setErrorMessage(
        "No se pudo guardar la dirección. Verifica los datos e intenta nuevamente."
      );
    } finally {
      setSaving(false);
    }
  }

async function setDefaultAddress(item: CustomerAddress) {
  if (saving || !customerId || item.is_default) return;

  setSaving(true);
  setErrorMessage("");
  setSuccessMessage("");

  try {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setErrorMessage(
        "Tu sesión terminó. Inicia sesión nuevamente."
      );
      return;
    }

    const { data, error } = await supabase.rpc(
      "set_my_default_address",
      {
        p_address_id: item.id,
      }
    );

    if (error) throw error;

    if (data !== true) {
      throw new Error(
        "No se confirmó el cambio de dirección."
      );
    }

    await refreshAddresses(customerId);

    setSuccessMessage(
      `"${item.label}" ahora es tu dirección principal.`
    );
  } catch (error) {
    console.error(
      "Error cambiando dirección principal:",
      error
    );

    setErrorMessage(
      "No se pudo cambiar la dirección principal."
    );
  } finally {
    setSaving(false);
  }
}

  async function deleteAddress(item: CustomerAddress) {
    if (saving || !customerId) return;

    const confirmed = window.confirm(
      `¿Eliminar la dirección "${item.label}"?`
    );

    if (!confirmed) return;

    setSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setErrorMessage(
          "Tu sesión terminó. Inicia sesión nuevamente."
        );
        return;
      }

      const { error } = await supabase
        .from("customer_addresses")
        .delete()
        .eq("id", item.id)
        .eq("customer_id", customerId);

      if (error) throw error;

      await refreshAddresses(customerId);

      if (editingId === item.id) cancelForm();

      setSuccessMessage("Dirección eliminada.");
    } catch (error) {
      console.error("Error eliminando dirección:", error);

      setErrorMessage(
        "No se pudo eliminar la dirección."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--store-backdrop)",
        color: "#30231c",
        padding: "32px 18px 80px",
      }}
    >
      <section className="store-account-panel" style={{ maxWidth: 760, margin: "0 auto" }}>
        <Link
          href="/mi-cuenta"
          style={{
            color: "#30231c",
            textDecoration: "none",
            fontWeight: 700,
          }}
        >
          ← VOLVER A MI CUENTA
        </Link>

        <p
          style={{
            marginTop: 45,
            fontSize: 12,
            letterSpacing: 3,
            color: "#a88858",
          }}
        >
          PRENDAS ANTTONELA
        </p>

        <h1
          style={{
            fontFamily: "Georgia, serif",
            fontSize: "clamp(36px, 8vw, 52px)",
            margin: "12px 0",
          }}
        >
          Mis direcciones
        </h1>

        <p
          style={{
            color: "#776c64",
            lineHeight: 1.7,
            marginBottom: 30,
          }}
        >
          Guarda tus destinos, agencias y direcciones de
          entrega para tus próximas cotizaciones mayoristas.
        </p>

        {errorMessage && (
          <p
            role="alert"
            style={{
              padding: 15,
              background: "#fff1e9",
              color: "#8b4428",
              marginBottom: 20,
            }}
          >
            {errorMessage}
          </p>
        )}

        {successMessage && (
          <p
            role="status"
            style={{
              padding: 15,
              background: "#eef6ef",
              color: "#27633d",
              marginBottom: 20,
            }}
          >
            {successMessage}
          </p>
        )}

        {loading ? (
          <p>Cargando tus direcciones...</p>
        ) : (
          <>
            {customerId && addresses.length === 0 && (
              <div
                style={{
                  border: "1px solid #e0d4c9",
                  background: "#ffffff",
                  padding: 28,
                  textAlign: "center",
                  marginBottom: 24,
                }}
              >
                <h2>Todavía no tienes direcciones</h2>
                <p>
                  Agrega tu primera dirección de entrega.
                </p>
              </div>
            )}

            <div
              style={{
                display: "grid",
                gap: 16,
                marginBottom: 24,
              }}
            >
              {addresses.map((item) => (
                <article
                  key={item.id}
                  style={{
                    border: "1px solid #e0d4c9",
                    background: "#ffffff",
                    padding: 22,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <h2
                      style={{
                        fontFamily: "Georgia, serif",
                        margin: 0,
                        fontSize: 24,
                      }}
                    >
                      {item.label}
                    </h2>

                    {item.is_default && (
                      <span
                        style={{
                          color: "#27633d",
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        PREDETERMINADA
                      </span>
                    )}
                  </div>

                  <p>
                    <strong>Destino:</strong>{" "}
                    {item.destination}
                  </p>

                  <p>
                    <strong>Agencia:</strong>{" "}
                    {item.agency}
                  </p>

                  <p>
                    <strong>Dirección:</strong>{" "}
                    {item.address}
                  </p>

                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      flexWrap: "wrap",
                      marginTop: 20,
                    }}
                  >

{!item.is_default && (
  <button
    type="button"
    disabled={saving}
    onClick={() => {
      void setDefaultAddress(item);
    }}
    style={{
      padding: "11px 17px",
      background: "#30231c",
      color: "#ffffff",
      border: "none",
      cursor: saving ? "wait" : "pointer",
      fontWeight: 700,
    }}
  >
    ESTABLECER COMO PRINCIPAL
  </button>
)}

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => editAddress(item)}
                      style={{
                        padding: "11px 17px",
                        background: "#eee6dd",
                        border: "none",
                        cursor: "pointer",
                      }}
                    >
                      EDITAR
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        void deleteAddress(item);
                      }}
                      style={{
                        padding: "11px 17px",
                        background: "#ffffff",
                        color: "#8b4428",
                        border: "1px solid #e0d4c9",
                        cursor: "pointer",
                      }}
                    >
                      ELIMINAR
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {customerId && !showForm && (
              <button
                type="button"
                onClick={newAddress}
                disabled={saving}
                style={{
                  width: "100%",
                  padding: 17,
                  background: "#30231c",
                  color: "#ffffff",
                  border: "none",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                + AGREGAR NUEVA DIRECCIÓN
              </button>
            )}

            {customerId && showForm && (
              <form
                onSubmit={(event) => {
                  void saveAddress(event);
                }}
                style={{
                  marginTop: 25,
                  padding: "26px 22px",
                  background: "#ffffff",
                  border: "1px solid #e0d4c9",
                }}
              >
                <h2
                  style={{
                    fontFamily: "Georgia, serif",
                    marginTop: 0,
                  }}
                >
                  {editingId
                    ? "Editar dirección"
                    : "Nueva dirección"}
                </h2>

                {(
                  [
                    ["label", "NOMBRE DE LA DIRECCIÓN", "Ej. Principal", 80],
                    ["destination", "DESTINO", "Ej. Huancayo", 150],
                    ["agency", "AGENCIA", "Ej. Shalom", 150],
                    [
                      "address",
                      "DIRECCIÓN O REFERENCIA",
                      "Ej. Agencia del centro",
                      500,
                    ],
                  ] as const
                ).map(
                  ([field, title, placeholder, maxLength]) => (
                    <div
                      key={field}
                      style={{ marginBottom: 22 }}
                    >
                      <label
                        htmlFor={field}
                        style={labelStyle}
                      >
                        {title}
                      </label>

                      <input
                        id={field}
                        value={form[field]}
                        onChange={(event) =>
                          updateField(
                            field,
                            event.target.value
                          )
                        }
                        maxLength={maxLength}
                        placeholder={placeholder}
                        required
                        style={inputStyle}
                      />
                    </div>
                  )
                )}

                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    width: "100%",
                    padding: 16,
                    background: "#30231c",
                    color: "#ffffff",
                    border: "none",
                    fontWeight: 700,
                    cursor: saving ? "wait" : "pointer",
                  }}
                >
                  {saving
                    ? "GUARDANDO..."
                    : "GUARDAR DIRECCIÓN"}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={cancelForm}
                  style={{
                    width: "100%",
                    padding: 15,
                    background: "transparent",
                    border: "none",
                    marginTop: 10,
                    cursor: "pointer",
                  }}
                >
                  CANCELAR
                </button>
              </form>
            )}

            {!customerId && (
              <Link href="/mi-cuenta">
                COMPLETAR MI PERFIL
              </Link>
            )}
          </>
        )}
      </section>
    </main>
  );
}
