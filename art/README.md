# The drawings

Every drawing on the site comes from one 3D model of the car, built out from our own side view (`car-source.js`). `plates3d.py` adds each problem to the model, and `engrave.py` turns the render into ink lines and thin washes of color. None of this runs when the site updates; the finished pictures are in `site/art/`.

To redraw one, run these in this folder with Python 3.13 and `bpy`, `numpy`, `scipy`, `shapely`, `opencv-python-headless`, `OpenEXR`, `svgelements` and `resvg-py`:

1. `python tex.py` once, for the seams and materials.
2. `python run.py test hood` for a quick look (saved in `/tmp`), then `python run.py pass hood` for the full render.
3. `python engrave.py hood`, then `python export.py` to update the site's pictures and callouts.

The names are in `SC` at the end of `plates3d.py`. The homepage car is `car`, from `python scene.py pass car`. The parts under the skin are simplified, not Rivian's real layout, and there is no logo.
