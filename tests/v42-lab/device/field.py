"""Optional numeric QA. No external host, downloads, files uploaded or ADB commands."""
import argparse
import hashlib
import importlib.util
from pathlib import Path
import shutil
import subprocess
import json
import tempfile
import webbrowser

HERE = Path(__file__).resolve().parent


def build_info(root, source):
    # Report the checkout and actual served bytes separately. Never label a
    # locally modified tree or an unpacked archive as a verified Git revision.
    digest = hashlib.sha256()
    for path in sorted((f for f in source.rglob("*") if f.is_file()), key=lambda f: f.relative_to(source).as_posix()):
        digest.update(path.relative_to(source).as_posix().encode("utf-8") + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    revision = None
    try:
        if (root / ".git").exists() and not subprocess.check_output(
                ["git", "status", "--porcelain", "--untracked-files=normal"], cwd=root):
            revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
    except (OSError, subprocess.CalledProcessError):
        pass
    return {"checkout": revision, "distSha256": digest.hexdigest()}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path, help="Extracted package or repository root with dist/")
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    root = args.root.resolve()
    manifest = root / "SHA256SUMS.txt"
    if manifest.is_file():
        for row in manifest.read_text(encoding="utf8").splitlines():
            expected, name = row.split("  ", 1)
            if hashlib.sha256((root / name).read_bytes()).hexdigest() != expected:
                raise SystemExit("Checksum failure: " + name)
        print("Verified SHA256SUMS.txt")
    source = root / "dist"
    html = (source / "index.html").read_text(encoding="utf8")
    if "SVECHA Original V4.5" not in html:
        raise SystemExit("Expected a V4.5 candidate")
    spec = importlib.util.spec_from_file_location("portable", root / "PORTABLE_SERVER.py")
    server = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(server)
    with tempfile.TemporaryDirectory(prefix="svecha-field-") as tmp:
        shutil.copytree(source, tmp, dirs_exist_ok=True)
        config = "const fieldBuild = " + json.dumps(build_info(root, source)) + ";\n"
        # Share the exact production mask in source checkouts. Old portable kits
        # without source report unavailable visibility, never zero losses.
        helper = root / "src/core/arm-visibility.js"
        mask = helper.read_text(encoding="utf8") if helper.exists() else ""
        if mask and mask.count("export function armMask(") != 1:
            raise SystemExit("Missing visibility diagnostic")
        config += mask.replace("export function armMask(", "function armMask(") or "const armMask = () => null;\n"
        script = config + (HERE / "field.js").read_text(encoding="utf8")
        (Path(tmp) / "field.js").write_text(script, encoding="utf8")
        (Path(tmp) / "index.html").write_text(html.replace("<head>", '<head><script src="/field.js"></script>', 1),encoding="utf8")
        handler = server.functools.partial(server.TrainingHandler, directory=tmp)
        with server.ReusableTCPServer(("127.0.0.1", 4182), handler) as httpd:
            url = "http://127.0.0.1:4182/?lang=ru"
            print("SVECHA local QA only. Open", url, flush=True)
            if args.open:
                webbrowser.open(url)
            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
