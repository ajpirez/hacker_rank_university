# -*- coding: utf-8 -*-
"""Copia del consentimiento donde el membrete EMF pasa a PNG.

El navegador no dibuja archivos EMF. Word sí. Esta copia solo se usa para
mostrar el mismo documento en la web, con el logo USACH y el resto del
membrete. El archivo oficial que se archiva sigue siendo el .docx original.
"""

import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path


def emf_to_png(emf_path: Path, png_path: Path) -> None:
    emf = str(emf_path).replace("'", "''")
    png = str(png_path).replace("'", "''")
    script = f"""
Add-Type -AssemblyName System.Drawing
$emf = New-Object System.Drawing.Imaging.Metafile '{emf}'
$scale = 2
$w = [Math]::Max(1, $emf.Width * $scale)
$h = [Math]::Max(1, $emf.Height * $scale)
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($emf, 0, 0, $w, $h)
$bmp.Save('{png}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $emf.Dispose()
"""
    subprocess.run(
        ["powershell", "-NoProfile", "-Command", script],
        check=True,
    )


def main() -> None:
    src = Path(sys.argv[1])
    dst = Path(sys.argv[2])
    dst.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        replacements: dict[str, bytes] = {}
        with zipfile.ZipFile(src) as zin:
            for info in zin.infolist():
                data = zin.read(info.filename)
                if info.filename.lower().endswith(".emf"):
                    emf = tmp_path / Path(info.filename).name
                    png = emf.with_suffix(".png")
                    emf.write_bytes(data)
                    emf_to_png(emf, png)
                    replacements[info.filename] = png.read_bytes()

            with zipfile.ZipFile(dst, "w", compression=zipfile.ZIP_DEFLATED) as zout:
                for info in zin.infolist():
                    name = info.filename
                    data = zin.read(name)
                    if name in replacements:
                        name = str(Path(name).with_suffix(".png")).replace("\\", "/")
                        data = replacements[info.filename]
                    elif name.endswith(".rels") or name.endswith(".xml"):
                        text = data.decode("utf-8")
                        text = text.replace(".emf", ".png").replace(".EMF", ".png")
                        data = text.encode("utf-8")
                    zout.writestr(name, data)


if __name__ == "__main__":
    main()
