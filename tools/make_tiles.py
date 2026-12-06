"""Cut your local copy of the official Leonida map into tiles for the app.

The map belongs to Rockstar Games. Download it yourself from
https://www.rockstargames.com/VI/media ("Leonida Map & Cover Art Poster" > Download),
unzip it anywhere, and run:

    python tools/make_tiles.py path/to/Leonida_Map_Poster_Printable.jpg --fit 0,6,5775,7891

Tiles go to map-local/tiles/ (ignored by git, never commit them).
--fit is the pixel box in YOUR image where the reference frame's corners fall
(the reference frame is Rockstar's 2805 x 3840 web preview; for the official
printable file Leonida_Map_Poster_Printable.jpg, 5775 x 7900, use --fit 0,6,5775,7891,
measured by matching it against the preview). Without --fit the
script assumes your image shows exactly the same area, only bigger, and checks
that the aspect ratio matches.
"""
import argparse, json, math, os, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('image')
    ap.add_argument('--fit', help='x0,y0,x1,y1 in the image where the reference frame (0,0)-(1,1) falls')
    ap.add_argument('--tile', type=int, default=512)
    ap.add_argument('--quality', type=int, default=82)
    a = ap.parse_args()
    try:
        from PIL import Image
    except ImportError:
        sys.exit('Pillow is needed: python -m pip install Pillow')
    Image.MAX_IMAGE_PIXELS = 400_000_000  # the official printable map is large
    im = Image.open(a.image)
    if im.mode == 'CMYK' and im.info.get('icc_profile'):
        # The official printable map is CMYK with an ICC profile: convert properly to sRGB.
        import io
        from PIL import ImageCms
        src = ImageCms.ImageCmsProfile(io.BytesIO(im.info['icc_profile']))
        im = ImageCms.profileToProfile(im, src, ImageCms.createProfile('sRGB'), renderingIntent=0, outputMode='RGB')
    else:
        im = im.convert('RGB')
    w, h = im.size
    ref_w, ref_h = 2805, 3840
    if a.fit:
        fit = [float(v) for v in a.fit.split(',')]
    else:
        if abs(w / h - ref_w / ref_h) > 0.01:
            sys.exit(f'Your image is {w}x{h}; its shape differs from the reference {ref_w}x{ref_h}. Pass --fit x0,y0,x1,y1.')
        fit = [0, 0, w, h]
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, 'map-local', 'tiles')
    T = a.tile
    max_zoom = max(0, math.ceil(math.log2(max(w, h) / T)))
    count = 0
    for z in range(max_zoom + 1):
        scale = 2 ** (max_zoom - z)
        lw, lh = math.ceil(w / scale), math.ceil(h / scale)
        level = im if scale == 1 else im.resize((lw, lh), Image.LANCZOS)
        os.makedirs(os.path.join(out, str(z)), exist_ok=True)
        for ty in range(math.ceil(lh / T)):
            for tx in range(math.ceil(lw / T)):
                box = (tx * T, ty * T, min(lw, (tx + 1) * T), min(lh, (ty + 1) * T))
                level.crop(box).save(os.path.join(out, str(z), f'{tx}_{ty}.jpg'), 'JPEG', quality=a.quality, optimize=True, progressive=True)
                count += 1
        print(f'zoom {z}: {lw}x{lh}')
    with open(os.path.join(out, 'meta.json'), 'w', encoding='utf-8') as f:
        json.dump({'w': w, 'h': h, 'tile': T, 'maxZoom': max_zoom, 'ext': 'jpg', 'fit': fit}, f)
    print(f'{count} tiles in {out}')

if __name__ == '__main__':
    main()
