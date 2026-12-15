#!/usr/bin/env python3
"""
Process Nano Banana 3 native chroma-keyed GIFs (green #00FF00 or magenta #FF00FF)
into 8-bit transparent Animated WebP with flood-fill matting, chroma despill,
and union-bbox baseline-locked scaling.
"""
import argparse
import os
from collections import deque
import numpy as np
from PIL import Image


def rgb_to_hsv_np(rgb: np.ndarray):
    """rgb: (H, W, 3) float32 in [0, 1] -> h in [0, 360), s in [0, 1], v in [0, 1]."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    df = mx - mn
    h = np.zeros_like(mx)
    mask = df > 1e-5
    r_m = mask & (mx == r)
    g_m = mask & (mx == g)
    b_m = mask & (mx == b)
    h[r_m] = (60 * ((g[r_m] - b[r_m]) / df[r_m]) + 360) % 360
    h[g_m] = (60 * ((b[g_m] - r[g_m]) / df[g_m]) + 120) % 360
    h[b_m] = (60 * ((r[b_m] - g[b_m]) / df[b_m]) + 240) % 360
    s = np.where(mx > 1e-5, df / np.maximum(mx, 1e-5), 0.0)
    v = mx
    return h, s, v


def detect_key_mode(rgba: np.ndarray) -> str:
    h, w, _ = rgba.shape
    corners = np.array([
        rgba[2, 2, :3], rgba[2, w - 3, :3],
        rgba[h - 3, 2, :3], rgba[h - 3, w - 3, :3]
    ], dtype=np.float32)
    med = np.median(corners, axis=0)
    # Green screen: G > R+30 and G > B+30
    if med[1] > med[0] + 25 and med[1] > med[2] + 25:
        return "green"
    # Magenta screen: R > G+25 and B > G+25
    if med[0] > med[1] + 25 and med[2] > med[1] + 25:
        return "magenta"
    return "green" if med[1] >= med[0] else "magenta"


def chroma_key_frame(rgba: np.ndarray, key_mode: str) -> Image.Image:
    h_img, w_img, _ = rgba.shape
    rgb_f = rgba[..., :3].astype(np.float32) / 255.0
    hue, sat, val = rgb_to_hsv_np(rgb_f)

    if key_mode == "green":
        # Hue around 120 (70..165), reasonably saturated & bright
        is_bg = (hue >= 70) & (hue <= 165) & (sat >= 0.22) & (val >= 0.22)
    else:
        # Magenta around 300 (270..335)
        is_bg = (hue >= 270) & (hue <= 335) & (sat >= 0.22) & (val >= 0.22)

    # Flood-fill from 4 edges
    visited = np.zeros((h_img, w_img), dtype=bool)
    q = deque()
    for x in range(w_img):
        if is_bg[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg[h_img - 1, x] and not visited[h_img - 1, x]:
            visited[h_img - 1, x] = True
            q.append((h_img - 1, x))
    for y in range(h_img):
        if is_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg[y, w_img - 1] and not visited[y, w_img - 1]:
            visited[y, w_img - 1] = True
            q.append((y, w_img - 1))

    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h_img and 0 <= nx < w_img and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Also remove enclosed chroma-key pockets (e.g., inside cat wheel or between legs)
    rem_bg = is_bg & (~visited)
    if np.any(rem_bg):
        ys, xs = np.where(rem_bg)
        seen_pocket = np.zeros((h_img, w_img), dtype=bool)
        for sy, sx in zip(ys, xs):
            if seen_pocket[sy, sx]:
                continue
            comp = []
            pq = deque([(sy, sx)])
            seen_pocket[sy, sx] = True
            while pq:
                cy, cx = pq.popleft()
                comp.append((cy, cx))
                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h_img and 0 <= nx < w_img and not seen_pocket[ny, nx] and rem_bg[ny, nx]:
                        seen_pocket[ny, nx] = True
                        pq.append((ny, nx))
            if len(comp) >= 25:
                for cy, cx in comp:
                    visited[cy, cx] = True

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Soften 1px fringe & despill
    # Find foreground pixels adjacent to visited background
    pad = np.pad(visited, 1, mode="constant", constant_values=True)
    adj_bg = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] |
        pad[1:-1, :-2] | pad[1:-1, 2:]
    ) & (~visited)

    out = rgba.copy()
    if key_mode == "green":
        # Despill: cap G on fringe pixels to average of R and B
        r = out[..., 0].astype(np.float32)
        g = out[..., 1].astype(np.float32)
        b = out[..., 2].astype(np.float32)
        rb_avg = (r + b) * 0.5
        spill = np.maximum(0.0, g - rb_avg)
        # Apply stronger despill on fringe, mild on any greenish edge
        despill_mask = adj_bg & (g > rb_avg)
        out[despill_mask, 1] = np.clip(rb_avg[despill_mask], 0, 255).astype(np.uint8)
        # Soften alpha slightly where spill was high
        alpha[despill_mask] = np.clip(255 - spill[despill_mask] * 1.1, 64, 255).astype(np.uint8)
    else:
        r = out[..., 0].astype(np.float32)
        g = out[..., 1].astype(np.float32)
        b = out[..., 2].astype(np.float32)
        despill_mask = adj_bg & (r > g + 15) & (b > g + 15)
        out[despill_mask, 0] = np.clip((g[despill_mask] + r[despill_mask]) * 0.5, 0, 255).astype(np.uint8)
        out[despill_mask, 2] = np.clip((g[despill_mask] + b[despill_mask]) * 0.5, 0, 255).astype(np.uint8)
        alpha[despill_mask] = 180

    out[..., 3] = alpha
    return Image.fromarray(out, "RGBA")


def process_gif(in_path: str, out_path: str, canvas_size: int = 280, bottom_pad: int = 8, stride: int = 1):
    im = Image.open(in_path)
    n_frames = getattr(im, "n_frames", 1)
    dur = im.info.get("duration", 100) or 100

    frames = []
    key_mode = None
    for idx in range(0, n_frames, stride):
        im.seek(idx)
        rgba = np.array(im.convert("RGBA"))
        if key_mode is None:
            key_mode = detect_key_mode(rgba)
        frames.append(chroma_key_frame(rgba, key_mode))

    # Union bbox across all frames
    bboxes = [f.getbbox() for f in frames if f.getbbox() is not None]
    if not bboxes:
        raise RuntimeError(f"All frames empty after chroma key: {in_path}")
    ux0 = min(b[0] for b in bboxes)
    uy0 = min(b[1] for b in bboxes)
    ux1 = max(b[2] for b in bboxes)
    uy1 = max(b[3] for b in bboxes)

    uw = max(1, ux1 - ux0)
    uh = max(1, uy1 - uy0)
    max_dim = canvas_size - bottom_pad * 2
    scale = min(max_dim / uw, max_dim / uh)
    nw = max(1, int(round(uw * scale)))
    nh = max(1, int(round(uh * scale)))

    ox = (canvas_size - nw) // 2
    oy = canvas_size - bottom_pad - nh

    out_frames = []
    for f in frames:
        cropped = f.crop((ux0, uy0, ux1, uy1)).resize((nw, nh), Image.Resampling.LANCZOS)
        c = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
        c.paste(cropped, (ox, oy), cropped)
        out_frames.append(c)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out_frames[0].save(
        out_path,
        format="WEBP",
        save_all=True,
        append_images=out_frames[1:],
        duration=dur * stride,
        loop=0,
        quality=86,
        method=4,
    )
    kb = os.path.getsize(out_path) / 1024
    print(f"OK {os.path.basename(out_path)}: key={key_mode} frames={len(out_frames)} dur={dur*stride}ms size={canvas_size}x{canvas_size} file={kb:.1f}KB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--size", type=int, default=280)
    ap.add_argument("--stride", type=int, default=1)
    args = ap.parse_args()
    process_gif(args.input, args.output, canvas_size=args.size, stride=args.stride)
