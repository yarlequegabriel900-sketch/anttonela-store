# Preparación de escaparates por lotes

El programa prepara versiones WebP de 1920 × 430 y 780 × 600 a partir de fotos de productos publicados. Separa la figura y la coloca sobre un fondo de estudio beige generado localmente. Conserva las proporciones de la figura. Las fotos con varios elementos, fondos complejos o recortes difíciles pueden requerir revisión. No modifica las fotos originales.

## Preparación en Windows

Se necesita Python 3.11. La primera ejecución descarga el modelo de separación de imágenes. Se ejecuta en CPU y no usa servicios de pago. Verifica las condiciones de uso del modelo antes de utilizar sus resultados comercialmente.

```powershell
py -3.11 -m venv .panorama-venv
.\.panorama-venv\Scripts\python.exe -m pip install -r scripts\collection-panoramas\requirements.txt
```

La configuración de Supabase se lee de `.env.local`. El programa solicita el correo y la contraseña de un administrador y no guarda la contraseña.

## Generar el lote

```powershell
.\.panorama-venv\Scripts\python.exe scripts\collection-panoramas\prepare.py generate
```

Los resultados se guardan en `panoramas-prepared`, separados por identificador. Se crean hojas de vista previa `preview-001.png` y siguientes. Los fallos se registran en `errores.json`. Al reanudar se omiten los productos que ya tienen ambos archivos. Los productos que ya tienen un escaparate registrado se omiten. Este paso no escribe en Supabase.

Para limitar una prueba a un producto, añade `--limit 1`. Para probar una foto local sin conectarse a Supabase, utiliza `generate --source ruta-de-foto.webp --name "Polo" --output carpeta-de-prueba`.

## Subir borradores

Después de revisar las vistas previas, el siguiente comando sube los archivos preparados como borradores. Requiere la migración 013 y una cuenta administradora. Omite los productos que ya tienen un escaparate registrado. No aprueba ni activa los nuevos escaparates en la portada.

```powershell
.\.panorama-venv\Scripts\python.exe scripts\collection-panoramas\prepare.py upload
```

La aprobación por lotes se realiza en Gestión de escaparates. El tamaño de cada archivo WebP depende del contenido y se comprueba antes de subirlo.
