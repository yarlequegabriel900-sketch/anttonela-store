"""Prepare studio panoramas locally. Uploading drafts is a separate command."""
import argparse
from datetime import datetime, timezone
import getpass
import io
import json
import os
from pathlib import Path
import re
import sys
import unicodedata
import uuid
from urllib.parse import unquote, urlparse

from PIL import Image, ImageDraw, ImageFilter, ImageOps

UUID = re.compile(r"^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$", re.I)


class Catalog:
    def __init__(self, env_file):
        import requests
        from dotenv import load_dotenv
        load_dotenv(env_file, override=False)
        self.url = os.environ["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
        key = os.environ.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") or os.environ["NEXT_PUBLIC_SUPABASE_ANON_KEY"]
        if urlparse(self.url).scheme != "https":
            raise ValueError("La URL de Supabase debe usar HTTPS.")
        self.session = requests.Session()
        self.session.headers.update({"apikey": key})
        self.worker_mode = os.environ.get("PANORAMA_WORKER_MODE") == "1"

        if self.worker_mode:
            email = os.environ["PANORAMA_WORKER_EMAIL"]
            password = os.environ["PANORAMA_WORKER_PASSWORD"]
        else:
            email = input("Correo del administrador: ").strip()
            password = getpass.getpass("Contraseña del administrador: ")
        response = self.session.post(self.url + "/auth/v1/token?grant_type=password",
                                     json={"email": email, "password": password}, timeout=30)
        if not response.ok:
            try:
                detail = response.json()
                reason = detail.get("error_description") or detail.get("msg") or detail.get("message") or detail.get("error")
            except ValueError:
                reason = "respuesta no detallada"
            raise ValueError(f"Inicio de sesión rechazado ({response.status_code}): {reason or 'revisa el correo y la contraseña'}")
        self.session.headers["Authorization"] = "Bearer " + response.json()["access_token"]
        check = self.session.post(self.url + "/rest/v1/rpc/is_admin", json={}, timeout=30)
        check.raise_for_status()
        if self.worker_mode:
            worker_id = response.json().get("user", {}).get("id")

            if worker_id != "c023b45e-c50b-4f5e-9fac-72b3c8b35001":
                raise ValueError("Cuenta técnica no autorizada.")

            if check.json() is not False:
                raise ValueError("La cuenta técnica no debe ser administradora.")
        else:
            if check.json() is not True:
                raise ValueError("Esta cuenta no tiene acceso administrativo.")

    def rows(self, table, select, **filters):
        start = 0
        while True:
            response = self.session.get(self.url + "/rest/v1/" + table,
                params={"select": select, "order": "product_id.asc" if table == "collection_panoramas" else "id.asc",
                        "offset": start, "limit": 100, **filters}, timeout=60)
            response.raise_for_status()
            rows = response.json()
            yield from rows
            if len(rows) < 100:
                break
            start += len(rows)

    def originals(self, product):
        product_id = product["id"]
        for photo in sorted(product.get("product_images") or [], key=lambda p: p.get("sort_order") or 0)[:5]:
            url = urlparse(photo["image_url"])
            prefix = "/storage/v1/object/public/product-images/"
            path = unquote(url.path)
            if (url.scheme != "https" or url.netloc != urlparse(self.url).netloc or not path.startswith(prefix)
                    or not path[len(prefix):].startswith(product_id + "/")
                    or any(part in (".", "..") for part in path[len(prefix):].split("/"))):
                continue
            response = self.session.get(self.url + url.path, timeout=60, allow_redirects=False)
            if response.status_code == 200 and len(response.content) <= 10_000_000:
                image = ImageOps.exif_transpose(
                    Image.open(io.BytesIO(response.content))
                ).convert("RGB")

                image.info["source_image_url"] = photo["image_url"]
                yield image
    def upload(self, product_id, desktop, mobile, replace=False):
        if self.worker_mode and replace:
            raise ValueError("El modo automatico no permite reemplazar escaparates.")

        filters = {
            "select": "*",
            "product_id": "eq." + product_id
        }

        if self.worker_mode:
            filters["source_type"] = "eq.studio_ai"

        exists = self.session.get(
            self.url + "/rest/v1/collection_panoramas",
            params=filters,
            timeout=30
        )

        exists.raise_for_status()
        previous = exists.json()

        if previous and not replace:
            return False

        if replace and not previous:
            return False

        if replace and previous:
            backup = Path("panoramas-backup.jsonl")
            if backup.exists():
                for line in backup.read_text(encoding="utf-8").splitlines():
                    if not line.strip():
                        continue
                    entry = json.loads(line)
                    if (
                        entry["previous"]["product_id"] == product_id
                        and previous[0]["desktop_path"] == entry["new_desktop_path"]
                        and previous[0]["mobile_path"] == entry["new_mobile_path"]
                    ):
                        print(product_id, "ya actualizado")
                        return False
        prefix = product_id + "/" + str(uuid.uuid4())
        paths = [prefix + "/desktop.webp", prefix + "/mobile.webp"]
        uploaded = []
        try:
            for path, file in zip(paths, [desktop, mobile]):
                response = self.session.post(self.url + "/storage/v1/object/collection-panoramas/" + path,
                    data=file.read_bytes(), headers={"Content-Type": "image/webp", "x-upsert": "false"}, timeout=60)
                response.raise_for_status()
                uploaded.append(path)
            if previous:
                backup = Path("panoramas-backup.jsonl")
                with backup.open("a", encoding="utf-8") as log:
                    log.write(json.dumps({
                        "previous": previous[0],
                        "new_desktop_path": paths[0],
                        "new_mobile_path": paths[1]
                    }) + "\n")
                    log.flush()
                    os.fsync(log.fileno())

                response = self.session.patch(
                    self.url + "/rest/v1/collection_panoramas",
                    params={
                        "product_id": "eq." + product_id,
                        "desktop_path": "eq." + previous[0]["desktop_path"],
                        "mobile_path": "eq." + previous[0]["mobile_path"]
                    },
                    json={
                        "desktop_path": paths[0],
                        "mobile_path": paths[1]
                    },
                    headers={"Prefer": "return=representation"},
                    timeout=30
                )
                response.raise_for_status()
                if len(response.json()) != 1:
                    raise ValueError("No se pudo confirmar el reemplazo.")
            else:
                metadata_file = desktop.parent / "metadata.json"

                if not metadata_file.is_file():
                    raise ValueError("Faltan los metadatos de generacion IA.")

                metadata = json.loads(
                    metadata_file.read_text(encoding="utf-8")
                )

                if not metadata.get("source_image_url"):
                    raise ValueError("Falta la URL de la fotografia original.")

                response = self.session.post(
                    self.url + "/rest/v1/collection_panoramas",
                    json={
                        "product_id": product_id,
                        "desktop_path": paths[0],
                        "mobile_path": paths[1],
                        "approved": self.worker_mode,
                        "enabled": True,
                        "source_type": "studio_ai",
                        "generated_at": metadata["generated_at"],
                        "source_image_url": metadata["source_image_url"]
                    },
                    timeout=30
                )

                response.raise_for_status()
        except Exception:
            if uploaded and not replace:
                try:
                    self.session.delete(self.url + "/storage/v1/object/collection-panoramas",
                        json={"prefixes": uploaded}, timeout=30).raise_for_status()
                except Exception:
                    print("No se pudo limpiar una subida incompleta.", file=sys.stderr)
            raise
        return True


def studio_background():
    """Fondo de estudio continuo para Anttonela."""
    import numpy as np

    y, x = np.mgrid[0:512, 0:2288].astype("float32")
    x /= 2287
    y /= 511

    light = 17 * np.exp(
        -((x - 0.65) / 0.48) ** 2
        -((y - 0.35) / 0.85) ** 2
    )

    edge = 5 * (
        (x - 0.55) ** 2
        + (y - 0.45) ** 2
    )

    rng = np.random.default_rng(19)
    grain = rng.normal(0, 0.35, x.shape)

    base = np.array(
        [222, 204, 185],
        dtype="float32"
    )

    pixels = base + (light - edge + grain)[..., None]

    return Image.fromarray(
        np.clip(pixels, 0, 255).astype("uint8"),
        "RGB"
    )
def compose_studio(original, background, segmentation, name=""):
    """Composicion adaptable sin alterar la figura original."""
    from rembg import remove
    import numpy as np
    from scipy import ndimage

    cutout = remove(
        original,
        session=segmentation
    ).convert("RGBA")

    alpha = np.asarray(cutout.getchannel("A"))
    labels, count = ndimage.label(alpha > 100)

    if not count or np.mean(alpha > 100) > 0.95:
        raise ValueError("No se pudo separar la prenda.")

    sizes = np.bincount(labels.ravel())
    sizes[0] = 0

    if sizes.max() < sizes.sum() * 0.45:
        raise ValueError("La foto contiene varios elementos separados.")

    main = labels == int(sizes.argmax())

    radius = max(3, round(min(original.size) * 0.025))

    near = ndimage.maximum_filter(
        main,
        size=radius * 2 + 1
    )

    alpha = np.where(near, alpha, 0).astype("uint8")
    cutout.putalpha(Image.fromarray(alpha))

    bounds = cutout.getchannel("A").getbbox()

    if not bounds:
        raise ValueError("No se pudo separar la prenda.")

    # These are objective quality failures, not API failures. A subject that
    # reaches the source edges is usually already cropped and produces a bad
    # banner, so send it to the admin's visual-review list.
    left, top, right, bottom = bounds
    source_width, source_height = original.size
    touches_side = left <= max(2, round(source_width * 0.01)) or right >= source_width - max(2, round(source_width * 0.01))
    touches_top = top <= max(2, round(source_height * 0.01))
    if touches_side or touches_top:
        raise ValueError("REVISION_VISUAL: el producto llega recortado al borde de la fotografía")

    cutout = cutout.crop(bounds)

    def render(width, height, center_x, max_width, max_height):

        canvas = background.resize(
            (width, height),
            Image.Resampling.LANCZOS
        ).convert("RGBA")

        scale = min(
            max_height / cutout.height,
            max_width / cutout.width
        )

        size = (
            max(1, round(cutout.width * scale)),
            max(1, round(cutout.height * scale))
        )

        subject = cutout.resize(
            size,
            Image.Resampling.LANCZOS
        )

        left = round(
            width * center_x - subject.width / 2
        )

        left = max(
            0,
            min(width - subject.width, left)
        )

        top = height - subject.height

        canvas.alpha_composite(
            subject,
            (left, top)
        )

        return canvas.convert("RGB")

    desktop = render(
        width=1920,
        height=430,
        center_x=0.69,
        max_width=900,
        max_height=415
    )

    mobile = render(
        width=780,
        height=600,
        center_x=0.50,
        max_width=740,
        max_height=580
    )

    return desktop, mobile



def make_previews(output, products):
    """Create contact sheets for checking a batch without opening every file."""
    prepared = [p for p in products if (output / p["id"] / "desktop.webp").is_file()]
    for start in range(0, len(prepared), 12):
        page = prepared[start:start + 12]
        sheet = Image.new("RGB", (960, len(page) * 100), "#211c2d")
        draw = ImageDraw.Draw(sheet)
        for index, product in enumerate(page):
            with Image.open(output / product["id"] / "desktop.webp") as image:
                sheet.paste(image.resize((400, 90)), (8, index * 100 + 5))
            draw.text((420, index * 100 + 38), str(product.get("code") or product["id"]), fill="white")
        sheet.save(output / f"preview-{start // 12 + 1:03d}.png")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["generate", "upload"])
    parser.add_argument("--output", type=Path, default=Path("panoramas-prepared"))
    parser.add_argument("--env", type=Path, default=Path(".env.local"))
    parser.add_argument("--limit", type=int, help="Maximum products to generate for a pilot")
    parser.add_argument("--source", type=Path, help="Local photo for a pilot, without Supabase access")
    parser.add_argument("--name", default="", help="Product name for framing a local pilot")
    parser.add_argument("--regenerate", action="store_true", help="Regenerar escaparates existentes localmente")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    if args.replace and args.command != "upload":
        parser.error("--replace solo se usa con upload")
    if args.limit is not None and args.limit < 1:
        parser.error("--limit debe ser positivo")
    args.output.mkdir(parents=True, exist_ok=True)
    if args.source and args.command != "generate":
        parser.error("--source solo se usa con generate")
    catalog = None if args.source else Catalog(args.env)
    if args.command == "upload":
        published = {p["id"] for p in catalog.rows("products", "id", status="eq.published")}
        completed = 0
        for folder in sorted(args.output.iterdir()):
            if not folder.is_dir() or not UUID.fullmatch(folder.name) or folder.name not in published:
                continue
            desktop, mobile = folder / "desktop.webp", folder / "mobile.webp"
            if not desktop.is_file() or not mobile.is_file():
                continue
            for file, expected in [(desktop, (1920, 430)), (mobile, (780, 600))]:
                with Image.open(file) as image:
                    if image.size != expected or image.format != "WEBP" or file.stat().st_size > 2_500_000:
                        raise ValueError("Formato o tamaño inválido: " + str(file))
            success = catalog.upload(folder.name, desktop, mobile, replace=args.replace)
            if success:
                message = (
                    "reemplazado" if args.replace
                    else "publicado automaticamente" if catalog.worker_mode
                    else "borrador subido"
                )
            else:
                message = "omitido"

            print(folder.name, message)
            if success:
                completed += 1
            if args.limit and completed >= args.limit:
                break
        return
    # Avoid Windows cache-path limits in optional matting dependencies.
    os.environ.setdefault("NUMBA_DISABLE_JIT", "1")
    from rembg import new_session
    root = Path(__file__).resolve().parents[2]
    os.environ.setdefault("U2NET_HOME", str(root / ".panorama-models" / "u2"))
    if args.source:
        products = [
            {
                "id": "pilot",
                "code": "Prueba local",
                "name": args.name
            }
        ]
    else:
        existing = {
            r["product_id"]
            for r in catalog.rows(
                "collection_panoramas",
                "product_id",
                source_type="eq.studio_ai"
            )
        }

        products = [
            p for p in catalog.rows(
                "products",
                "id,code,name,product_images(image_url,sort_order)",
                status="eq.published"
            )
            if (
                (args.regenerate and not catalog.worker_mode)
                or p["id"] not in existing
            )
        ]

        print(f"Productos seleccionados: {len(products)}")
    if args.limit:
        products = products[:args.limit]
    if not products:
        print("No hay productos pendientes.")
        return
    segmentation = new_session("isnet-general-use", providers=["CPUExecutionProvider"])
    background = studio_background()
    failures = []
    for index, product in enumerate(products, 1):
        product_id = product["id"]
        if not args.source and not UUID.fullmatch(product_id):
            continue
        folder = args.output / product_id
        if (folder / "desktop.webp").exists() and (folder / "mobile.webp").exists():
            continue
        try:
            originals = [ImageOps.exif_transpose(Image.open(args.source)).convert("RGB")] if args.source else list(catalog.originals(product))
            if not args.source:
                # Prefer the widest original when a product has several photos.
                # This reduces awkward portrait crops for accessory products.
                originals.sort(key=lambda image: image.width / max(1, image.height), reverse=True)
            pair = None
            for original in originals:
                try:
                    pair = compose_studio(original, background, segmentation, product.get("name") or "")
                    break
                except ValueError:
                    continue
            if pair is None:
                raise ValueError("No hay una foto compatible de este producto.")
            desktop, mobile = pair
            folder.mkdir(exist_ok=True)
            desktop.save(folder / "desktop.webp", "WEBP", quality=86)
            mobile.save(folder / "mobile.webp", "WEBP", quality=86)
            metadata = {
                "source_image_url": original.info.get("source_image_url"),
                "generated_at": datetime.now(timezone.utc).isoformat()
            }

            (folder / "metadata.json").write_text(
                json.dumps(metadata, ensure_ascii=False, indent=2),
                encoding="utf-8"
            )
            print(f"{index}/{len(products)} {product.get('code', product_id)} preparado")
        except Exception as error:
            failures.append({"product_id": product_id, "code": product.get("code"), "error": type(error).__name__})
            print(f"{index}/{len(products)} no preparado: {type(error).__name__}", file=sys.stderr)
    (args.output / "errores.json").write_text(json.dumps(failures, ensure_ascii=False, indent=2), encoding="utf-8")
    make_previews(args.output, products)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, RuntimeError) as error:
        print("No se pudo completar el proceso:", str(error), file=sys.stderr)
        sys.exit(1)
