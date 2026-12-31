#!/usr/bin/env python3
"""Refit outlines: flatten, find the corners and the straight lines, and lay as few quadratic pieces as the tolerance allows between them
(TrueType splines with implied points). For a font that was traced from paper and has many more points than its curves need.
contours_to_glyph(flat, tol, grid): everything in thousandths of the em, grid 2 = 500 units to the em."""
import math
from array import array
from bisect import bisect_right
from fontTools.pens.basePen import BasePen
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.ttProgram import Program

LONG = 24        # a straight line longer than this stays exactly the line it is


class Flat(BasePen):
    """dense polylines: out = [(points, hard)], hard = numbers of the points where a long straight line begins or ends"""

    def __init__(self, gs, step=0.12):
        super().__init__(gs)
        self.out = []
        self.step = step

    def _moveTo(self, p):
        self.c = [(float(p[0]), float(p[1]))]
        self.h = set()

    def _lineTo(self, p):
        x0, y0 = self.c[-1]
        L = math.hypot(p[0] - x0, p[1] - y0)
        if L < 1e-9:
            return
        if L > LONG:
            self.h.add(len(self.c) - 1)
        else:
            n = int(L // 6)
            for i in range(1, n + 1):
                t = i / (n + 1)
                self.c.append((x0 + t * (p[0] - x0), y0 + t * (p[1] - y0)))
        self.c.append((float(p[0]), float(p[1])))
        if L > LONG:
            self.h.add(len(self.c) - 1)

    def _curve(self, f, bend, length):
        n = max(2, min(60, int(math.ceil(max(math.sqrt(bend / self.step), length / 14)))))
        for i in range(1, n + 1):
            self.c.append(f(i / n))

    def _curveToOne(self, a, b, d):
        x0, y0 = self.c[-1]
        dd = max(math.hypot(x0 - 2 * a[0] + b[0], y0 - 2 * a[1] + b[1]), math.hypot(a[0] - 2 * b[0] + d[0], a[1] - 2 * b[1] + d[1]))
        L = math.hypot(a[0] - x0, a[1] - y0) + math.hypot(b[0] - a[0], b[1] - a[1]) + math.hypot(d[0] - b[0], d[1] - b[1])

        def f(t):
            u = 1 - t
            return (u * u * u * x0 + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * d[0], u * u * u * y0 + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * d[1])
        self._curve(f, 0.75 * dd, L)

    def _qCurveToOne(self, a, d):
        x0, y0 = self.c[-1]
        dd = math.hypot(x0 - 2 * a[0] + d[0], y0 - 2 * a[1] + d[1])
        L = math.hypot(a[0] - x0, a[1] - y0) + math.hypot(d[0] - a[0], d[1] - a[1])

        def f(t):
            u = 1 - t
            return (u * u * x0 + 2 * u * t * a[0] + t * t * d[0], u * u * y0 + 2 * u * t * a[1] + t * t * d[1])
        self._curve(f, 0.25 * dd, L)

    def _closePath(self):
        x, y = self.c[0]
        if math.hypot(self.c[-1][0] - x, self.c[-1][1] - y) > 1e-6:
            self._lineTo((x, y))
        n = len(self.c) - 1                 # the last point is the first one again
        if n > 2:
            self.out.append((self.c[:n], {k % n for k in self.h}))
    _endPath = _closePath


def trim(cont, hard, near=4.5, least=16):
    """Cuts off hairlines that shoot out of a letter and come back along themselves: stray points of the tracing (in the handwriting 憂, 皮, 窗, 異 and some 70 more have one).
    From the tip of such a line the outline runs back on both sides with next to nothing between them."""
    for _ in range(6):
        n = len(cont)
        ring = cont + [cont[0]]
        run = [0]
        for i in range(n):
            run.append(run[-1] + math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]))
        L = run[n]
        if L < 4 * least:
            return cont, hard

        def at(i, s):
            a = (run[i] + s) % L
            k = min(bisect_right(run, a) - 1, n - 1)
            t = (a - run[k]) / ((run[k + 1] - run[k]) or 1)
            return ring[k][0] + t * (ring[k + 1][0] - ring[k][0]), ring[k][1] + t * (ring[k + 1][1] - ring[k][1])

        def gap(i, s):
            a, b = at(i, s), at(i, -s)
            return math.hypot(a[0] - b[0], a[1] - b[1])
        best = (0, 0, 0)
        for i in range(n):
            if gap(i, least) > near:
                continue
            s = least
            while s < L * 0.45 and gap(i, s + 2) <= near + s * 0.01:
                s += 2
            a = at(i, s)
            tip = math.hypot(a[0] - ring[i][0], a[1] - ring[i][1])
            if tip >= least * 0.8 and tip > best[0]:
                best = (tip, i, s)
        if not best[0]:
            return cont, hard
        _, i, s = best
        rest = [k for k in ((i + 1 + q) % n for q in range(n)) if s < (run[k] - run[i]) % L < L - s]
        cont, hard = [at(i, -s), at(i, s)] + [cont[k] for k in rest], {q + 2 for q, k in enumerate(rest) if k in hard}
    return cont, hard


def rdp(p, i, j, tol, keep):
    st = [(i, j)]
    while st:
        i, j = st.pop()
        if j - i < 2:
            continue
        ax, ay = p[i]
        bx, by = p[j]
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        m = -1
        k = -1
        for q in range(i + 1, j):
            x, y = p[q]
            s = 0 if l2 < 1e-12 else max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
            e = (ax + s * dx - x) ** 2 + (ay + s * dy - y) ** 2
            if e > m:
                m, k = e, q
        if m > tol * tol:
            keep.add(k)
            st += [(i, k), (k, j)]


def tangent(p, i, d, reach, lo, hi):
    """direction at p[i], looking forward (d=1) or back (d=-1) over about `reach`"""
    x, y = p[i]
    k = i
    run = 0
    while lo <= k + d <= hi and run < reach:
        run += math.hypot(p[k + d][0] - p[k][0], p[k + d][1] - p[k][1])
        k += d
    vx, vy = p[k][0] - x, p[k][1] - y
    L = math.hypot(vx, vy) or 1
    return vx / L, vy / L


def err_quad(p, i, j, c, tol2):
    """largest squared distance of p[i..j] to the quadratic (p[i], c, p[j])"""
    x0, y0 = p[i]
    x2, y2 = p[j]
    n = max(6, min(32, (j - i) * 2))
    pts = []
    for k in range(n + 1):
        t = k / n
        u = 1 - t
        pts.append((u * u * x0 + 2 * u * t * c[0] + t * t * x2, u * u * y0 + 2 * u * t * c[1] + t * t * y2))
    m = 0
    a = 0
    for q in range(i + 1, j):
        x, y = p[q]
        best = 1e18
        na = a
        for k in range(max(0, a - 2), n):
            ax, ay = pts[k]
            bx, by = pts[k + 1]
            dx, dy = bx - ax, by - ay
            l2 = dx * dx + dy * dy
            s = 0 if l2 == 0 else max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
            e = (ax + s * dx - x) ** 2 + (ay + s * dy - y) ** 2
            if e < best:
                best, na = e, k
            elif k > na + 6:
                break
        a = na
        if best > m:
            m = best
            if m > tol2:
                return m
    return m


def quad(p, i, j, t0, t1):
    """control point where the two end tangents meet"""
    x0, y0 = p[i]
    x2, y2 = p[j]
    cr = t0[0] * t1[1] - t0[1] * t1[0]
    if abs(cr) < 1e-3:
        return None
    s = ((x2 - x0) * t1[1] - (y2 - y0) * t1[0]) / cr
    r = ((x2 - x0) * t0[1] - (y2 - y0) * t0[0]) / cr
    if s <= 0 or r <= 0:
        return None
    L = math.hypot(x2 - x0, y2 - y0)
    if s > 3 * L or r > 3 * L:
        return None
    return x0 + s * t0[0], y0 + s * t0[1]


def fit(p, i, j, t0, t1, tol, out, depth=0):
    """append (control or None, end) pieces for p[i..j]"""
    ax, ay = p[i]
    bx, by = p[j]
    dx, dy = bx - ax, by - ay
    L = math.hypot(dx, dy)
    if j - i == 1 or L > 1e-9 and all(abs((p[q][0] - ax) * dy - (p[q][1] - ay) * dx) <= tol * 0.5 * L and -1e-9 <= (p[q][0] - ax) * dx + (p[q][1] - ay) * dy <= L * L + 1e-9 for q in range(i + 1, j)):
        out.append((None, j))
        return
    c = quad(p, i, j, t0, t1)
    if c and err_quad(p, i, j, c, tol * tol) <= tol * tol:
        out.append((c, j))
        return
    run = [0]
    for q in range(i, j):
        run.append(run[-1] + math.hypot(p[q + 1][0] - p[q][0], p[q + 1][1] - p[q][1]))
    T = run[-1]
    if T < 1e-9:
        out.append((None, j))
        return
    sx = sy = w = 0
    for q in range(i + 1, j):                       # least squares: the best control point, if it does not break the direction at the ends
        t = run[q - i] / T
        b = 2 * t * (1 - t)
        sx += b * (p[q][0] - (1 - t) ** 2 * ax - t * t * bx)
        sy += b * (p[q][1] - (1 - t) ** 2 * ay - t * t * by)
        w += b * b
    if w > 0:
        c2 = (sx / w, sy / w)
        v0 = (c2[0] - ax, c2[1] - ay)
        v1 = (c2[0] - bx, c2[1] - by)
        l0 = math.hypot(*v0) or 1
        l1 = math.hypot(*v1) or 1
        if (v0[0] * t0[0] + v0[1] * t0[1]) / l0 > 0.985 and (v1[0] * t1[0] + v1[1] * t1[1]) / l1 > 0.985 and err_quad(p, i, j, c2, tol * tol * 0.8) <= tol * tol * 0.8:
            out.append((c2, j))
            return
    k = next(q for q in range(len(run)) if run[q] >= T / 2)
    m = min(max(i + k, i + 1), j - 1)
    a = tangent(p, m, 1, 8, i, j)
    b = tangent(p, m, -1, 8, i, j)
    t = (a[0] - b[0], a[1] - b[1])
    l = math.hypot(*t) or 1
    t = (t[0] / l, t[1] / l)
    fit(p, i, m, t0, (-t[0], -t[1]), tol, out, depth + 1)
    fit(p, m, j, t, t1, tol, out, depth + 1)


def refit(cont, hard, tol, grid=1, turn=0.87):
    """one closed polyline -> [(x, y, on)] of a TrueType contour on the given grid"""
    n = len(cont)
    keep = set()
    far = max(range(n), key=lambda k: (cont[k][0] - cont[0][0]) ** 2 + (cont[k][1] - cont[0][1]) ** 2)
    p = cont + [cont[0]]
    rdp(p, 0, far, tol * 0.6, keep)
    rdp(p, far, n, tol * 0.6, keep)
    poly = sorted(keep | {0, far} | hard)
    ring = cont * 3
    corners = []
    for k in poly:
        if k in hard:
            corners.append(k)
            continue
        a = tangent(ring, n + k, -1, max(5, tol * 4), 0, 3 * n - 1)
        b = tangent(ring, n + k, 1, max(5, tol * 4), 0, 3 * n - 1)
        if a[0] * b[0] + a[1] * b[1] > -turn:
            corners.append(k)
    smooth_ring = not corners
    if smooth_ring:
        corners = [poly[0]]
    s = corners[0]
    q = cont[s:] + cont[:s] + [cont[s]]
    cs = [c - s for c in corners] + [n]
    pieces = []
    for a, b in zip(cs, cs[1:]):
        if b <= a:
            continue
        if smooth_ring:                              # one direction for both ends
            r = tangent(ring, n + s, 1, 8, 0, 3 * n - 1)
            l = tangent(ring, n + s, -1, 8, 0, 3 * n - 1)
            t = (r[0] - l[0], r[1] - l[1])
            L = math.hypot(*t) or 1
            t0 = (t[0] / L, t[1] / L)
            t1 = (-t0[0], -t0[1])
        else:
            t0 = tangent(q, a, 1, max(5, tol * 3), a, b)
            t1 = tangent(q, b, -1, max(5, tol * 3), a, b)
            # where a long straight line runs into a curve without a corner, the curve leaves in the direction of the line
            A, B = (a + s) % n, (b + s) % n
            if A in hard and b - a > 1:
                x, y = ring[n + A - 1]
                v = (q[a][0] - x, q[a][1] - y)
                L = math.hypot(*v)
                if L > LONG and (v[0] * t0[0] + v[1] * t0[1]) / L > 0.94:
                    t0 = (v[0] / L, v[1] / L)
            if B in hard and b - a > 1:
                x, y = ring[n + B + 1]
                v = (q[b][0] - x, q[b][1] - y)
                L = math.hypot(*v)
                if L > LONG and (v[0] * t1[0] + v[1] * t1[1]) / L > 0.94:
                    t1 = (v[0] / L, v[1] / L)
        fit(q, a, b, t0, t1, tol, pieces)
    R = lambda v: int(math.floor(v / grid + 0.5))
    ends = set(cs)
    pts = []
    for c, e in pieces:
        if c:
            pts.append((R(c[0]), R(c[1]), 0, False))
        x, y = q[e]
        pts.append((R(x), R(y), 1, e in ends and not (smooth_ring and e == n)))
    out = []
    N = len(pts)
    for k, (x, y, on, stay) in enumerate(pts):      # an on-curve point halfway between its two control points can go
        a, b = pts[k - 1], pts[(k + 1) % N]
        if on and not stay and not a[2] and not b[2] and math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y) <= max(0.75, tol * 0.4 / grid):
            continue
        if out and (x, y) == out[-1][:2] and on == out[-1][2]:
            continue
        out.append((x, y, on))
    res = []
    N = len(out)
    for k, (x, y, on) in enumerate(out):             # so can a point on the straight line between two on-curve neighbours
        a, b = out[k - 1], out[(k + 1) % N]
        if on and a[2] and b[2] and N > 3:
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L and abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / L < 0.3 and (x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) > 0 and (b[0] - x) * (b[0] - a[0]) + (b[1] - y) * (b[1] - a[1]) > 0:
                continue
        res.append((x, y, on))
    if len(res) > 1 and res[0] == res[-1]:
        res.pop()
    return res if len(res) > 2 else None


def contours_to_glyph(conts, tol, grid=1):
    g = Glyph()
    xs = []
    fl = []
    ends = []
    for c, hard in conts:
        r = refit(c, hard, tol, grid)
        if not r:
            continue
        xs += [(x, y) for x, y, _ in r]
        fl += [o for _, _, o in r]
        ends.append(len(xs) - 1)
    g.numberOfContours = len(ends)
    if ends:
        g.coordinates = GlyphCoordinates(xs)
        g.flags = array('B', fl)
        g.endPtsOfContours = ends
        g.program = Program()
        g.program.fromBytecode(b'')
    return g
