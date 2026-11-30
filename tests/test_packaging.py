import shutil
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile


def test_wheel_contains_application_packages(tmp_path):
    root = Path(__file__).resolve().parents[1]
    source = tmp_path / "source"
    source.mkdir()
    shutil.copy(root / "pyproject.toml", source)
    for package in ("api", "core", "models", "frontend"):
        shutil.copytree(root / package, source / package)

    wheels = tmp_path / "wheels"
    subprocess.run(
        [sys.executable, "-m", "pip", "wheel", "--no-deps", "--wheel-dir", str(wheels), str(source)],
        check=True,
    )
    wheel = next(wheels.glob("*.whl"))
    with ZipFile(wheel) as archive:
        contents = set(archive.namelist())
    for package in ("api", "core", "models", "frontend"):
        for module in (root / package).glob("*.py"):
            assert f"{package}/{module.name}" in contents
    assert not any(name.startswith("tests/") for name in contents)
