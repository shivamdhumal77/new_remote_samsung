# Draws the app icons (a white mic on blue) with the standard library only.
import struct, zlib

def inside(x, y):
    def capsule(cx, top, bottom, r):
        ny = min(max(y, top), bottom)
        return (x - cx) ** 2 + (y - ny) ** 2 <= r * r
    mic = capsule(.5, .32, .46, .09)
    d = ((x - .5) ** 2 + (y - .46) ** 2) ** .5
    arc = y >= .46 and .15 <= d <= .19
    stem = abs(x - .5) <= .022 and .63 <= y <= .73
    foot = abs(x - .5) <= .10 and .71 <= y <= .75
    return mic or arc or stem or foot

def png(size, path):
    rows = bytearray()
    for j in range(size):
        rows.append(0)
        for i in range(size):
            hits = sum(inside((i + a / 3 + 1 / 6) / size, (j + b / 3 + 1 / 6) / size) for a in range(3) for b in range(3)) / 9
            rows += bytes(round(c + (255 - c) * hits) for c in (0x4f, 0x8c, 0xff))
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b''))

for s in (192, 512):
    png(s, f'public/icon-{s}.png')
