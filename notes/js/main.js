/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

window.addEventListener("load", () => {
    const root = document.documentElement;
    const btn = document.getElementById("theme-toggle");
    const systemLight = window.matchMedia("(prefers-color-scheme: light)");

    function current() {
        return root.getAttribute("data-theme") || (systemLight.matches ? "light" : "dark");
    }

    if (btn) {
        btn.addEventListener("click", () => {
            root.setAttribute("data-theme", current() === "light" ? "dark" : "light");
        });
    }

    function snapToLines() {
        const paper = document.querySelector(".paper");
        if (!paper) return;
        const line = parseFloat(getComputedStyle(paper).getPropertyValue("--line")) || 32;

        paper.querySelectorAll("figure, .sticky, .row, pre, table, .paper > img, .note > img")
            .forEach((el) => {
                if (el.parentElement.classList.contains("row")) return;
                el.style.marginBottom = "";
                const h = el.offsetHeight;
                const extra = Math.ceil(h / line) * line - h;
                el.style.marginBottom = (line + extra) + "px";
            });
    }

    snapToLines();
    if (document.fonts) document.fonts.ready.then(snapToLines);

    let t;
    window.addEventListener("resize", () => {
        clearTimeout(t);
        t = setTimeout(snapToLines, 150);
    });
});
