"""Build a Chrome ZIP locally using only the Python standard library."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "extension"
DIST = ROOT / "dist"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sources():
    manifest = read(APP / "manifest.json")
    version = manifest["version"]
    if version != read(ROOT / "package.json")["version"]:
        raise ValueError("Version mismatch")
    assets = read(ROOT / "scripts/assets.json")
    for name, expected in assets.items():
        data = (APP / "local" / name).read_bytes()
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f"Asset checksum mismatch: {name}")

    files = [ROOT / name for name in ("LICENSE", "THIRD_PARTY_NOTICES.md")]
    files += list((ROOT / "docs").glob("*.md"))
    files.append(ROOT / "docs" / "instagram-filters.txt")
    files.append(ROOT / "docs" / "weibo-blocklist.txt")
    files += list((ROOT / "docs/images").glob("*.png"))
    files += list(ROOT.glob("README*.md")) + [ROOT / "CONTRIBUTING.md"]
    files += [p for p in APP.iterdir() if p.is_file() and p.suffix in
              {".js", ".mjs", ".html", ".css", ".json"}]
    files += list((APP / "_locales").glob("*/messages.json"))
    files += [p for p in (APP / "icons").iterdir() if p.suffix in {".svg", ".png"}]
    files += [APP / "local" / name for name in
              [*assets, "tokenizer.mjs", "NOTICE.txt", "Apache-2.0.txt",
               "ORT-License.txt", "ORT-Notices.txt"]]

    for path in files:
        if path.is_symlink() or not path.is_file():
            raise ValueError(path)
    return version, sorted(files)


def build():
    version, files = sources()
    DIST.mkdir(exist_ok=True)
    target = DIST / f"FeedSieve-{version}-chrome.zip"
    with ZipFile(target, "w") as archive:
        for path in files:
            entry = ZipInfo(path.relative_to(ROOT).as_posix())
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED)
    with ZipFile(target) as archive:
        if archive.testzip() or "extension/manifest.json" not in archive.namelist():
            raise ValueError("Invalid Chrome ZIP")
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    target.with_suffix(".zip.sha256").write_bytes(f"{digest}  {target.name}\n".encode())
    print(target.name, digest)


if __name__ == "__main__":
    build()
