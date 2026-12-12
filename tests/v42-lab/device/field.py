"""Optional numeric QA. No external host, downloads, files uploaded or ADB commands."""
import argparse
import hashlib
import importlib.util
from pathlib import Path
import shutil
import tempfile
import webbrowser

HERE = Path(__file__).resolve().parent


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
    if "SVECHA Original V4.2" not in html:
        raise SystemExit("Expected a V4.2 candidate")
    spec = importlib.util.spec_from_file_location("portable", root / "PORTABLE_SERVER.py")
    server = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(server)
    with tempfile.TemporaryDirectory(prefix="svecha-field-") as tmp:
        shutil.copytree(source, tmp, dirs_exist_ok=True)
        shutil.copyfile(HERE / "field.js", Path(tmp) / "field.js")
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
