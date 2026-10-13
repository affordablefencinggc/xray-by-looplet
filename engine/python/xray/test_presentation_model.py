import copy
import unittest

from xray.presentation_model import MODEL_SCHEMA, build_presentation_model


class PresentationModelTests(unittest.TestCase):
    def setUp(self):
        self.takeoff = {
            "engine": {"name": "xray-by-looplet", "version": "0.1.0"},
            "document": {"path": "fixture.dxf", "sha256": "a" * 64,
                         "units": {"resolved": "mm"}},
            "symbols": [{"id": "member-1", "blockName": "COLUMN",
                         "trade": "structural", "layer": "COLUMNS",
                         "x": 1000.0, "y": 2000.0, "path": ["member-1"],
                         "attribs": {"mark": "C1"}}],
        }

    def test_models_each_source_symbol_and_keeps_provenance(self):
        model = build_presentation_model(self.takeoff, heights={"COLUMN": 3000})
        self.assertEqual(model["schema"], MODEL_SCHEMA)
        self.assertTrue(model["presentationOnly"])
        self.assertEqual(model["heightBasis"], "given")
        self.assertTrue(model["roundtrip"]["ok"])
        self.assertEqual(model["objects"][0]["nodeId"], "member-1")
        self.assertEqual(model["objects"][0]["source"]["layer"], "COLUMNS")
        self.assertEqual(model["objects"][0]["source"]["attributes"]["mark"], "C1")

    def test_assumed_heights_are_explicit_and_never_change_input(self):
        before = copy.deepcopy(self.takeoff)
        model = build_presentation_model(self.takeoff)
        self.assertEqual(model["heightBasis"], "assumed")
        self.assertEqual(model["objects"][0]["heightTier"], "needs-human")
        self.assertEqual(self.takeoff, before)

    def test_no_symbols_means_no_fabricated_objects(self):
        takeoff = {**self.takeoff, "symbols": []}
        model = build_presentation_model(takeoff)
        self.assertEqual(model["objects"], [])
        self.assertEqual(model["byType"], {})
        self.assertTrue(model["roundtrip"]["ok"])

    def test_invalid_presentation_height_is_rejected(self):
        for height in (0, -1, float("inf"), float("nan")):
            with self.subTest(height=height):
                with self.assertRaises(ValueError):
                    build_presentation_model(self.takeoff, default_height=height)


if __name__ == "__main__":
    unittest.main()
