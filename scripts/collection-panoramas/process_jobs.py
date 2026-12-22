import argparse
import sys
import uuid
import os
from pathlib import Path

from prepare import Catalog, studio_background, compose_studio


def rpc(catalog, name, payload=None):
    response = catalog.session.post(
        catalog.url + "/rest/v1/rpc/" + name,
        json=payload or {},
        timeout=60
    )
    response.raise_for_status()

    if response.content:
        return response.json()

    return None


def process_job(catalog, job, segmentation, background, output):
    product_id = job["product_id"]

    products = list(catalog.rows(
        "products",
        "id,code,name,product_images(image_url,sort_order)",
        id="eq." + product_id,
        status="eq.published"
    ))

    if not products:
        raise ValueError("Producto no disponible")

    product = products[0]

    # Generate the panorama from the principal catalog photo, not the widest gallery image.
    originals = list(catalog.originals(product, primary_only=True))

    pair = None
    source_url = None

    quality_error = None
    for original in originals:
        try:
            pair = compose_studio(
                original,
                background,
                segmentation,
                product.get("name") or ""
            )

            source_url = original.info.get("source_image_url")
            break

        except ValueError as error:
            quality_error = error
            continue

    if pair is None or not source_url:
        raise quality_error or ValueError("No hay fotografia compatible")

    revision = str(uuid.uuid4())

    folder = output / product_id / revision
    folder.mkdir(parents=True, exist_ok=True)

    desktop, mobile = pair

    desktop_file = folder / "desktop.webp"
    mobile_file = folder / "mobile.webp"

    desktop.save(desktop_file, "WEBP", quality=86)
    mobile.save(mobile_file, "WEBP", quality=86)

    prefix = product_id + "/" + revision

    desktop_path = prefix + "/desktop.webp"
    mobile_path = prefix + "/mobile.webp"

    for path, file in [
        (desktop_path, desktop_file),
        (mobile_path, mobile_file)
    ]:
        if file.stat().st_size > 2_500_000:
            raise ValueError("Imagen demasiado pesada")

        response = catalog.session.post(
            catalog.url
            + "/storage/v1/object/collection-panoramas/"
            + path,
            data=file.read_bytes(),
            headers={
                "Content-Type": "image/webp",
                "x-upsert": "false"
            },
            timeout=60
        )

        response.raise_for_status()

    rpc(catalog, "complete_panorama_job", {
        "p_job_id": job["id"],
        "p_desktop_path": desktop_path,
        "p_mobile_path": mobile_path,
        "p_source_image_url": source_url
    })

    print(
        product.get("code"),
        job["operation"],
        "COMPLETADO",
        flush=True
    )


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--limit",
        type=int,
        default=10
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=Path("panoramas-jobs")
    )

    args = parser.parse_args()

    if args.limit < 1:
        parser.error("--limit debe ser positivo")

    os.environ.setdefault("NUMBA_DISABLE_JIT", "1")

    root = Path(__file__).resolve().parents[2]

    os.environ.setdefault(
        "U2NET_HOME",
        str(root / ".panorama-models" / "u2")
    )

    catalog = Catalog(Path(".env.local"))

    if not catalog.worker_mode:
        raise ValueError("Se requiere la cuenta tecnica")

    recovered = rpc(
        catalog,
        "recover_panorama_jobs"
    )

    print("Trabajos recuperados:", recovered)

    segmentation = None
    background = None
    processed = 0
    failures = 0

    for _ in range(args.limit):

        jobs = rpc(
            catalog,
            "claim_panorama_job"
        )

        if not jobs:
            print("No hay solicitudes pendientes")
            break

        job = jobs[0]

        try:
            if segmentation is None:
                from rembg import new_session

                segmentation = new_session(
                    "isnet-general-use",
                    providers=["CPUExecutionProvider"]
                )

                background = studio_background()

            process_job(
                catalog,
                job,
                segmentation,
                background,
                args.output
            )

            processed += 1

        except Exception as error:

            failures += 1

            print(
                job["id"],
                type(error).__name__,
                str(error),
                file=sys.stderr
            )

            rpc(catalog, "fail_panorama_job", {
                "p_job_id": job["id"],
                "p_error": str(error)[:1000]
            })

            # Un rechazo visual no debe detener la cola de los demás productos.
            # Los errores de infraestructura conservan el comportamiento anterior.
            if isinstance(error, ValueError) and (
                str(error).startswith("REVISION_VISUAL:")
                or str(error) in (
                    "No se pudo separar la prenda.",
                    "La foto contiene varios elementos separados.",
                    "No hay fotografia compatible",
                    "Producto no disponible",
                )
            ):
                continue
            break

    print("Completados:", processed)
    print("Errores:", failures)

    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
