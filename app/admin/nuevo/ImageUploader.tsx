
"use client";

import {
  ChangeEvent,
  useEffect,
  useRef,
  useState,
} from "react";

type PreviewImage = {
  id: string;
  file?: File;
  url: string;
};

async function preparePhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);

  try {
    const edge = Math.max(bitmap.width, bitmap.height);

    if (
      file.type === "image/webp" &&
      edge <= 1280 &&
      file.size <= 350_000
    ) {
      return file;
    }

    const scale = Math.min(1, 1280 / edge);
    const canvas = document.createElement("canvas");

    canvas.width = Math.max(
      1,
      Math.round(bitmap.width * scale)
    );

    canvas.height = Math.max(
      1,
      Math.round(bitmap.height * scale)
    );

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("No se pudo preparar la imagen.");
    }

    context.drawImage(
      bitmap,
      0,
      0,
      canvas.width,
      canvas.height
    );

    const blob = await new Promise<Blob | null>(
      (resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.78)
    );

    if (!blob || blob.type !== "image/webp") {
      throw new Error("Error al convertir la imagen.");
    }

    return new File(
      [blob],
      file.name.replace(/\.[^.]+$/, "") + ".webp",
      { type: "image/webp" }
    );
  } finally {
    bitmap.close();
  }
}

export default function ImageUploader({ existentes }: {
  existentes?: { id: string; url: string }[];
} = {}) {
  const [previews, setPreviews] =
    useState<PreviewImage[]>(existentes ?? []);

  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<PreviewImage[]>(existentes ?? []);
  const dragIndex = useRef<number | null>(null);
  const busyRef = useRef(false);

  // Mantener el input sincronizado con las fotos.
  function syncImages(images: PreviewImage[]) {
    imagesRef.current = images;
    setPreviews([...images]);

    const input = inputRef.current;
    if (!input) return;

    const transfer = new DataTransfer();

    images.forEach((image) => {
      if (image.file) transfer.items.add(image.file);
    });

    input.files = transfer.files;
    input.setCustomValidity("");
  }

  async function handleImages(
    event: ChangeEvent<HTMLInputElement>
  ) {
    if (busyRef.current) return;

    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);

    if (!files.length) return;

    busyRef.current = true;
    setBusy(true);
    setMessage("Preparando fotografías en WebP...");

    // Evita guardar mientras se optimizan las fotos.
    input.value = "";
    input.setCustomValidity(
      "Espera a que terminen de prepararse las imágenes."
    );

    const nuevas: PreviewImage[] = [];

    try {
      const existingBytes = imagesRef.current.reduce(
        (total, image) => total + (image.file?.size ?? 0),
        0
      );

      let totalBytes = existingBytes;

      for (const file of files) {
        const photo = await preparePhoto(file);

        totalBytes += photo.size;

        // Se conserva el límite original total de 4 MB.
        if (totalBytes > 4_000_000) {
          throw new Error(
            "Las imágenes superan los 4 MB en total. " +
            "Elimina algunas fotografías."
          );
        }

        nuevas.push({
          id: crypto.randomUUID(),
          file: photo,
          url: URL.createObjectURL(photo),
        });
      }

      syncImages([...imagesRef.current, ...nuevas]);
      setMessage("");
    } catch (error) {
      nuevas.forEach((image) =>
        URL.revokeObjectURL(image.url)
      );

      const reason =
        error instanceof Error
          ? error.message
          : "No se pudieron preparar las fotografías.";

      setMessage(reason);

      // Restaurar la selección anterior.
      syncImages(imagesRef.current);
    } finally {
      busyRef.current = false;
      setBusy(false);

      // Volver a permitir el guardado.
      const currentInput = inputRef.current;

      if (currentInput) {
        currentInput.setCustomValidity("");
      }
    }
  }

  function removeImage(id: string) {
    if (busyRef.current) return;

    const image = imagesRef.current.find(
      (item) => item.id === id
    );

    if (!image) return;

    if (image.file) URL.revokeObjectURL(image.url);

    syncImages(
      imagesRef.current.filter(
        (item) => item.id !== id
      )
    );

    setMessage("");
  }

  function moveImage(from: number, to: number) {
    if (busyRef.current || from === to) return;

    const images = [...imagesRef.current];

    if (
      from < 0 ||
      to < 0 ||
      from >= images.length ||
      to >= images.length
    ) {
      return;
    }

    const [moved] = images.splice(from, 1);
    images.splice(to, 0, moved);

    syncImages(images);
  }

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((image) => {
        if (image.file) URL.revokeObjectURL(image.url);
      });
    };
  }, []);

  return (
    <div className="admin-image-uploader">
      {existentes && <input type="hidden" name="image_order"
        value={JSON.stringify(previews.map(imagen => imagen.file ? "nueva" : imagen.id))} />}
      {existentes?.filter(original => !previews.some(imagen => imagen.id === original.id)).map(imagen => (
        <input key={imagen.id} type="hidden" name="removed_image_id" value={imagen.id} />
      ))}
      <div style={{ marginBottom: 16 }}>
        <label
          htmlFor="anttonela-images"
          className="admin-image-upload"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: 20,
            cursor: busy ? "wait" : "pointer",
          }}
        >
          <span className="admin-image-upload-icon">
            +
          </span>

          <span>
            <strong>
              {previews.length
                ? "AGREGAR MÁS IMÁGENES"
                : "AGREGAR IMÁGENES"}
            </strong>
            <span style={{ display: "block" }}>
              Selecciona una o varias fotografías
            </span>
          </span>
        </label>

        <input
          id="anttonela-images"
          ref={inputRef}
          type="file"
          name="images"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={busy}
          onChange={handleImages}
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            opacity: 0,
          }}
        />
      </div>

      {previews.length > 0 && (
        <>
          <p className="admin-image-count">
            {previews.length} imágenes seleccionadas.
            Arrastra para cambiar el orden.
          </p>

          <div
            className="admin-image-preview-grid"
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fill, minmax(145px, 1fr))",
              gap: 14,
              marginTop: 14,
            }}
          >
            {previews.map((image, index) => (
              <div
                key={image.id}
                className="admin-image-preview-item"
                draggable={!busy}
                onDragStart={(event) => {
                  dragIndex.current = index;
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => {
                  event.preventDefault();

                  if (dragIndex.current !== null) {
                    moveImage(dragIndex.current, index);
                  }

                  dragIndex.current = null;
                }}
                onDragEnd={() => {
                  dragIndex.current = null;
                }}
                style={{
                  position: "relative",
                  border: index === 0
                    ? "2px solid #c9a45c"
                    : "1px solid #777",
                  borderRadius: 10,
                  padding: 6,
                  cursor: "grab",
                }}
              >
                <img
                  src={image.url}
                  alt={`Imagen ${index + 1}`}
                  draggable={false}
                  style={{
                    width: "100%",
                    height: 155,
                    objectFit: "contain",
                    borderRadius: 7,
                  }}
                />

                {index === 0 && (
                  <span className="admin-image-main-badge">
                    PRINCIPAL
                  </span>
                )}

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                    paddingTop: 8,
                  }}
                >
                  <button
                    type="button"
                    disabled={busy || index === 0}
                    onClick={() =>
                      moveImage(index, index - 1)
                    }
                    title="Mover hacia el principio"
                  >
                    ←
                  </button>

                  <strong style={{ fontSize: 12 }}>
                    {index + 1}
                  </strong>

                  <button
                    type="button"
                    disabled={
                      busy || index === previews.length - 1
                    }
                    onClick={() =>
                      moveImage(index, index + 1)
                    }
                    title="Mover hacia el final"
                  >
                    →
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeImage(image.id)}
                    aria-label={`Quitar imagen ${index + 1}`}
                    title="Eliminar imagen"
                    style={{ color: "#d9534f" }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {busy && (
        <p role="status">
          Optimizando imágenes, no guardes todavía...
        </p>
      )}

      {message && !busy && (
        <p role="alert" style={{ color: "#d9534f" }}>
          {message}
        </p>
      )}
    </div>
  );
}
