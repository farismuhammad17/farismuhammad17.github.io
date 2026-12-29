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

// Each library's fastest result at any size.
function peakRates(results) {
    const best = new Map();
    results.forEach(r => best.set(r.library, Math.max(best.get(r.library) || 0, r.file_mb / r.seconds)));
    return [...best].map(([library, rate]) => ({ library, rate })).sort((a, b) => b.rate - a.rate);
}

function renderStat(results) {
    const grid = document.getElementById("stat-grid");
    const peaks = peakRates(results);
    const fastest = peaks[0].rate;
    const slowest = peaks[peaks.length - 1];

    peaks.forEach(p => {
        const ours = p.library.startsWith("trajet");
        const tone = ours ? "us" : p === slowest ? "last" : "mid";

        const name = document.createElement("span");
        name.className = ours ? "stat-name us" : "stat-name";
        name.textContent = LIBRARY_NAMES[p.library] || p.library;

        const ratio = fastest / p.rate;
        const percent = (p.rate / fastest) * 100;
        const times = p === peaks[0] ? "1" : ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1);

        grid.append(
            name,
            statCell(Math.round(p.rate).toLocaleString("en-US"), "MB/s", percent, tone),
            statCell(`${times}\u00d7`, p === peaks[0] ? "" : "slower", percent, tone),
        );
    });

    requestAnimationFrame(() => requestAnimationFrame(() =>
        grid.querySelectorAll(".stat-bar i").forEach(i => i.style.width = i.dataset.width)));
}

function barCell(percent, text) {
    const td = document.createElement("td");
    const bar = document.createElement("div");
    bar.className = "bar";
    const fill = document.createElement("i");
    fill.style.width = `${percent}%`;
    const label = document.createElement("span");
    label.textContent = text;
    bar.append(fill, label);
    td.append(bar);
    return td;
}

function renderTable(rows) {
    const body = document.getElementById("bench-body");
    const fastest = Math.max(...rows.map(r => r.file_mb / r.seconds));
    const heaviest = Math.max(...rows.map(r => r.peak_mb));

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

            const speed = barCell((rate / fastest) * 75, rate.toFixed(1));
            const memory = barCell((r.peak_mb / heaviest) * 60, `${Math.round(r.peak_mb)} MB`);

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
        renderStat(results);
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
