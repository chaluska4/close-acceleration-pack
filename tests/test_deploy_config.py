"""
Deployment configuration for the report API on Vercel: the dependency pins,
the Python entrypoint, the function settings, the approved rate limits and the
runtime environment switches. Reads files only; deploys nothing.
"""

import json
import os
import re
import subprocess
import sys
import unittest
from importlib import metadata
from pathlib import Path

from packaging.requirements import Requirement

ROOT = Path(__file__).resolve().parents[1]


def pins(path):
    out = []
    for line in (ROOT / path).read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and not line.startswith("-r"):
            out.append(line)
    return out


def pyproject_dependencies():
    text = (ROOT / "pyproject.toml").read_text()
    block = re.search(r"^dependencies = \[(.*?)^\]", text, re.S | re.M).group(1)
    return [m.group(2) for m in re.finditer(r"""^\s*(["'])(.+?)\1,\s*$""", block, re.M)]


class TestDependencies(unittest.TestCase):
    def test_every_requirement_is_pinned_exactly(self):
        for path in ("requirements.txt", "requirements-api.txt"):
            for line in pins(path):
                req = Requirement(line)
                spec = list(req.specifier)
                self.assertEqual(len(spec), 1, line)
                self.assertEqual(spec[0].operator, "==", line)

    def test_pyproject_repeats_requirements_txt_exactly(self):
        # Vercel documents both files but not which wins when both exist, so
        # they must resolve to the same set.
        self.assertEqual(pyproject_dependencies(), pins("requirements.txt"))

    def test_api_requirements_build_on_the_runtime_set(self):
        text = (ROOT / "requirements-api.txt").read_text()
        self.assertIn("-r requirements.txt", text)
        runtime = {Requirement(p).name.lower() for p in pins("requirements.txt")}
        self.assertTrue(runtime.isdisjoint({Requirement(p).name.lower() for p in pins("requirements-api.txt")}))
        for needed in ("fastapi", "python-multipart", "defusedxml", "pandas", "openpyxl", "matplotlib", "numpy"):
            self.assertIn(needed, runtime)

    def test_installed_versions_match_the_pins(self):
        for line in pins("requirements.txt") + pins("requirements-api.txt"):
            req = Requirement(line)
            if req.marker is not None and not req.marker.evaluate():
                continue
            self.assertEqual(metadata.version(req.name), str(next(iter(req.specifier)).version), req.name)


class TestVercelConfig(unittest.TestCase):
    def setUp(self):
        self.config = json.loads((ROOT / "vercel.json").read_text())

    def test_python_version_is_a_supported_vercel_runtime(self):
        text = (ROOT / "pyproject.toml").read_text()
        self.assertIn('requires-python = ">=3.12,<3.13"', text)

    def test_entrypoint_is_the_fastapi_app(self):
        text = (ROOT / "pyproject.toml").read_text()
        self.assertIn('entrypoint = "app.main:app"', text)
        from fastapi import FastAPI
        from app import main
        self.assertIsInstance(main.app, FastAPI)

    def test_function_settings_fit_the_hobby_plan(self):
        functions = self.config["functions"]
        self.assertEqual(list(functions), ["app/main.py"])
        self.assertTrue((ROOT / "app/main.py").is_file())
        fn = functions["app/main.py"]
        self.assertLessEqual(fn["maxDuration"], 300)      # Hobby maximum
        # The browser gives up after 60 s and the engine after 45 s.
        self.assertGreater(fn["maxDuration"], 45)
        self.assertNotIn("memory", fn)                   # fixed at 2 GB on Hobby

    def test_bundle_keeps_the_engine_and_drops_everything_else(self):
        pattern = self.config["functions"]["app/main.py"]["excludeFiles"]
        excluded = [p.split("/")[0] for p in pattern.strip("{}").split(",")]
        for keep in ("app", "close_pack"):
            self.assertNotIn(keep, excluded)
        for drop in ("frontend", "video-production", "tests", "docs", "data", ".venv"):
            self.assertIn(drop, excluded)

    def test_no_secrets_or_environment_values_in_config(self):
        self.assertNotIn("env", self.config)
        self.assertNotIn("build", self.config)


class TestRuntimeSwitches(unittest.TestCase):
    """Import the API in a clean interpreter, as a fresh instance would."""

    def run_api(self, extra_env):
        env = {k: v for k, v in os.environ.items() if not k.startswith(("CLOSE_PACK_", "VERCEL", "MPLCONFIGDIR"))}
        env.update(extra_env)
        code = ("import json, os; from app import main as m; print(json.dumps({'vercel': m.ON_VERCEL, "
                "'minute': m.RATE_PER_MINUTE, 'hour': m.RATE_PER_HOUR, 'concurrent': m.MAX_CONCURRENT, "
                "'timeout': m.TIMEOUT_SECONDS, 'mpl': os.environ.get('MPLCONFIGDIR')}))")
        out = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True, text=True, check=True)
        return json.loads(out.stdout.strip().splitlines()[-1])

    def test_approved_defaults(self):
        r = self.run_api({})
        self.assertEqual((r["minute"], r["hour"], r["concurrent"], r["timeout"]), (10, 120, 2, 45))
        self.assertFalse(r["vercel"])
        self.assertIsNone(r["mpl"])

    def test_on_vercel_matplotlib_cache_goes_to_the_temp_directory(self):
        r = self.run_api({"VERCEL": "1"})
        self.assertTrue(r["vercel"])
        self.assertTrue(r["mpl"].endswith("matplotlib"))
        import tempfile
        self.assertTrue(r["mpl"].startswith(tempfile.gettempdir()))


if __name__ == "__main__":
    unittest.main()
