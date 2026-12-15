"""Prepare studio panoramas locally. Uploading drafts is a separate command."""
import argparse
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
                yield ImageOps.exif_transpose(Image.open(io.BytesIO(response.content))).convert("RGB")

    def upload(self, product_id, desktop, mobile):
        exists = self.session.get(self.url + "/rest/v1/collection_panoramas",
            params={"select": "product_id", "product_id": "eq." + product_id}, timeout=30)
        exists.raise_for_status()
        if exists.json():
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
            response = self.session.post(self.url + "/rest/v1/collection_panoramas",
                json={"product_id": product_id, "desktop_path": paths[0], "mobile_path": paths[1], "approved": False}, timeout=30)
            response.raise_for_status()
        except Exception:
            if uploaded:
                try:
                    self.session.delete(self.url + "/storage/v1/object/collection-panoramas",
                        json={"prefixes": uploaded}, timeout=30).raise_for_status()
                except Exception:
                    print("No se pudo limpiar una subida incompleta.", file=sys.stderr)
            raise
        return True


def studio_background():
    """A seamless, softly lit studio backdrop without repeated objects or seams."""
    import numpy as np
    y, x = np.mgrid[0:512, 0:2288].astype("float32")
    x /= 2287
    y /= 511
    light = 24 * np.exp(-((x - 0.61) / 0.42) ** 2 - ((y - 0.36) / 0.75) ** 2)
    floor = 1 / (1 + np.exp(-(y - 0.79) * 32))
    edge = 9 * ((x - 0.54) ** 2 * 2 + (y - 0.42) ** 2)
    rng = np.random.default_rng(19)
    grain = rng.normal(0, 0.65, x.shape)
    base = np.array([187, 159, 134], dtype="float32")
    pixels = base + (light - edge + grain)[..., None] - floor[..., None] * np.array([10, 12, 13])
    return Image.fromarray(np.clip(pixels, 0, 255).astype("uint8"), "RGB")


def compose_studio(original, background, segmentation, name=""):
    """Keep the photographed foreground once, at its original proportions."""
    from rembg import remove
    import numpy as np
    from scipy import ndimage
    cutout = remove(original, session=segmentation).convert("RGBA")
    alpha = np.asarray(cutout.getchannel("A"))
    labels, count = ndimage.label(alpha > 100)
    if not count or np.mean(alpha > 100) > 0.95:
        raise ValueError("No se pudo separar la prenda.")
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    if sizes.max() < sizes.sum() * 0.45:
        raise ValueError("La foto contiene varios elementos separados.")
    main = labels == int(sizes.argmax())
    # Keep nearby strands and details while excluding detached text and other panels.
    radius = max(3, round(min(original.size) * 0.025))
    near = ndimage.maximum_filter(main, size=radius * 2 + 1)
    alpha = np.where(near, alpha, 0).astype("uint8")
    cutout.putalpha(Image.fromarray(alpha))
    bounds = cutout.getchannel("A").getbbox()
    if not bounds:
        raise ValueError("No se pudo separar la prenda.")
    cutout = cutout.crop(bounds)
    normalized = unicodedata.normalize("NFD", name.lower())
    normalized = "".join(c for c in normalized if unicodedata.category(c) != "Mn")
    upper = re.search(r"\b(polo|polera|blusa|camisa|top|casaca|chompa|bividi)s?\b", normalized)
    cropped = bool(upper and cutout.height > cutout.width * 1.55)
    if cropped:
        cutout = cutout.crop((0, 0, cutout.width, round(cutout.height * 0.68)))
    scale = min((500 if cropped else 475) / cutout.height, 700 / cutout.width)
    size = (max(1, round(cutout.width * scale)), max(1, round(cutout.height * scale)))
    cutout = cutout.resize(size, Image.Resampling.LANCZOS)
    canvas = background.copy().convert("RGBA")
    left = round(2288 * 0.68 - cutout.width / 2)
    top = (512 if cropped else 500) - cutout.height
    if not cropped:
        shadow = Image.new("RGBA", canvas.size)
        draw = ImageDraw.Draw(shadow)
        center = left + cutout.width / 2 + 12
        draw.ellipse((center - cutout.width * 0.53, 491, center + cutout.width * 0.65, 505), fill=(62, 42, 29, 65))
        canvas = Image.alpha_composite(canvas, shadow.filter(ImageFilter.GaussianBlur(7)))
    canvas.alpha_composite(cutout, (left, top))
    canvas = canvas.convert("RGB")
    desktop = canvas.resize((1920, 430), Image.Resampling.LANCZOS)
    center = left + cutout.width / 2
    x = max(0, min(2288 - 666, round(center - 333)))
    mobile = canvas.crop((x, 0, x + 666, 512)).resize((780, 600), Image.Resampling.LANCZOS)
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
    args = parser.parse_args()
    if args.limit is not None and args.limit < 1:
        parser.error("--limit debe ser positivo")
    args.output.mkdir(parents=True, exist_ok=True)
    if args.source and args.command != "generate":
        parser.error("--source solo se usa con generate")
    catalog = None if args.source else Catalog(args.env)
    if args.command == "upload":
        published = {p["id"] for p in catalog.rows("products", "id", status="eq.published")}
        for folder in args.output.iterdir():
            if not folder.is_dir() or not UUID.fullmatch(folder.name) or folder.name not in published:
                continue
            desktop, mobile = folder / "desktop.webp", folder / "mobile.webp"
            if not desktop.is_file() or not mobile.is_file():
                continue
            for file, expected in [(desktop, (1920, 430)), (mobile, (780, 600))]:
                with Image.open(file) as image:
                    if image.size != expected or image.format != "WEBP" or file.stat().st_size > 2_500_000:
                        raise ValueError("Formato o tamaño inválido: " + str(file))
            print(folder.name, "borrador subido" if catalog.upload(folder.name, desktop, mobile) else "ya existente")
        return
    # Avoid Windows cache-path limits in optional matting dependencies.
    os.environ.setdefault("NUMBA_DISABLE_JIT", "1")
    from rembg import new_session
    root = Path(__file__).resolve().parents[2]
    os.environ.setdefault("U2NET_HOME", str(root / ".panorama-models" / "u2"))
    if args.source:
        products = [{"id": "pilot", "code": "Prueba local", "name": args.name}]
    else:
        existing = {r["product_id"] for r in catalog.rows("collection_panoramas", "product_id")}
        products = [p for p in catalog.rows("products", "id,code,name,product_images(image_url,sort_order)", status="eq.published") if p["id"] not in existing]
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
