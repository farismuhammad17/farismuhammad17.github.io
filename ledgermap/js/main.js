/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

function detectOS() {
    const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    const agent = navigator.userAgent || "";
    const text = (platform + " " + agent).toLowerCase();

    if (/iphone|ipad|ipod|android/.test(text)) return null;
    if (text.includes("win")) return "windows";
    if (text.includes("mac")) return "mac";
    if (text.includes("linux") || text.includes("x11")) return "linux";
    return null;
}

const os = detectOS();
if (os) {
    const card = document.querySelector(`.platform[data-os="${os}"]`);
    if (card) card.classList.add("is-yours");
}

const LATEST_RELEASE = "https://api.github.com/repos/farismuhammad17/LedgerMap/releases/latest";

const ASSET_PATTERNS = {
    windows: /Setup.*\.exe$/i,
    mac: /\.dmg$/i,
    linux: /\.AppImage$/i,
};

function formatSize(bytes) {
    return Math.round(bytes / 1048576) + " MB";
}

async function loadLatestRelease() {
    try {
        const res = await fetch(LATEST_RELEASE, { headers: { Accept: "application/vnd.github+json" } });
        if (!res.ok) return;

        const release = await res.json();
        const version = String(release.tag_name || "").replace(/^v/, "");
        const assets = release.assets || [];

        if (version) {
            document.querySelectorAll("[data-version]").forEach((el) => {
                el.textContent = version;
            });
        }

        for (const [platform, pattern] of Object.entries(ASSET_PATTERNS)) {
            const asset = assets.find((a) => pattern.test(a.name));
            const card = document.querySelector(`.platform[data-os="${platform}"]`);
            if (!asset || !card) continue;

            card.querySelector(".btn").href = asset.browser_download_url;
            const size = card.querySelector("[data-size]");
            if (size) size.textContent = formatSize(asset.size);
        }
    } catch (err) {
        return;
    }
}

loadLatestRelease();
