"""
Build script to create an .ankiaddon file for distribution.

The .ankiaddon file is a ZIP archive containing the add-on source.
Excludes tests, tools, docs, venv, and __pycache__.
"""

import os
import zipfile
from pathlib import Path

INCLUDE = [
    "__init__.py",
    "config.json",
    "config.md",
    "src",
]

EXCLUDE_PATTERNS = [
    "__pycache__",
    ".pyc",
    ".pyo",
]

OUTPUT_FILENAME = "flashcard-tools.ankiaddon"


def should_exclude(path: str) -> bool:
    for pattern in EXCLUDE_PATTERNS:
        if pattern in path:
            return True
    return False


def build_package() -> None:
    project_root = Path(__file__).parent.parent
    dist_dir = project_root / "dist"
    dist_dir.mkdir(exist_ok=True)
    output_path = dist_dir / OUTPUT_FILENAME

    if output_path.exists():
        output_path.unlink()

    count = 0
    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for include in INCLUDE:
            full_path = project_root / include
            if full_path.is_file():
                if not should_exclude(str(full_path)):
                    zf.write(full_path, include)
                    print(f"  Added: {include}")
                    count += 1
            elif full_path.is_dir():
                for root, dirs, files in os.walk(full_path):
                    dirs[:] = [d for d in dirs if d != "__pycache__"]
                    for file in files:
                        file_path = Path(root) / file
                        if should_exclude(str(file_path)):
                            continue
                        arcname = str(
                            file_path.relative_to(project_root)
                        )
                        zf.write(file_path, arcname)
                        print(f"  Added: {arcname}")
                        count += 1

    size = output_path.stat().st_size
    print(f"\nPackage created: {output_path}")
    print(f"Files: {count}, Size: {size:,} bytes")


if __name__ == "__main__":
    build_package()
