"""Unit checks for the native renderer and simulation without optional Python packages."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts" / "phase-6"


def load(script):
    spec = importlib.util.spec_from_file_location(script, SCRIPTS / f"{script}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class NativeRenderTests(unittest.TestCase):
    def test_caption_controls_are_neutralized(self):
        with tempfile.TemporaryDirectory() as directory:
            captions = Path(directory) / "caption.srt"
            captions.write_text("4\n00:00:02,000 --> 00:00:03,000\n<b>Fuzz</b> {test}\\n")
            self.assertEqual(renderer.captions_bytes(captions),
                             "1\n00:00:02,000 --> 00:00:03,000\nFuzz (test)／n\n")

    def test_caption_clock_and_range_are_validated(self):
        with tempfile.TemporaryDirectory() as directory:
            captions = Path(directory) / "caption.srt"
            for timing in ("00:00:99,000 --> 00:00:59,000", "00:00:05,000 --> 00:00:03,000"):
                with self.subTest(timing=timing):
                    captions.write_text(f"1\n{timing}\nFuzz")
                    with self.assertRaises(ValueError):
                        renderer.captions_bytes(captions)

    def test_dimensions_preserve_requested_orientation(self):
        self.assertEqual(renderer.dimensions(480, "16:9"), (854, 480))
        self.assertEqual(renderer.dimensions(720, "9:16"), (720, 1280))
        self.assertEqual(renderer.dimensions(1080, "1:1"), (1080, 1080))

    def test_failed_monitor_output_cannot_be_a_baseline(self):
        with tempfile.TemporaryDirectory() as directory:
            report = Path(directory) / "report.json"
            report.write_text('{"exitCode":1,"disk":{"outputBytes":1}}')
            with self.assertRaises(ValueError):
                simulation.baseline(report, 24)


renderer = load("long-music")
simulation = load("simulate")

if __name__ == "__main__":
    unittest.main()
