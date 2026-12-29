/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

const BENCHMARK_URL = "https://raw.githubusercontent.com/farismuhammad17/trajet/main/benchmark/results/benchmark.json";
const DEFAULT_SIZE = "1gb";

const LIBRARY_NAMES = {
    "trajet": "trajet",
    "trajet-1": "trajet, 1 thread",
    "mdanalysis": "MDAnalysis",
    "ase": "ASE",
    "ovito": "OVITO",
    "mdapy": "mdapy",
};

function setupInstall() {
    const cmd = document.getElementById("install-cmd");
    const copy = document.getElementById("copy");
    const tabs = document.querySelectorAll(".install-tabs button");

    tabs.forEach(tab => tab.addEventListener("click", () => {
        tabs.forEach(t => t.classList.toggle("active", t === tab));
        cmd.textContent = tab.dataset.cmd;
    }));

    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(cmd.textContent);
            copy.textContent = "Copied";
        } catch {
            copy.textContent = "Failed";
        }
        setTimeout(() => copy.textContent = "Copy", 1500);
    });
}

function sizeLabel(size) {
    return size.replace(/^(\d+)(mb|gb)$/i, (_, n, unit) => `${n} ${unit.toUpperCase()}`);
}

function fixed(value, digits) {
    return value >= 100 ? Math.round(value).toString() : value.toFixed(digits);
}

function statCell(value, unit, percent, tone) {
    const cell = document.createElement("div");
    cell.className = "stat-cell";
    const label = document.createElement("span");
    const number = document.createElement("b");
    number.textContent = value;
    label.append(number, ` ${unit}`);
    const bar = document.createElement("div");
    bar.className = "stat-bar";
    const fill = document.createElement("i");
    fill.className = tone;
    fill.dataset.width = `${percent}%`;
    bar.append(fill);
    cell.append(label, bar);
    return cell;
}

function renderStat(rows, size) {
    const grid = document.getElementById("stat-grid");
    const sorted = rows.slice().sort((a, b) => a.seconds - b.seconds);
    const fastest = Math.max(...sorted.map(r => r.file_mb / r.seconds));
    const heaviest = Math.max(...sorted.map(r => r.peak_mb));
    const others = sorted.filter(r => !r.library.startsWith("trajet"));
    const slowest = others[others.length - 1];

    document.getElementById("stat-size").textContent = sizeLabel(size);

    sorted.forEach(r => {
        const ours = r.library.startsWith("trajet");
        const tone = ours ? "us" : r === slowest ? "last" : "mid";
        const rate = r.file_mb / r.seconds;

        const name = document.createElement("span");
        name.className = ours ? "stat-name us" : "stat-name";
        name.textContent = LIBRARY_NAMES[r.library] || r.library;

        grid.append(
            name,
            statCell(Math.round(rate), "MB/s", (rate / fastest) * 100, tone),
            statCell(Math.round(r.peak_mb), "MB", (r.peak_mb / heaviest) * 100, tone),
        );
    });

    requestAnimationFrame(() => requestAnimationFrame(() =>
        grid.querySelectorAll(".stat-bar i").forEach(i => i.style.width = i.dataset.width)));
}

function renderTable(rows) {
    const body = document.getElementById("bench-body");
    const fastest = Math.max(...rows.map(r => r.file_mb / r.seconds));

    body.replaceChildren(...rows
        .slice()
        .sort((a, b) => a.seconds - b.seconds)
        .map(r => {
            const rate = r.file_mb / r.seconds;
            const tr = document.createElement("tr");
            if (r.library.startsWith("trajet")) tr.className = "ours";

            const name = document.createElement("td");
            name.textContent = LIBRARY_NAMES[r.library] || r.library;

            const time = document.createElement("td");
            time.className = "num";
            time.textContent = r.seconds.toFixed(3);

            const speed = document.createElement("td");
            const bar = document.createElement("div");
            bar.className = "bar";
            const fill = document.createElement("i");
            fill.style.width = `${(rate / fastest) * 75}%`;
            const label = document.createElement("span");
            label.textContent = rate.toFixed(1);
            bar.append(fill, label);
            speed.append(bar);

            const memory = document.createElement("td");
            memory.className = "num";
            memory.textContent = `${Math.round(r.peak_mb)} MB`;

            tr.append(name, time, speed, memory);
            return tr;
        }));
}

function renderMeta(meta) {
    if (!meta) return;
    const parts = [];
    if (meta.cpu) parts.push(`${meta.cpu}${meta.cores ? `, ${meta.cores} cores` : ""}`);
    if (meta.python) parts.push(`Python ${meta.python}`);
    if (meta.rounds) parts.push(`median of ${meta.rounds} runs`);
    if (meta.cache) parts.push(`${meta.cache} page cache`);
    document.getElementById("bench-meta").textContent = parts.join(" · ");
}

async function loadBenchmark() {
    const body = document.getElementById("bench-body");

    try {
        const res = await fetch(BENCHMARK_URL);
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();

        const results = (data.results || []).filter(r => r.status === "ok" && r.seconds > 0);
        const bySize = new Map();
        results.forEach(r => {
            if (!bySize.has(r.size)) bySize.set(r.size, []);
            bySize.get(r.size).push(r);
        });

        const sizes = [...bySize.keys()].sort((a, b) => bySize.get(a)[0].file_mb - bySize.get(b)[0].file_mb);
        if (!sizes.length) throw new Error("empty");

        const initial = sizes.find(s => s.toLowerCase() === DEFAULT_SIZE) ?? sizes[sizes.length - 1];
        renderStat(bySize.get(initial), initial);
        renderMeta(data.meta);

        const buttons = document.getElementById("sizes");
        const select = size => {
            buttons.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.size === size));
            renderTable(bySize.get(size));
        };

        buttons.replaceChildren(...sizes.map(size => {
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.size = size;
            b.textContent = sizeLabel(size);
            b.addEventListener("click", () => select(size));
            return b;
        }));

        select(initial);
    } catch {
        document.querySelector(".stat-card").hidden = true;
        body.innerHTML = '<tr><td colspan="4" class="loading">Could not load the results. They are in the <a href="https://github.com/farismuhammad17/trajet/tree/main/benchmark/results">repository</a>.</td></tr>';
    }
}

setupInstall();
loadBenchmark();
