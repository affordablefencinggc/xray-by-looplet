"""A seeded, uncalibrated streetscape for the two-storey facade study.

All lengths are illustrative metres. +Y is up and +Z points to the street.
A material batch is one display mesh. The caller supplies provenance via add().
"""
from __future__ import annotations

import math
from random import Random

MATERIALS = {
    "lawn": {"color": "#c8bd74", "roughness": 0.92},
    "asphalt": {"color": "#716973", "roughness": 0.89},
    "concrete-path": {"color": "#cec6be", "roughness": 0.82},
    "concrete-kerb": {"color": "#9d9a99", "roughness": 0.79},
    "garden-mulch": {"color": "#493425", "roughness": 1},
    "garden-bark": {"color": "#4b3e2d", "roughness": 0.94},
    "garden-gum": {"color": "#594c3f", "roughness": 0.9},
    "garden-fern": {"color": "#374421", "roughness": 0.85},
    "garden-myrtle": {"color": "#495c36", "roughness": 0.9},
    "garden-shadow": {"color": "#23321a", "roughness": 0.93},
    "garden-canopy": {"color": "#43532b", "roughness": 0.78},
    "garden-olive": {"color": "#606c36", "roughness": 0.8},
    "garden-sage": {"color": "#68784d", "roughness": 0.84},
    "garden-silver": {"color": "#869776", "roughness": 0.77},
    "garden-lime": {"color": "#899447", "roughness": 0.8},
    "garden-dry": {"color": "#ae9e5a", "roughness": 0.89},
    "garden-straw": {"color": "#e5d8af", "roughness": 0.88},
    "garden-gold": {"color": "#c7b87c", "roughness": 0.84},
}


def grade(x, z, slope=0.168):
    """Assumed site plane before the garage transition and surface undulations."""
    # The street runs at a gentler pitch than the site. Transition over
    # the verge while keeping the entry datum and level garage sill fixed.
    verge = min(1., max(0., (z-1.65)/4.55))
    return slope * (x - .34 * verge * (x+8.75)) - .65 - .062 * z


def _surface(x, z, slope):
    # Blend a level garage sill into the crossfall. The drive flares back to
    # street grade exactly at the footpath and the grass meets it on both edges.
    offset = abs(x + 8.75) - 1.75
    across = min(1, max(0, offset / 0.5))
    along = min(1, max(0, (z - 1.65) / 4.55, (1.5 - z) / 1.5))
    crossfall = slope * (-8.75 - x) * (1 - across) * (1 - along)
    ripples = 0.033 * math.sin(1.15*x + z) + 0.014 * math.sin(2.6*x - z*1.4)
    return grade(x, z, slope) + crossfall + ripples * across * min(1, max(0, z - 1.65), 6.2-z)


class _Mesh:
    def __init__(self):
        self.points = []
        self.faces = []

    def patch(self, points, faces):
        n = len(self.points)
        self.points.extend(points)
        self.faces.extend(n + i for i in faces)

    def grid(self, xs, zs, height):
        """Triangle strips ordered to face up on the X-Z plane."""
        n = len(self.points)
        w = len(xs)
        self.points.extend((x, height(x, z), z) for z in zs for x in xs)
        for _ in range(len(zs) - 1):
            for i in range(n, n+w-1):
                self.faces.extend((i, i+w, i+1, i+1, i+w, i+w+1))
            n += w


def _street(add, slope, depth):
    xs = [i/2 for i in range(-34, 35)]
    apron = [1.65, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.2]

    def ground(x, z):
        return _surface(x, z, slope)

    def emit(name, label, material, mesh):
        add("site-" + name, "fixture", label, mesh.points, mesh.faces, material)

    lawn, driveway = _Mesh(), _Mesh()
    # Cut out the house footprint rather than growing the lawn through it.
    lawn.grid(xs, [-15, -(15+depth)/2, -depth], ground)
    for edge in (-10, 10):
        side = [x for x in xs if (x-edge)*edge >= 0]
        lawn.grid(side, [-depth*i/5 for i in range(5, -1, -1)], ground)
    lawn.grid(xs, [0, 0.5, 1, 1.4, 1.65], ground)
    lawn.grid([x for x in xs if x <= -10.5], apron, ground)
    lawn.grid([x for x in xs if x >= -7], apron, ground)
    driveway.grid([x for x in xs if -10.5 <= x <= -7], apron, ground)
    emit("lawn", "Kikuyu verge and garden", "lawn", lawn)
    emit("drive", "Crossfall to garage threshold", "concrete-path", driveway)

    def street(x):
        return grade(x, 6.2, slope)

    def drop(x):
        return 0.117 * min(1, max(0, (2.25 - abs(x+8.75)) * 2))

    path, kerb, road = _Mesh(), _Mesh(), _Mesh()
    path.grid(xs, [6.2, 6.73], lambda x, z: street(x) - drop(x)*(z-6.2)/0.53)
    # Rolled lip and shallow gutter. The opening opposite the drive is lowered.
    profile = {6.73: 0, 6.76: 0.13, 6.79: 0.91, 6.82: 1}
    kerb.grid(xs, list(profile), lambda x, z: street(x) - drop(x)*(1-profile[z]) - 0.14*profile[z])
    kerb.grid(xs, [6.82, 7.04], lambda x, z: street(x) - 0.14 + 0.07*(z-6.82))
    # Run beyond the portrait camera. Grade away from the crown after mid-road.
    road.grid(xs, [7.04, 11.5, 24, 55],
              lambda x, z: street(x) - 0.1246 + 0.02*(z-7.04) - 0.034*max(0, z-11.5))
    emit("path", "Street paving", "concrete-path", path)
    emit("kerb", "Rebated driveway kerb and gutter", "concrete-kerb", kerb)
    emit("street", "Street surface", "asphalt", road)


def _branch(mesh, a, b, r, tip):
    """Five-sided tapered branch with outward-facing sides and closed ends."""
    x, y, z = (t - s for s, t in zip(a, b))
    length = math.hypot(x, y, z)
    az = math.atan2(z, x)
    u = (-math.sin(az), 0, math.cos(az))
    v = (y*u[2]/length, -math.hypot(x, z)/length, -y*u[0]/length)
    points, faces = [], []
    for p, radius in ((a, r), (b, tip)):
        for i in range(5):
            ang = math.tau * i/5
            points.append(tuple(p[k] + radius*(u[k]*math.cos(ang)+v[k]*math.sin(ang))
                                for k in range(3)))
    for i in range(5):
        j = (i+1) % 5
        faces.extend((i, j, j+5, i, j+5, i+5))
    for i in range(1, 4):
        faces.extend((0, i+1, i, 5, 5+i, 6+i))
    mesh.patch(points, faces)


def _inside_envelope(point):
    """Keep stray leaves off the facade and out of even the deepest shell."""
    x, y, z = point
    return ((abs(x) < 10.04 and -12.04 < z < 0.04 and y < 6.03)
            or (-6.53 < x < -1.84 and 0 <= z < 1.56 and y < 1.4))


def _canopy(meshes, rng, centre, radius, count, tones):
    """Layer pendulous, lanceolate leaves in small overlapping sprays."""
    x, y, z = centre
    # Keep leaf size independent of the overall spread on mature eucalypts.
    blade = min(0.87, radius) if radius > 0.55 else radius * 2.2
    for _ in range(count):
        angle = rng.random()*math.tau
        dist = radius * rng.random()**0.65 * (0.87 + 0.13*math.sin(5*angle))
        cx, cz = x + dist*math.cos(angle), z + dist*math.sin(angle)
        cy = y + radius*rng.uniform(-0.39, 0.45) - 0.24*dist
        tone = rng.choice(tones)
        for i in range(9):
            az = angle + i*2.4 + rng.uniform(-0.25, 0.25)
            dx, dz = math.cos(az), math.sin(az)
            length = blade * rng.uniform(0.08, 0.255)
            rise = length * rng.uniform(-1.3, 0.63)
            width = length * rng.uniform(0.115, 0.21)
            mid = cx + dx*length*0.52, cy + rise*0.36, cz + dz*length*0.52
            mesh = meshes[tone if i % 3 else rng.choice(tones)]
            points = [(cx, cy, cz),
                      (mid[0]-dz*width, mid[1]+width*0.4, mid[2]+dx*width),
                      (cx+dx*length, cy+rise, cz+dz*length),
                      (mid[0]+dz*width, mid[1]-width*0.4, mid[2]-dx*width)]
            if not any(map(_inside_envelope, points)):
                mesh.patch(points, (0, 1, 2, 0, 2, 3))


def _tree(meshes, rng, base, height, radius, sprays, lean=0, shrub=False):
    x, y, z = base
    stems = meshes["bark" if shrub else "gum"]
    tones = ("myrtle", "olive", "sage", "silver") if shrub else ("shadow", "canopy", "canopy", "olive")
    width = height * (0.015 if shrub else 0.014)
    fork = (x + 0.32*lean, y + height*rng.uniform(0.23, 0.39), z+radius*0.09)
    _branch(stems, base, fork, width, width*0.76)
    # Keep the large overhanging crown up above the eaves.
    high = 0.125 if height > 10 else (-0.13 if shrub else 0)
    for i in range(6):
        az = i*2.4 + rng.uniform(-0.24, 0.24)
        dx, dz = radius*math.cos(az), radius*math.sin(az)
        joint = (fork[0]+dx*0.25 + 0.38*lean, y+height*(high+rng.uniform(0.45, 0.6)), fork[2]+dz*0.35)
        _branch(stems, fork, joint, width*0.48, width*0.26)
        for j in (-1, 1):
            tip = (x+dx*0.61 - j*dz*0.26 + lean, y+height*rng.uniform(0.7+high, 1),
                   z+dz*0.55 + j*dx*0.26)
            _branch(stems, joint, tip, width*0.26, width*0.08)
            _canopy(meshes, rng, tip, radius*rng.uniform(0.45, 0.65), sprays, tones)
            if shrub and j == 1:
                _canopy(meshes, rng, joint, radius*0.55, 5, ("fern", "myrtle", "olive"))


def _groundcover(meshes, rng, base, radius):
    """Cluster low native groundcover in overlapping sprays of several hues."""
    x, y, z = base
    tones = rng.choice((("fern", "myrtle", "sage"), ("canopy", "olive", "lime"),
                        ("sage", "silver", "myrtle")))
    for i in range(5):
        az = i*2.4
        r = radius * rng.uniform(0.25, 0.7)
        centre = (x+r*math.cos(az), y+radius-r*0.7, z+r*math.sin(az))
        _canopy(meshes, rng, centre, radius*rng.uniform(0.47, 0.82), 6, tones)


def _tussock(meshes, rng, x, y, z, h, blades, tones):
    for _ in range(blades):
        az = rng.random()*math.tau
        dx, dz = math.cos(az), math.sin(az)
        spread = rng.uniform(0.1, 1.08)
        width = rng.uniform(0.011, 0.024)
        length = h*rng.uniform(0.73, 1.19)
        points = []
        for t in (0, 0.45, 0.78, 1):
            r = length*spread*(0.08 + 0.94*t*t)
            cy = y + length*(t - spread**2 * 1.07*t**3)
            for k in ((0,) if t == 1 else (-1, 1)):
                w = k*width*(1-t*t)
                points.append((x+dx*r+dz*w, cy, z+dz*r-dx*w))
        mesh = meshes[rng.choice(tones)]
        if not any(map(_inside_envelope, points)):
            mesh.patch(points, (0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6))


def _planter_rim(x, z):
    """Signed distance outside the rounded garage planter lip and unit outward XZ normal."""
    if x < -10.12:
        dx, dz = x + 10.12, z - 1.27
        d = math.hypot(dx, dz) or 1e-6
        return d - .45, dx / d, dz / d
    if x > -7.83:
        dx, dz = x + 7.83, z - .87
        d = math.hypot(dx, dz) or 1e-6
        return d - .85, dx / d, dz / d
    return z - 1.72, 0., 1.


def _consume_legacy_planter_rng(rng):
    """Advance rng identically to the previous bed so surrounding trees and verge never move."""
    seed_mix = 0x51A7E2
    for i in range(30):
        seed_mix ^= int(rng.random() * (1 << 30)) + i * 2654435761
        rng.random()
        rng.random()
        for _ in range(92):
            rng.random()
            rng.random()
            rng.random()
            rng.random()
            rng.randrange(5)
    return Random(seed_mix)


def _valid_patch(points, faces):
    """Skip any degenerate triangle after 5-decimal export quantization."""
    q = [tuple(round(c, 5) for c in p) for p in points]
    for t in range(0, len(faces), 3):
        a, b, c = q[faces[t]], q[faces[t + 1]], q[faces[t + 2]]
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        if math.hypot(nx, ny, nz) <= 1e-6:
            return False
    return True


def _planter_grass(meshes, rng, clump_spread=1.0, overhang=1.0, seed_density=1.0):
    """Two soft rounded fountain-grass domes wrapping the curved planter lip with misty plumes."""
    local = _consume_legacy_planter_rng(rng)
    # Two primary coalescing domes plus a slightly recessed misty center bridge so the
    # silhouette forms irregular rounded mounds rather than a flat-topped hedge:
    # (cx, cz, rx, rz, peak_h, drop_scale, outer_n, fill_n, plume_n,
    #  core_tones, body_tones, crown_tones, dome_bias)
    mounds = (
        # Left dome: warm sunlit chartreuse-gold puffball softly kissing the left lip
        (-10.00, 1.32, .56, .38, .55, .14, 330, 215, 115,
         ("myrtle", "olive", "fern", "olive"),
         ("lime", "olive", "gold", "dry", "lime", "sage"),
         ("straw", "gold", "dry", "lime", "silver"), -1),
        # Center saddle: gentle organic dip between domes with airy pale plumes behind
        (-9.14, 1.00, .38, .30, .41, .26, 155, 110, 95,
         ("fern", "myrtle", "olive", "shadow"),
         ("sage", "olive", "silver", "dry", "myrtle"),
         ("straw", "silver", "gold", "dry"), 0),
        # Hero right dome (front-center): lush rounded fountain billowing over the lip
        (-8.20, 1.32, .56, .38, .64, .98, 490, 235, 125,
         ("shadow", "fern", "shadow", "myrtle", "olive"),
         ("olive", "sage", "myrtle", "lime", "silver", "dry"),
         ("straw", "gold", "silver", "dry", "sage"), 1),
        # Hero right dome (curved corner): deeply cascading locks wrapping the R=0.85 return
        (-7.48, 1.06, .48, .40, .59, 1.14, 445, 195, 100,
         ("shadow", "fern", "shadow", "myrtle", "olive"),
         ("olive", "sage", "myrtle", "silver", "lime", "dry"),
         ("straw", "silver", "gold", "dry", "sage"), 2),
    )
    faces_5 = (0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6, 5, 7, 6, 6, 7, 8)
    faces_4 = (0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6)
    plume_faces = (0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6)

    def _emit_blade(bx, bz, dx, dz, reach, apex, drop, width, sway, tone, detailed, spill=False):
        steps = (0., .28, .55, .79, 1.) if detailed else (0., .36, .70, 1.)
        twist = local.uniform(-.35, .35)
        sx, sz = dz, -dx
        points = []
        for t in steps:
            radial = reach * (.05 + .95 * math.sin(t * 1.48))
            px = bx + dx * radial + sx * sway * t * t
            pz = bz + dz * radial + sz * sway * t * t
            # Smooth fountain arch: rises softly to apex then curves naturally down past the rim.
            arch = math.sin(t * (math.pi if spill else math.pi * .88)) * apex
            droop = drop * (t ** (2.0 if spill else 2.40))
            py = .422 + arch - droop
            dist, nx, nz = _planter_rim(px, pz)
            if t > 0. and dist > -.015 and py < .452:
                # Arch fronds generously clear of the curved white lip so morning sun casts
                # distinct narrow diagonal shadows across the plaster face (always z < 1.85).
                clearance = .040 + .082 * t
                if dist < clearance:
                    push = clearance - dist
                    px += nx * push
                    pz += nz * push
            elif t > 0. and dist <= -.015 and py < .435:
                py = .435 + .018 * (1. - t)
            if pz > 1.835:
                excess = pz - 1.835
                pz = 1.835
                px += (1. if dx >= 0 else -1.) * excess * .4
            if px < -10.64:
                px = -10.64
            if px > -6.78:
                px = -6.78
            if py < .08:
                py = .08
            if t == 1.:
                points.append((px, py, pz))
            else:
                taper = math.sin(math.pi * (.14 + .86 * (1. - t))) ** .78
                w = max(.0018, width * taper)
                wy = w * twist
                points.append((px - sx * w, py - wy, min(1.845, pz - sz * w)))
                points.append((px + sx * w, py + wy, min(1.845, pz + sz * w)))
        if any(map(_inside_envelope, points)):
            return
        faces = faces_5 if detailed else faces_4
        if _valid_patch(points, faces):
            meshes[tone].patch(points, faces)

    for cx, cz, rx, rz, peak_h, drop_scale, outer_n, fill_n, plume_n, core_tones, body_tones, crown_tones, bias in mounds:
        lock_count = 18
        locks = [(local.uniform(-.20, .20), local.uniform(-.14, .14)) for _ in range(lock_count)]

        # 1) Outer radiating fountain fronds & cascading rim locks.
        for j in range(outer_n):
            lock_az, lock_sway = locks[j % lock_count]
            # Distribute roots radially inside the mound; radial position drives dome curvature.
            root_ang = local.random() * math.tau
            rad = local.random() ** .55
            bx = cx + math.cos(root_ang) * rx * rad
            bz = cz + math.sin(root_ang) * rz * rad
            dist0, nx0, nz0 = _planter_rim(bx, bz)
            if dist0 > -.06:
                bx -= nx0 * (dist0 + .06)
                bz -= nz0 * (dist0 + .06)
            bz = max(.42, bz)

            # Natural radial fountain lean: blades arch outward from their mound center so
            # each mound rounds smoothly at its shoulders and corners.
            out_ang = math.atan2(bz - cz, bx - cx)
            if bias >= 1 and j % 3 != 0:
                # Favor the street front (+Z) and curved right corner (+X) for cascading drape.
                target_ang = local.uniform(-.15, math.pi * .88)
                angle = out_ang * .42 + target_ang * .58 + lock_az * .55
            elif bias == -1 and j % 3 != 0:
                # Left dome billows softly past the left edge and gently over the front lip.
                target_ang = local.uniform(math.pi * .18, math.pi * 1.16)
                angle = out_ang * .52 + target_ang * .48 + lock_az * .50
            else:
                angle = out_ang + local.uniform(-.65, .65) + lock_az * .40
            dx, dz = math.cos(angle), math.sin(angle)

            # True dome envelope: peaks in the center of each mound, tapers smoothly at shoulders.
            u = min(1., math.hypot((bx - cx) / max(.2, rx), (bz - cz) / max(.2, rz)))
            dome = math.sqrt(max(.22, 1. - .76 * u * u))
            spread = local.random()
            length = peak_h * dome * local.uniform(.82, 1.16)

            dist_edge, _, _ = _planter_rim(bx + dx * .54, bz + dz * .54)
            over_lip = dist_edge > -.02 and (dz > -.22 or bx > -7.95)
            x_curve = max(0., min(1., (bx + 9.20) / 1.75))
            effective_drop = drop_scale * (.45 + .55 * x_curve) * overhang
            if over_lip:
                reach = (.34 + .46 * spread) * clump_spread * (.92 + .28 * x_curve)
                # Deep shaded under-belly pocket vs sunlit mid-body vs wispy outer arch.
                layer = j % 10
                if layer < 4 and effective_drop > .38:
                    # Shaded dark-olive/myrtle underside tucked beneath the sunlit crown.
                    apex = length * (.34 + .26 * (1. - spread))
                    drop = (.14 + .24 * spread) * effective_drop
                    tone = local.choice(core_tones)
                elif layer < 8:
                    # Lush mid fountain fronds sweeping down over the curved lip.
                    apex = length * (.50 + .34 * (1. - spread))
                    drop = (.05 + .29 * spread) * effective_drop * (.70 + .30 * math.sin(j * 1.9))
                    tone = local.choice(body_tones)
                else:
                    # Fine sunlit outer wisps floating gracefully over the cascade.
                    apex = length * (.66 + .30 * (1. - spread))
                    drop = (.03 + .22 * spread) * effective_drop
                    tone = local.choice(crown_tones)
                width = local.uniform(.0042, .0084)
                sway = lock_sway * .48 + .06 * math.sin(j * 2.5)
            else:
                reach = (.20 + .42 * spread) * clump_spread * (.75 + .35 * u)
                apex = length * (.72 + .32 * (1. - spread))
                drop = (.08 + .26 * spread) * length
                if spread > .65:
                    tone = local.choice(core_tones)
                elif spread > .22:
                    tone = local.choice(body_tones)
                else:
                    tone = local.choice(crown_tones)
                width = local.uniform(.0042, .0082)
                sway = lock_sway * .35
            _emit_blade(bx, bz, dx, dz, reach, apex, drop, width, sway, tone, True, spill=over_lip)

        # 2) Inner cushion blades providing velvety dark-green base volume & rounded dome body.
        for j in range(fill_n):
            root_ang = local.random() * math.tau
            rad = local.random() ** .62
            bx = cx + math.cos(root_ang) * rx * .88 * rad
            bz = max(.44, cz + math.sin(root_ang) * rz * .88 * rad)
            dist0, nx0, nz0 = _planter_rim(bx, bz)
            if dist0 > -.10:
                bx -= nx0 * (dist0 + .10)
                bz -= nz0 * (dist0 + .10)
            u = min(1., math.hypot((bx - cx) / max(.2, rx), (bz - cz) / max(.2, rz)))
            dome = math.sqrt(max(.25, 1. - .72 * u * u))
            angle = root_ang + local.uniform(-.75, .75)
            dx, dz = math.cos(angle), math.sin(angle)
            spread = local.random()
            length = peak_h * dome * local.uniform(.70, 1.06)
            reach = (.16 + .34 * spread) * clump_spread
            apex = length * (.70 + .30 * (1. - spread))
            drop = (.08 + .24 * spread) * length
            if spread > .52:
                tone = local.choice(core_tones)
            elif spread > .16:
                tone = local.choice(body_tones)
            else:
                tone = local.choice(crown_tones)
            width = local.uniform(.0045, .0088)
            _emit_blade(bx, bz, dx, dz, reach, apex, drop, width,
                        local.uniform(-.05, .05), tone, False, spill=False)

        # 3) Delicate, slender, gracefully arching wispy plumes forming a misty sunlit dome halo.
        plume_rng = Random(local.randrange(1 << 30))
        n_plumes = round(plume_n * seed_density)
        plume_palette = ("straw", "straw", "straw", "silver", "gold", "dry")
        for j in range(n_plumes):
            lock_az, lock_sway = locks[j % lock_count]
            root_ang = plume_rng.random() * math.tau
            rad = plume_rng.random() ** .62
            bx = cx + math.cos(root_ang) * rx * .84 * rad
            bz = max(.44, cz + math.sin(root_ang) * rz * .76 * rad)
            dist0, nx0, nz0 = _planter_rim(bx, bz)
            if dist0 > -.12:
                bx -= nx0 * (dist0 + .12)
                bz -= nz0 * (dist0 + .12)
            # Follow the mound's rounded dome profile so plumes crown the domes softly.
            u = min(1., math.hypot((bx - cx) / max(.2, rx), (bz - cz) / max(.2, rz)))
            dome = math.sqrt(max(.28, 1. - .70 * u * u))
            out_ang = math.atan2(bz - cz, bx - cx)
            angle = out_ang * .65 + plume_rng.uniform(-.2, math.pi * 1.1) * .35 + lock_az * .4
            dx, dz = math.cos(angle), math.sin(angle)
            sx, sz = dz, -dx
            # Plume emerges cleanly from the upper dome surface and arches delicately outward.
            plume_h = (peak_h + .14) * dome * plume_rng.uniform(.86, 1.18)
            stalk_r = plume_rng.uniform(.05, .24) * clump_spread
            sx0 = bx + dx * stalk_r
            sz0 = min(1.78, bz + dz * stalk_r)
            sy0 = .43 + plume_h * plume_rng.uniform(.56, .78)
            plen = plume_rng.uniform(.16, .30) * (.90 + .16 * clump_spread)
            plift = plume_rng.uniform(.12, .25) * dome
            pdroop = plume_rng.uniform(.10, .24)
            # Slender feathery width (7-14 mm) — soft and misty, never chunky flat strips.
            pw = plume_rng.uniform(.0036, .0070)
            twist = plume_rng.uniform(-.6, .6)
            tone = plume_rng.choice(plume_palette)
            pts = []
            for t in (0., .34, .68, 1.):
                rx_p = max(-10.64, min(-6.80, sx0 + dx * plen * t + sx * lock_sway * .25 * t * t))
                rz_p = min(1.836, sz0 + dz * plen * t + sz * lock_sway * .25 * t * t)
                ry_p = sy0 + plift * math.sin(t * math.pi * .85) - pdroop * (t ** 2.1)
                if t == 1.:
                    pts.append((rx_p, ry_p, rz_p))
                else:
                    # Spindle/feather profile: slender stem swelling softly in middle, needle tip.
                    w = max(.0016, pw * math.sin(math.pi * (.12 + .88 * t)) ** .65)
                    wy = w * twist
                    pts.append((rx_p - sx * w, ry_p - wy, min(1.844, rz_p - sz * w)))
                    pts.append((rx_p + sx * w, ry_p + wy, min(1.844, rz_p + sz * w)))
            if not any(map(_inside_envelope, pts)) and _valid_patch(pts, plume_faces):
                meshes[tone].patch(pts, plume_faces)


def _planting(add, rng, slope, clump_spread=1.0, overhang=1.0, seed_density=1.0):
    meshes = {key[7:]: _Mesh() for key in MATERIALS if key.startswith("garden-")}

    def root(x, z):
        return x, _surface(x, z, slope)-0.025, z

    # Undulating planting beds soften the edge at the base of the facade.
    for a, b, back, width in ((-6.4, -1.95, 1.6, 0.52), (-1.95, 13, 0.03, 1.44)):
        bed = meshes["mulch"]
        count = math.ceil((b-a)*4)
        for i in range(count+1):
            x = a + (b-a)*i/count
            front = back + width * (0.93+0.12*math.sin(x*2.2)+0.05*math.cos(x*4.1))
            n = len(bed.points)
            bed.points.extend((x, _surface(x,z,slope)+0.022, z) for z in (back, front))
            if i:
                bed.faces.extend((n-2, n-1, n, n, n-1, n+1))
            # A low continuous edge with a second, unevenly staggered row.
            _tussock(meshes, rng, *root(x, front-0.05), rng.uniform(0.13, 0.32), 16,
                     ("fern", "myrtle", "sage", "silver"))
            if i % 2 or rng.random() < 0.46:
                z = rng.uniform(back+0.09, front-0.04)
                _tussock(meshes, rng, *root(x,z), rng.uniform(0.28, 0.66), 42,
                         rng.choice((("olive", "sage", "silver"), ("olive", "lime", "dry"))))
            if i % 2 == 0:
                _groundcover(meshes, rng, root(x, front-rng.uniform(0.18, 0.39)),
                             rng.uniform(0.19, 0.38))
    for x in (-1.32, -0.34, 0.41, 1.36, 2.88, 3.74, 4.72, 6.55, 7.3, 8.2, 9.5, 11, 12.5):
        z = rng.uniform(0.54, 0.98)
        h = rng.uniform(0.35, 0.89) if x < 6 else rng.uniform(0.65, 1.72)
        _tree(meshes, rng, root(x,z), h, 0.17+h*0.22, 5, shrub=True)
    _planter_grass(meshes, rng, clump_spread=clump_spread, overhang=overhang, seed_density=seed_density)
    for x, z, height, radius, sprays, lean in (
        (-14.2, 4.8, 12.4, 3.65, 96, 4.4), (-12.6, -1.5, 5.7, 2.83, 54, 0.6),
        (13.5, -1.6, 4.4, 2.54, 42, -0.6), (15, 3.8, 7.6, 2.9, 19, -1.4),
        (-14.8, -8, 7.2, 3.7, 28, 0.7), (-12.7, -11, 5.3, 3.2, 18, 0.5),
        (14.1, -10.2, 3.7, 3.3, 23, 0.22),
        # The off-axis street tree casts broken shade across the foreground.
        (-12.4, 16, 12.3, 3.7, 18, 2.5),
    ):
        _tree(meshes, rng, root(x,z), height, radius, sprays, lean)
    # Discontinuous tips break up the silhouette at the front verge.
    for _ in range(1950):
        x, z = rng.uniform(-6.86, 11.4), rng.uniform(2.12, 6.18)
        y = _surface(x,z,slope)-0.012
        for sign in (-1, 1):
            dx = sign * rng.uniform(0.008, 0.045)
            meshes[rng.choice(("olive", "canopy", "myrtle"))].patch(
                [(x-0.009, y, z), (x+0.009, y, z), (x+dx, y+rng.uniform(0.03, 0.075), z+dx)],
                (0, 1, 2))
    for key, mesh in meshes.items():
        if mesh.faces:
            add("site-"+key, "fixture", "Planting / "+key, mesh.points, mesh.faces, "garden-"+key)


def build_landscape(add, *, slope=0.168, seed=42, garden=True, depth=9,
                    clump_spread=1.0, overhang=1.0, seed_density=1.0):
    """Emit terrain and optional garden in local coordinates with no file I/O."""
    if type(slope) not in (int, float) or not -1 <= slope <= 1:
        raise ValueError("Site crossfall must be a number between -1 and 1")
    if type(seed) is not int or type(garden) is not bool:
        raise ValueError("Use an integer planting seed and boolean garden flag")
    if type(depth) not in (int, float) or not 6 <= depth <= 12:
        raise ValueError("House depth must be between 6 and 12 metres")
    for name, value, low, high in (
        ("clump_spread", clump_spread, 0.6, 1.5),
        ("overhang", overhang, 0.5, 1.5),
        ("seed_density", seed_density, 0.0, 1.5),
    ):
        if type(value) not in (int, float) or not low <= value <= high:
            raise ValueError(f"{name} must be between {low} and {high}")
    _street(add, slope, depth)
    if garden:
        _planting(add, Random(seed), slope, clump_spread=clump_spread,
                  overhang=overhang, seed_density=seed_density)
