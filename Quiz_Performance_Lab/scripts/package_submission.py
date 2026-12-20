#!/usr/bin/env python3
"""
QUIZARENA — Clean Submission Packager

Creates QUIZARENA_FINAL/ and QUIZARENA_FINAL_SUBMISSION.zip in the parent starter folder
while pruning node_modules, frontend/dist, __pycache__, *.pyc, .env, credentials,
and temporary logs, and keeping package.json / package-lock.json files intact.
"""

from __future__ import annotations

import os
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARENT = ROOT.parent
STAGE_DIR = PARENT / "QUIZARENA_FINAL"
ZIP_PATH = PARENT / "QUIZARENA_FINAL_SUBMISSION.zip"

INCLUDE_TOP_DIRS = [
    "frontend",
    "database",
    "scripts",
    "load_testing",
    "reports",
    "docs",
]

INCLUDE_TOP_FILES = [
    "server.js",
    "README.md",
    ".env.example",
    ".gitignore",
    "package.json",
    "package-lock.json",
    "RKB_QUIZ_ARENA.png",
    "RKB.png",
    "netlify.toml",
]

EXCLUDE_DIR_NAMES = {"node_modules", "dist", "__pycache__", ".pytest_cache", ".git"}
EXCLUDE_FILE_NAMES = {".env", ".env.local", "test_accounts.json", "Thumbs.db", ".DS_Store"}
EXCLUDE_SUFFIXES = {".pyc", ".pyo", ".log", ".zip", ".tmp"}


def should_skip_file(name: str) -> bool:
    if name in EXCLUDE_FILE_NAMES:
        return True
    if any(name.lower().endswith(sfx) for sfx in EXCLUDE_SUFFIXES):
        return True
    if name.startswith(".env.") and name != ".env.example":
        return True
    return False


def build_package() -> None:
    if STAGE_DIR.exists():
        shutil.rmtree(STAGE_DIR)
    STAGE_DIR.mkdir(parents=True, exist_ok=True)

    copied = 0
    for fname in INCLUDE_TOP_FILES:
        src = ROOT / fname
        if src.exists():
            shutil.copy2(src, STAGE_DIR / fname)
            copied += 1

    for dname in INCLUDE_TOP_DIRS:
        src_dir = ROOT / dname
        if not src_dir.exists():
            continue
        for dirpath, dirnames, filenames in os.walk(src_dir):
            dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIR_NAMES]
            rel_dir = Path(dirpath).relative_to(ROOT)
            dest_dir = STAGE_DIR / rel_dir
            dest_dir.mkdir(parents=True, exist_ok=True)
            for fname in filenames:
                if should_skip_file(fname):
                    continue
                shutil.copy2(Path(dirpath) / fname, dest_dir / fname)
                copied += 1

    if ZIP_PATH.exists():
        ZIP_PATH.unlink()

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for item in sorted(STAGE_DIR.rglob("*")):
            if item.is_file():
                arcname = Path("QUIZARENA_FINAL") / item.relative_to(STAGE_DIR)
                zf.write(item, arcname)

    size_mb = ZIP_PATH.stat().st_size / (1024 * 1024)
    print(f"Staged {copied} files into {STAGE_DIR}")
    print(f"Created {ZIP_PATH} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    build_package()
