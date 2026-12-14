/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

(() => {
    const canvas = document.getElementById("molecules");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const ELEMENTS = {
        H: { color: "#ffffff", edge: "#c3cad1", radius: 0.32, covalent: 0.31 },
        C: { color: "#4b545e", edge: "#2c3238", radius: 0.52, covalent: 0.76 },
        N: { color: "#3b73e0", edge: "#2553ab", radius: 0.5,  covalent: 0.71 },
        O: { color: "#e5533d", edge: "#b23a28", radius: 0.5,  covalent: 0.66 },
    };

    const ring = (n, r, el, phase = 0) =>
        Array.from({ length: n }, (_, i) => {
            const a = phase + (i * 2 * Math.PI) / n;
            return [el, r * Math.cos(a), r * Math.sin(a), 0];
        });

    const MOLECULES = [
        [["O", 0, -0.2, 0], ["H", 0.757, 0.386, 0], ["H", -0.757, 0.386, 0]],
        [["C", 0, 0, 0], ["O", 1.16, 0, 0], ["O", -1.16, 0, 0]],
        [["C", 0, 0, 0], ["H", 0.63, 0.63, 0.63], ["H", -0.63, -0.63, 0.63], ["H", -0.63, 0.63, -0.63], ["H", 0.63, -0.63, -0.63]],
        [["N", 0, 0, 0.1], ["H", 0.94, 0, -0.27], ["H", -0.47, 0.81, -0.27], ["H", -0.47, -0.81, -0.27]],
        [...ring(6, 1.39, "C"), ...ring(6, 2.48, "H")],
        [["C", -1.2, -0.4, 0], ["C", 0.2, 0.25, 0], ["O", 1.2, -0.7, 0], ["H", 2.0, -0.2, 0],
         ["H", -1.2, -1.5, 0], ["H", -1.75, 0, 0.88], ["H", -1.75, 0, -0.88],
         ["H", 0.3, 0.9, 0.88], ["H", 0.3, 0.9, -0.88]],
        [["N", 0.55, 0, 0], ["N", -0.55, 0, 0]],
    ];

    const WEIGHTS = [5, 3, 3, 2, 2, 2, 2];

    function build(atoms) {
        const center = [0, 0, 0];
        atoms.forEach(a => { center[0] += a[1]; center[1] += a[2]; center[2] += a[3]; });
        center.forEach((_, i) => center[i] /= atoms.length);

        const list = atoms.map(([el, x, y, z]) => ({ el, p: [x - center[0], y - center[1], z - center[2]] }));
        const bonds = [];
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = list[i], b = list[j];
                const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
                if (d < (ELEMENTS[a.el].covalent + ELEMENTS[b.el].covalent) * 1.25) bonds.push([i, j]);
            }
        }
        return { atoms: list, bonds };
    }

    const SHAPES = MOLECULES.map(build);
    const POOL = WEIGHTS.flatMap((w, i) => Array(w).fill(i));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const rand = (a, b) => a + Math.random() * (b - a);

    let width = 0, height = 0, dpr = 1;
    let items = [];
    let last = 0;
    let frame = 0;

    function rotation(q) {
        const [w, x, y, z] = q;
        return [
            1 - 2 * (y * y + z * z), 2 * (x * y - w * z),     2 * (x * z + w * y),
            2 * (x * y + w * z),     1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
            2 * (x * z - w * y),     2 * (y * z + w * x),     1 - 2 * (x * x + y * y),
        ];
    }

    function spin(q, axis, angle) {
        const s = Math.sin(angle / 2), c = Math.cos(angle / 2);
        const r = [c, axis[0] * s, axis[1] * s, axis[2] * s];
        const out = [
            r[0] * q[0] - r[1] * q[1] - r[2] * q[2] - r[3] * q[3],
            r[0] * q[1] + r[1] * q[0] + r[2] * q[3] - r[3] * q[2],
            r[0] * q[2] - r[1] * q[3] + r[2] * q[0] + r[3] * q[1],
            r[0] * q[3] + r[1] * q[2] - r[2] * q[1] + r[3] * q[0],
        ];
        const n = Math.hypot(...out);
        return out.map(v => v / n);
    }

    function randomAxis() {
        const v = [rand(-1, 1), rand(-1, 1), rand(-1, 1)];
        const n = Math.hypot(...v) || 1;
        return v.map(x => x / n);
    }

    function spawn() {
        const depth = rand(0, 1);
        const angle = rand(0, Math.PI * 2);
        const speed = rand(5, 12) * (0.6 + depth * 0.6);
        return {
            shape: SHAPES[POOL[Math.floor(Math.random() * POOL.length)]],
            x: rand(0, width),
            y: rand(0, height),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            depth,
            scale: 11 + depth * 17,
            alpha: 0.12 + depth * 0.2,
            q: spin([1, 0, 0, 0], randomAxis(), rand(0, Math.PI * 2)),
            axis: randomAxis(),
            omega: rand(0.08, 0.25) * (Math.random() < 0.5 ? -1 : 1),
        };
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const count = Math.max(8, Math.min(26, Math.round((width * height) / 55000)));
        while (items.length < count) items.push(spawn());
        items.length = count;
        items.sort((a, b) => a.depth - b.depth);
    }

    function draw(m) {
        const R = rotation(m.q);
        const s = m.scale;
        const pts = m.shape.atoms.map(a => {
            const [x, y, z] = a.p;
            return {
                el: ELEMENTS[a.el],
                x: m.x + (R[0] * x + R[1] * y + R[2] * z) * s,
                y: m.y + (R[3] * x + R[4] * y + R[5] * z) * s,
                z: R[6] * x + R[7] * y + R[8] * z,
            };
        });

        ctx.globalAlpha = m.alpha;
        ctx.lineCap = "round";
        ctx.lineWidth = Math.max(1.2, s * 0.16);

        for (const [i, j] of m.shape.bonds) {
            const a = pts[i], b = pts[j];
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            ctx.strokeStyle = a.el.edge;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mx, my); ctx.stroke();
            ctx.strokeStyle = b.el.edge;
            ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(b.x, b.y); ctx.stroke();
        }

        pts.sort((a, b) => a.z - b.z);
        for (const p of pts) {
            const r = p.el.radius * s * (1 + p.z * 0.04);
            const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
            g.addColorStop(0, "#ffffff");
            g.addColorStop(0.35, p.el.color);
            g.addColorStop(1, p.el.edge);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function render() {
        ctx.clearRect(0, 0, width, height);
        for (const m of items) draw(m);
        ctx.globalAlpha = 1;
    }

    function step(dt) {
        const pad = 80;
        for (const m of items) {
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            m.q = spin(m.q, m.axis, m.omega * dt);
            if (m.x < -pad) m.x = width + pad;
            else if (m.x > width + pad) m.x = -pad;
            if (m.y < -pad) m.y = height + pad;
            else if (m.y > height + pad) m.y = -pad;
        }
    }

    function loop(now) {
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        step(dt);
        render();
        frame = requestAnimationFrame(loop);
    }

    function start() {
        cancelAnimationFrame(frame);
        if (reduced.matches || document.hidden) {
            render();
            return;
        }
        last = performance.now();
        frame = requestAnimationFrame(loop);
    }

    resize();
    start();

    window.addEventListener("resize", () => { resize(); if (reduced.matches) render(); });
    document.addEventListener("visibilitychange", start);
    reduced.addEventListener("change", start);
})();
