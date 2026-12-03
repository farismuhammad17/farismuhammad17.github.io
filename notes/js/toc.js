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
    const toc = document.querySelector(".toc");
    const paper = document.querySelector(".paper");
    if (!toc || !paper) return;

    const headings = [...paper.querySelectorAll("h2, h3")].filter((h) => !h.closest(".toc"));
    if (!headings.length) {
        toc.remove();
        return;
    }

    const used = new Set();

    function slug(text) {
        const base = text.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";
        let id = base;
        let n = 2;
        while (used.has(id) || document.getElementById(id)) {
            id = base + "-" + n++;
        }
        used.add(id);
        return id;
    }

    const list = document.createElement("ol");
    let lastItem = null;
    let subList = null;

    headings.forEach((h) => {
        if (!h.id) h.id = slug(h.textContent);

        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = "#" + h.id;
        a.textContent = h.textContent;
        li.appendChild(a);

        if (h.tagName === "H3" && lastItem) {
            if (!subList) {
                subList = document.createElement("ol");
                lastItem.appendChild(subList);
            }
            subList.appendChild(li);
        } else {
            list.appendChild(li);
            lastItem = li;
            subList = null;
        }
    });

    toc.appendChild(list);
});
