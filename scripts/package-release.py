"""Package the verified Pages files without rebuilding or altering their bytes."""
import argparse
import base64
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path
import re
from time import sleep
from urllib.error import URLError
from urllib.parse import unquote, urlparse
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DOCS = ("APP_SPEC.md", "CHANGELOG.md", "CONTRIBUTING.md", "LICENSE", "README-FIRST.txt",
        "README.ja.md", "README.md", "THIRD_PARTY_NOTICES.md", "VERIFY_OFFLINE.md",
        "app.config.json", "dependencies.json")
BUILDS = ("dist/index.html", "dist/index.self-extract.html", "dist/dependency-manifest.json",
          "dist/self-extract-manifest.json", "dist/build-size-report.json")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def package(root=ROOT, pages=None):
    cfg = json.loads((root / "app.config.json").read_bytes())
    version = cfg["version"]
    if not re.fullmatch(r"(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}", version):
        raise ValueError("Stable semantic version required")
    if json.loads((root / "package.json").read_bytes())["version"] != version:
        raise ValueError("Package and application versions differ")
    prefix = f"htmlapps-data-pipeline-builder-v{version}"
    files = {key: (root / key).read_bytes() for key in DOCS + BUILDS}
    for screenshot in sorted((root / "assets").glob("screenshot*.png")):
        files["assets/" + screenshot.name] = screenshot.read_bytes()
    if "assets/screenshot.png" not in files:
        raise ValueError("README screenshot missing")
    plain, wrapper = (files[key] for key in BUILDS[:2])
    dep = json.loads(files[BUILDS[2]])
    manifest = json.loads(files[BUILDS[3]])
    if dep["app"]["version"] != version or dep["app"]["slug"] != cfg["slug"]:
        raise ValueError("Packaged app version/slug mismatch")
    if (f'"version":"{version}"'.encode() not in plain or
            dep["generatedAtUtc"].encode() not in plain):
        raise ValueError("Readable build does not identify this version/timestamp")
    for key, data in (("source", plain), ("output", wrapper)):
        if manifest[key]["bytes"] != len(data) or manifest[key]["sha256"] != sha(data):
            raise ValueError(f"Standalone/manifest mismatch: {key}")
    payload = re.search(rb'id="self-extract-payload"[^>]*>([^<]+)</script>', wrapper)
    if not payload or gzip.decompress(base64.b64decode(payload[1].strip(), validate=True)) != plain:
        raise ValueError("Wrapped HTML does not exactly restore the readable HTML")
    if pages:
        # A successful deployment may briefly be served from an older cache.
        if urlparse(pages).scheme != "https":
            raise ValueError("HTTPS Pages URL required")
        for path, expected in zip(("index.html", "index.self-extract.html"), (plain, wrapper)):
            url = pages.rstrip("/") + "/" + path + "?release=" + sha(expected)[:16]
            for attempt in range(8):
                try:
                    with urlopen(url, timeout=20) as res:
                        if res.read(len(expected) + 1) == expected:
                            break
                except (URLError, TimeoutError):
                    pass
                if attempt == 7:
                    raise ValueError("Published Pages differs from the verified build: " + path)
                sleep(5)
    out = root / "release-out"
    out.mkdir(exist_ok=True)
    (out / f"{prefix}.html").write_bytes(plain)
    (out / f"{prefix}.self-extract.html").write_bytes(wrapper)
    stamp = datetime.fromisoformat(dep["generatedAtUtc"].replace("Z", "+00:00"))
    if stamp.utcoffset() != timezone.utc.utcoffset(stamp):
        raise ValueError("UTC build timestamp required")
    archive = out / (prefix + ".zip")
    with ZipFile(archive, "w") as z:
        for name, data in sorted(files.items()):
            info = ZipInfo(name, stamp.utctimetuple()[:6])
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(archive) as z:
        # Check the links a recipient can actually open after extracting the ZIP.
        # External links and same-document anchors need no archive entry.
        entries = set(z.namelist())
        for readme in ("README.md", "README.ja.md"):
            for link in re.findall(r"\]\(([^\s)]+)\)", z.read(readme).decode("utf-8")):
                target = urlparse(link)
                if target.scheme or target.netloc or not target.path:
                    continue
                path = unquote(target.path).removeprefix("./")
                if path not in entries:
                    raise ValueError(f"Missing offline link target in {readme}: {link}")
        if sorted(z.namelist()) != sorted(files) or any(z.read(k) != v for k, v in files.items()):
            raise ValueError("ZIP verification failed")
    assets = [out / (prefix + suffix) for suffix in (".html", ".self-extract.html", ".zip")]
    (out / "SHA256SUMS.txt").write_bytes("".join(
        f"{sha(a.read_bytes())}  {a.name}\n" for a in assets).encode("ascii"))
    print(f"Verified four release assets for v{version} ({len(files)} ZIP entries)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-pages", metavar="HTTPS_URL")
    package(pages=parser.parse_args().verify_pages)
