#!/usr/bin/env python3
"""
Process Nano Banana 3 native chroma-keyed GIFs into 8-bit transparent Animated WebP
with:
  1. Flood-fill + enclosed pocket chroma-key matting & despill
  2. Seamless loop builder:
     - Ping-Pong (no endpoint duplicate) for 14 symmetric/oscillating actions
     - Optimal gait-cycle + 2-frame alpha crossfade for 4 forward-moving actions
  3. Canonical 360x360 world canvas with head-width-locked uniform scaling
"""
import argparse
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

TARGET_HEAD_PX = 82
CANVAS_SIZE = 360
BOTTOM_PAD = 8

RAW_HEAD_PX = {
    'idle_sit': 100,
    'walk': 110,
    'doze_nod': 118,
    'sleep_curl': 118,
    'groom_lick': 122,
    'jump_up': 104,
    'fall_down': 100,
    'pounce_bat': 108,
    'eat': 140,
    'drink': 124,
    'box': 104,
    'wheel': 88,
    'plush': 120,
    'wand': 100,
    'catnip': 112,
    'glass_walk': 108,
    'glass_tap': 128,
    'glass_walk_back': 84,
}

FORWARD_ACTIONS = {'walk', 'wheel', 'glass_walk', 'glass_walk_back'}


def rgb_to_hsv_np(rgb: np.ndarray):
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
    return h, s, mx


def detect_key_mode(rgba: np.ndarray) -> str:
    h, w, _ = rgba.shape
    corners = np.array([
        rgba[2, 2, :3], rgba[2, w - 3, :3],
        rgba[h - 3, 2, :3], rgba[h - 3, w - 3, :3]
    ], dtype=np.float32)
    med = np.median(corners, axis=0)
    if med[1] > med[0] + 25 and med[1] > med[2] + 25:
        return "green"
    if med[0] > med[1] + 25 and med[2] > med[1] + 25:
        return "magenta"
    return "green" if med[1] >= med[0] else "magenta"


def chroma_key_frame(rgba: np.ndarray, key_mode: str) -> Image.Image:
    h_img, w_img, _ = rgba.shape
    rgb_f = rgba[..., :3].astype(np.float32) / 255.0
    hue, sat, val = rgb_to_hsv_np(rgb_f)

    if key_mode == "green":
        is_bg = (hue >= 70) & (hue <= 165) & (sat >= 0.22) & (val >= 0.22)
    else:
        is_bg = (hue >= 270) & (hue <= 335) & (sat >= 0.22) & (val >= 0.22)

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
    pad = np.pad(visited, 1, mode="constant", constant_values=True)
    adj_bg = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] |
        pad[1:-1, :-2] | pad[1:-1, 2:]
    ) & (~visited)

    out = rgba.copy()
    if key_mode == "green":
        r = out[..., 0].astype(np.float32)
        g = out[..., 1].astype(np.float32)
        b = out[..., 2].astype(np.float32)
        rb_avg = (r + b) * 0.5
        spill = np.maximum(0.0, g - rb_avg)
        despill_mask = adj_bg & (g > rb_avg)
        out[despill_mask, 1] = np.clip(rb_avg[despill_mask], 0, 255).astype(np.uint8)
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


def build_seamless_loop(frames: list[Image.Image], name: str) -> tuple[list[Image.Image], str]:
    n = len(frames)
    arrs = [np.array(f, dtype=np.float32) for f in frames]

    if name in FORWARD_ACTIONS:
        lo = 18 if name == 'glass_walk_back' else 0
        hi = n - 1
        best_score = 1e9
        best_i, best_j = lo, hi - 1
        for i in range(lo, hi - 8):
            for j in range(i + 8, hi):
                mad0 = float(np.mean(np.abs(arrs[i] - arrs[j])))
                mad1 = float(np.mean(np.abs(arrs[i + 1] - arrs[j + 1])))
                score = mad0 + mad1
                if score < best_score:
                    best_score = score
                    best_i, best_j = i, j
        # Take [best_i .. best_j] and crossfade last 2 frames toward arrs[best_i-1]/arrs[best_i]
        cycle = [arrs[k].copy() for k in range(best_i, best_j + 1)]
        if len(cycle) >= 4:
            # Blend last 2 frames smoothly toward start
            t0 = arrs[best_i]
            t_prev = arrs[best_i - 1] if best_i > 0 else arrs[best_j]
            cycle[-2] = cycle[-2] * 0.67 + t_prev * 0.33
            cycle[-1] = cycle[-1] * 0.33 + t0 * 0.67
        out = [Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA") for a in cycle]
        return out, f"fwd[{best_i}..{best_j}]"

    # Symmetric / oscillating -> Ping-Pong (no endpoint duplicate)
    if name in ('jump_up', 'fall_down'):
        start, end = 4, min(n - 1, 13)
    else:
        start, end = 0, min(n - 1, 15)
    sub = frames[start:end + 1]
    pp = sub + sub[-2:0:-1]
    return pp, f"pp[{start}..{end}]"


def process_gif(in_path: str, out_path: str, name: str):
    im = Image.open(in_path)
    n_frames = getattr(im, "n_frames", 1)
    dur = im.info.get("duration", 100) or 100

    raw_frames = []
    key_mode = None
    for idx in range(n_frames):
        im.seek(idx)
        rgba = np.array(im.convert("RGBA"))
        if key_mode is None:
            key_mode = detect_key_mode(rgba)
        raw_frames.append(chroma_key_frame(rgba, key_mode))

    loop_frames, mode_tag = build_seamless_loop(raw_frames, name)

    bboxes = [f.getbbox() for f in loop_frames if f.getbbox() is not None]
    ux0 = min(b[0] for b in bboxes)
    uy0 = min(b[1] for b in bboxes)
    ux1 = max(b[2] for b in bboxes)
    uy1 = max(b[3] for b in bboxes)
    uw, uh = max(1, ux1 - ux0), max(1, uy1 - uy0)

    raw_head = RAW_HEAD_PX.get(name, 110)
    scale = TARGET_HEAD_PX / raw_head
    max_dim = CANVAS_SIZE - BOTTOM_PAD * 2
    if uw * scale > max_dim or uh * scale > max_dim:
        scale = min(max_dim / uw, max_dim / uh)

    nw = max(1, int(round(uw * scale)))
    nh = max(1, int(round(uh * scale)))
    ox = (CANVAS_SIZE - nw) // 2
    oy = (CANVAS_SIZE - nh) // 2 if name in ('jump_up', 'fall_down') else (CANVAS_SIZE - BOTTOM_PAD - nh)

    out_frames = []
    for f in loop_frames:
        cropped = f.crop((ux0, uy0, ux1, uy1)).resize((nw, nh), Image.Resampling.LANCZOS)
        c = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
        c.paste(cropped, (ox, oy), cropped)
        out_frames.append(c)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out_frames[0].save(
        out_path,
        format="WEBP",
        save_all=True,
        append_images=out_frames[1:],
        duration=dur,
        loop=0,
        quality=84,
        method=4,
    )

    arrs = [np.array(f, dtype=np.float32) for f in out_frames]
    seam_mad = float(np.mean(np.abs(arrs[-1] - arrs[0])))
    step_mads = [float(np.mean(np.abs(arrs[i + 1] - arrs[i]))) for i in range(len(arrs) - 1)]
    avg_step = sum(step_mads) / max(1, len(step_mads))
    kb = os.path.getsize(out_path) / 1024
    print(f"{name:<16} {mode_tag:<14} frames={len(out_frames):>2} scale={scale:.2f} seam={seam_mad:>5.2f} avg_step={avg_step:>5.2f} size={kb:>5.1f}KB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--name", required=True)
    args = ap.parse_args()
    process_gif(args.input, args.output, args.name)
