
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QuantityInput from "../../QuantityInput";
import styles from "./AddToCart.module.css";
import {
  MINIMO_POR_CODIGO,
  subtotalMayorista,
} from "@/utils/pricing";

type AddToCartProps = {
  productId: string;
  productCode: string;
  productName: string;
  priceDozen: number;
  stockUnits: number;
  availableStock: number;
  imageUrl: string | null;
};

export default function AddToCart({
  productId,
  productCode,
  productName,
  priceDozen,
  stockUnits,
  availableStock,
  imageUrl,
}: AddToCartProps) {
  const [notification, setNotification] = useState("");

const notificationTimer = useRef<ReturnType<
  typeof setTimeout
> | null>(null);

useEffect(() => {
  return () => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current);
    }
  };
}, []);
  const minimumQuantity = MINIMO_POR_CODIGO;

  const stock = Number.isFinite(availableStock)
    ? Math.max(0, Math.floor(availableStock))
    : 0;

  const [quantity, setQuantity] = useState(
    stock >= minimumQuantity ? minimumQuantity : 0
  );

  const validPrice =
    Number.isFinite(priceDozen) && priceDozen > 0;

  const selectedQuantity = Math.min(quantity, stock);

  const canAddToCart =
    validPrice &&
    stock >= minimumQuantity &&
    selectedQuantity >= minimumQuantity;

  const decrease = () => {
    setQuantity((current) =>
      Math.max(minimumQuantity, Math.min(current, stock) - 1)
    );
  };

  const increase = () => {
    setQuantity((current) =>
      Math.min(stock, current + 1)
    );
  };

  
const subtotal = validPrice
  ? subtotalMayorista(priceDozen, selectedQuantity)
  : 0;


  const addToCart = () => {
    if (!canAddToCart) return;

    const savedCart = localStorage.getItem("anttonela_cart");

    let cart: Array<{
      id: string;
      code: string;
      name: string;
      image_url: string | null;
      price_dozen: number;
      stock_units: number;
      quantity: number;
    }> = [];

    try {
      const parsed = savedCart ? JSON.parse(savedCart) : [];
      cart = Array.isArray(parsed) ? parsed : [];
    } catch {
      cart = [];
    }

    const existingIndex = cart.findIndex(
      (item) => item.id === productId
    );

    const item = {
      id: productId,
      code: productCode,
      name: productName,
      image_url: imageUrl,
      price_dozen: priceDozen,
      stock_units: stockUnits,
      quantity: selectedQuantity,
    };

    if (existingIndex >= 0) {
      cart[existingIndex] = item;
    } else {
      cart.push(item);
    }

localStorage.setItem(
  "anttonela_cart",
  JSON.stringify(cart)
);

// Mostrar confirmación sin abandonar el producto.
setNotification(
  `¡${selectedQuantity} prendas agregadas al carrito!`
);

// Reiniciar el tiempo si agrega nuevamente.
if (notificationTimer.current) {
  clearTimeout(notificationTimer.current);
}

notificationTimer.current = setTimeout(() => {
  setNotification("");
  notificationTimer.current = null;
}, 3500);

  };

  
return (
  <div className={styles.panel}>
    {notification && (
      <div
        role="status"
        aria-live="polite"
        style={{
          position: "fixed",
          top: 16,
          left: "50%",
          transform: "translateX(-50%)",
          width: "calc(100% - 32px)",
          maxWidth: 440,
          boxSizing: "border-box",
          background: "#30231c",
          color: "#ffffff",
          border: "1px solid #c9a66b",
          borderRadius: 12,
          padding: "16px",
          zIndex: 9999,
          boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div>
            <strong>✓ {notification}</strong>
            <p style={{ margin: "6px 0 0", fontSize: 13 }}>
              Puedes seguir explorando nuestro catálogo.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setNotification("")}
            aria-label="Cerrar notificación"
            style={{
              background: "transparent",
              border: 0,
              color: "#fff",
              fontSize: 22,
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>

        <Link
          href="/carrito"
          style={{
            display: "inline-block",
            marginTop: 12,
            color: "#e8c78d",
            fontWeight: 600,
            fontSize: 13,
            textDecoration: "underline",
          }}
        >
          VER MI CARRITO
        </Link>
      </div>
    )}

      <div className={styles.heading}>
        <span className={styles.label}>SELECCIONA TU CANTIDAD</span>
        <span className={styles.minimum}>
          Mínimo {minimumQuantity} unidades
        </span>
      </div>

      <div className={styles.purchaseRow}>
        <div
          className={styles.quantity}
          aria-label="Cantidad de prendas"
        >
          <button
            type="button"
            onClick={decrease}
            disabled={
              !canAddToCart ||
              selectedQuantity <= minimumQuantity
            }
            aria-label="Disminuir cantidad"
          >
            −
          </button>

          <QuantityInput
            className={styles.quantityValue}
            label="Cantidad de prendas"
            value={stock >= minimumQuantity ? selectedQuantity : 0}
            disabled={!canAddToCart}
            onCommit={(next) => setQuantity(Math.max(minimumQuantity, Math.min(next, stock)))}
          />

          <button
            type="button"
            onClick={increase}
            disabled={
              !canAddToCart ||
              selectedQuantity >= stock
            }
            aria-label="Aumentar cantidad"
          >
            +
          </button>
        </div>

        <div className={styles.subtotal}>
          <span className={styles.subtotalLabel}>
            SUBTOTAL ESTIMADO
          </span>
          <strong className={styles.subtotalAmount}>
            S/ {subtotal.toFixed(2)}
          </strong>
        </div>
      </div>

      <span
        className={`${styles.stockNote} ${
          stock < minimumQuantity
            ? styles.unavailable
            : ""
        }`}
      >
        {stock === 0
          ? "Producto sin disponibilidad."
          : stock < minimumQuantity
            ? "Stock insuficiente para el mínimo de este producto."
            : `Disponibilidad consultada: ${stock} unidades.`}
      </span>

      <button
        type="button"
        className={styles.addButton}
        onClick={addToCart}
        disabled={!canAddToCart}
      >
        <span>
          {!validPrice
            ? "PRECIO NO DISPONIBLE"
            : stock < minimumQuantity
              ? "STOCK INSUFICIENTE"
              : "AGREGAR A MI CARRITO"}
        </span>
        <span className={styles.arrow} aria-hidden="true">
          ↗
        </span>
      </button>
    </div>
  );
}
