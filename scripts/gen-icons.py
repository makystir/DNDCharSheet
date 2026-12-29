"""Render the PWA PNG icons from the SVG sources (needs PyMuPDF: pip install pymupdf).
Run from the repo root: python scripts/gen-icons.py
The maskable icon is full bleed with the mark inside the central 80% safe zone."""
import pymupdf

JOBS = [  # (source, size, dest, alpha)
    ("public/icons/icon-512.svg", 192, "public/icons/icon-192.png", True),
    ("public/icons/icon-512.svg", 512, "public/icons/icon-512.png", True),
    ("scripts/icon-maskable-source.svg", 512, "public/icons/icon-maskable-512.png", False),
]
for src, size, dest, alpha in JOBS:
    doc = pymupdf.open(src)
    page = doc[0]
    zoom = size / page.rect.width
    page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=alpha).save(dest)
    print(dest, size)

