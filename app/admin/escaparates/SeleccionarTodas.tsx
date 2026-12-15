"use client";

export default function SeleccionarTodas() {
  function toggle() {
    const boxes = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="products"][form="panorama-batch"]'));
    const shouldCheck = boxes.some(box => !box.checked);
    boxes.forEach(box => { box.checked = shouldCheck; });
  }

  return <button type="button" className="admin-action-button" onClick={toggle}>
    Seleccionar todas
  </button>;
}
