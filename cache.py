from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

DOMAIN = "farismuhd.dev"

def warm_url(url: str) -> None:
    req = Request(
        url,
        headers={
            "User-Agent": "CacheWarmer/1.0",
            "Accept-Encoding": "br, gzip",
        },
    )
    try:
        with urlopen(req, timeout=15) as res:
            res.read()
            status = res.headers.get("cf-cache-status", "UNKNOWN")
            print(f"[{res.status}] [{status}] {url}")
    except Exception as err:
        print(f"[ERR] {url} -> {err}")

def main() -> None:
    found = [
        f"https://{DOMAIN}/",
        f"https://git.{DOMAIN}/",
        f"https://archive.{DOMAIN}/",
        f"https://notes.{DOMAIN}/",
        f"https://farix.{DOMAIN}/",
        f"https://md2.{DOMAIN}/",
    ]

    for page in list(found):
        found.extend([
            f"{page}favicon.ico",
            f"{page}robots.txt",
            f"{page}sitemap.xml",
            f"{page}llms.txt"
        ])

    # Root
    root_assets = Path("root/assets")
    if root_assets.exists():
        for path in root_assets.glob("*.jpg"):
            rel = quote(path.relative_to(root_assets).as_posix())
            found.append(f"https://{DOMAIN}/assets/{rel}")
    root_css = Path("root/css")
    if root_css.exists():
        for path in root_css.glob("*.css"):
            rel = quote(path.relative_to(root_css).as_posix())
            found.append(f"https://{DOMAIN}/css/{rel}")
    root_js = Path("root/js")
    if root_js.exists():
        for path in root_js.glob("*.js"):
            rel = quote(path.relative_to(root_js).as_posix())
            found.append(f"https://{DOMAIN}/js/{rel}")

    # Repositories
    git_projects = Path("git/projects")
    if git_projects.exists():
        for path in git_projects.rglob("*"):
            if ".git" in path.parts:
                continue
            rel = quote(path.relative_to(git_projects).as_posix())
            found.append(f"https://git.{DOMAIN}/repo/{rel}")
    git_css = Path("git/css")
    if git_css.exists():
        for path in git_css.glob("*.css"):
            rel = quote(path.relative_to(git_css).as_posix())
            found.append(f"https://git.{DOMAIN}/css/{rel}")

    # Farix
    farix_css = Path("farix/css")
    if farix_css.exists():
        for path in farix_css.glob("*.css"):
            rel = quote(path.relative_to(farix_css).as_posix())
            found.append(f"https://farix.{DOMAIN}/css/{rel}")
    farix_assets = Path("farix/assets")
    if farix_assets.exists():
        for path in farix_assets.glob("*.jpg"):
            rel = quote(path.relative_to(farix_assets).as_posix())
            found.append(f"https://farix.{DOMAIN}/assets/{rel}")

    # MD2
    md2_css = Path("md2/css")
    if md2_css.exists():
        for path in md2_css.glob("*.css"):
            rel = quote(path.relative_to(md2_css).as_posix())
            found.append(f"https://md2.{DOMAIN}/css/{rel}")
            md2_css = Path("md2/css")
    md2_js = Path("md2/js")
    if md2_js.exists():
        for path in md2_js.glob("*.js"):
            rel = quote(path.relative_to(md2_js).as_posix())
            found.append(f"https://md2.{DOMAIN}/js/{rel}")
    md2_assets = Path("md2/assets")
    if md2_assets.exists():
        for path in md2_assets.glob("*"):
            rel = quote(path.relative_to(md2_assets).as_posix())
            found.append(f"https://md2.{DOMAIN}/assets/{rel}")

    # Archives
    archive_pdfs = Path("archive/pages")
    if archive_pdfs.exists():
        for path in archive_pdfs.glob("*.pdf"):
            rel = quote(path.relative_to(archive_pdfs).as_posix())
            found.append(f"https://archive.{DOMAIN}/{rel}")
    archive_css = Path("archive/css")
    if archive_css.exists():
        for path in archive_css.glob("*.css"):
            rel = quote(path.relative_to(archive_css).as_posix())
            found.append(f"https://archive.{DOMAIN}/css/{rel}")

    # Notes
    notes_css = Path("notes/css")
    if notes_css.exists():
        for path in notes_css.glob("*.css"):
            rel = quote(path.relative_to(notes_css).as_posix())
            found.append(f"https://notes.{DOMAIN}/css/{rel}")
    notes_js = Path("notes/js")
    if notes_js.exists():
        for path in notes_js.glob("*.js"):
            rel = quote(path.relative_to(notes_js).as_posix())
            found.append(f"https://notes.{DOMAIN}/js/{rel}")
    notes_assets = Path("notes/assets")
    if notes_assets.exists():
        for path in notes_assets.glob("*.jpg"):
            rel = quote(path.relative_to(notes_assets).as_posix())
            found.append(f"https://notes.{DOMAIN}/assets/{rel}")
    notes_pages = Path("notes/pages")
    if notes_pages.exists():
        for path in notes_pages.glob("*.html"):
            rel = quote(path.relative_to(notes_pages).with_suffix("").as_posix())
            found.append(f"https://notes.{DOMAIN}/{rel}")

    with ThreadPoolExecutor(max_workers=8) as pool:
        pool.map(warm_url, found)

if __name__ == "__main__":
    main()
