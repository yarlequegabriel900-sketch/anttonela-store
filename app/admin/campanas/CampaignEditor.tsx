"use client";

import { startTransition, useActionState, useState, type ChangeEvent } from "react";
import { createClient } from "@/utils/client";
import type { Campaign } from "@/utils/store-campaigns";
import { saveCampaign } from "./actions";

type Product = { id: string; code: string; name: string };

function MediaField({ name, label, initial, video }: {
  name: string; label: string; initial: string; video?: boolean;
}) {
  const [url, setUrl] = useState(initial);
  const [status, setStatus] = useState("");
  const [uploading, setUploading] = useState(false);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    const types: Record<string, string> = video
      ? { "video/mp4": "mp4" }
      : { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
    const extension = types[file.type];
    if (!extension || file.size > 25_000_000) {
      setStatus("Formato no admitido o archivo superior a 25 MB.");
      return;
    }
    setUploading(true);
    setStatus("Subiendo…");
    try {
      const storage = createClient().storage.from("campaign-media");
      const name = crypto.randomUUID() + "." + extension;
      const { error } = await storage.upload(name, file, { contentType: file.type });
      if (error) throw error;
      setUrl(storage.getPublicUrl(name).data.publicUrl);
      setStatus("Archivo listo. Guarda la campaña para aplicarlo.");
    } catch {
      setStatus("No se pudo subir el archivo. Vuelve a intentarlo.");
    } finally {
      setUploading(false);
    }
  }

  return <div>
    <label>
      {label}
      <input name={name} value={url} onChange={event => setUrl(event.target.value)} required />
    </label>
    <input type="file" aria-label={"Subir " + label.toLowerCase()}
      accept={video ? "video/mp4" : "image/webp,image/jpeg,image/png"} disabled={uploading} onChange={upload} />
    {uploading && <input type="hidden" name="uploading" value="1" />}
    {status && <p role="status">{status}</p>}
    {url && (video
      ? <div className="campaign-video-previews" key={url}>
        <figure><figcaption>Computadora</figcaption><video src={url} controls preload="metadata" aria-label="Vista en computadora" /></figure>
        <figure><figcaption>Celular</figcaption><video src={url} controls preload="metadata" aria-label="Vista en celular" /></figure>
      </div>
      // eslint-disable-next-line @next/next/no-img-element
      : <img src={url} alt="Vista previa de la portada" />)}
  </div>;
}

export default function CampaignEditor({ campaign, products }: {
  campaign?: Campaign; products: Product[];
}) {
  const [message, submit, pending] = useActionState(saveCampaign, "");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState(campaign?.product_ids ?? []);
  const dateInput = (value?: string) => value
    ? new Date(new Date(value).getTime() - 5 * 3600000).toISOString().slice(0, 16)
    : "";

  return <form className="campaign-form" onSubmit={event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => submit(form));
  }}>
    {campaign && <input type="hidden" name="original" value={campaign.slug} />}
    <fieldset><legend>Información y fechas</legend>
    <div className="campaign-fields campaign-identity">
      <label>Nombre<input name="title" defaultValue={campaign?.title} required maxLength={80} /></label>
      <label>Identificador en el enlace<input name="slug" defaultValue={campaign?.slug} required
        pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} readOnly={!!campaign} placeholder="verano-anttonela" /></label>
      <label>Inicio, hora de Lima<input name="starts_at" type="datetime-local" defaultValue={dateInput(campaign?.starts_at)} required /></label>
      <label>Fin, hora de Lima<input name="ends_at" type="datetime-local" defaultValue={dateInput(campaign?.ends_at)} required /></label>
    </div>
    <label>Aviso público<textarea name="notice" defaultValue={campaign?.notice} maxLength={160} rows={2} /></label>
    </fieldset>
    <fieldset><legend>Video y portada</legend>
    <div className="campaign-fields">
      <MediaField name="video" label="Video de la campaña" initial={campaign?.desktop_video ?? "/colecciones/campana-escritorio.mp4"} video />
      <MediaField name="poster" label="Imagen de portada" initial={campaign?.poster ?? "/colecciones/campana-portada.webp"} />
    </div>
    </fieldset>
    <fieldset>
      <legend>Prendas de la campaña ({selected.length})</legend>
      <input type="search" placeholder="Busca por código o nombre" aria-label="Buscar prendas para la campaña"
        value={filter} onChange={event => setFilter(event.target.value)} />
      {selected.map(id => <input type="hidden" key={id} name="product_ids" value={id} />)}
      <div className="campaign-products">
        {products.filter(product => selected.includes(product.id) ||
          (product.code + " " + product.name).toLowerCase().includes(filter.trim().toLowerCase())).map(product =>
          <label key={product.id} className="campaign-check">
            <input type="checkbox" checked={selected.includes(product.id)} onChange={event => {
              const checked = event.target.checked;
              setSelected(ids => checked ? [...ids, product.id] : ids.filter(id => id !== product.id));
            }} />
            {product.code} · {product.name}
          </label>
        )}
        {selected.filter(id => !products.some(product => product.id === id)).map(id =>
          <button type="button" key={id} onClick={() => setSelected(ids => ids.filter(value => value !== id))}>
            Quitar prenda que ya no está publicada
          </button>
        )}
      </div>
    </fieldset>
    <div className="campaign-save">
    <label className="campaign-check"><input type="checkbox" name="enabled" defaultChecked={campaign?.enabled} />
      Activar en las fechas indicadas
    </label>
    {message && <p role="alert">{message}</p>}
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar campaña"}</button>
    </div>
  </form>;
}
