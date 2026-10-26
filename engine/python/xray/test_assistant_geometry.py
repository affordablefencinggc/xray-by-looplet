import base64
import hashlib
from pathlib import Path
import tempfile
import unittest
from xray.assistant_geometry import inspect, region_box, lines
from xray.source_wireframe import WireframeError
from xray.test_source_wireframe import source_fixture


class AssistantGeometryTests(unittest.TestCase):
    def test_regions_reject_invalid_bounds(self):
        for region in [[.9, 0, .2, 1], [0, 0, 0, 1], [float('nan'), 0, 1, 1]]:
            with self.assertRaises(WireframeError):
                region_box(region, 400, 300)
        self.assertEqual(region_box([.25, .25, .5, .5], 400, 300), [100, 75, 200, 150])

    def test_lines_preserve_source_ids_and_endpoints_and_skip_curves(self):
        paths = [{'id': 'p3/5', 'commands': [['M', 0, 0], ['L', 10, 0], ['C', 20, 0, 20, 10, 10, 10], ['Z']]}]
        result = lines(paths, [5, 0, 1, 1])
        self.assertEqual(result[0], {'id': 'p3/5/s1', 'a': [0, 0], 'b': [10, 0], 'lengthPt': 10.0})
        self.assertEqual([r['id'] for r in result], ['p3/5/s1', 'p3/5/s3'])
        self.assertEqual(result[1]['b'], [0, 0])  # closed path retains its real closing edge

    def test_real_pdf_crop_rotation_and_hash(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'fixture.pdf'
            source_fixture(path)
            content = path.read_bytes()
        request = dict(pdfBase64=base64.b64encode(content).decode(), sha256=hashlib.sha256(content).hexdigest(), page=1)
        result = inspect(request)
        self.assertEqual((result['widthPt'], result['heightPt']), (200, 300))
        self.assertTrue(result['segments'])
        self.assertTrue(result['image']['data'].startswith('iVBORw0KGgo'))
        self.assertEqual(result['sourceSha256'], request['sha256'])
        segment = result['segments'][0]
        mapped = inspect({**request, 'scaleSegmentId': segment['id'], 'knownLengthMm': 820})
        self.assertAlmostEqual(mapped['scaleMapping']['mmPerPt'], 820/segment['lengthPt'])
        self.assertAlmostEqual(next(s for s in mapped['segments'] if s['id']==segment['id'])['lengthMm'], 820)
        with self.assertRaises(WireframeError):
            inspect({**request, 'scaleSegmentId': 'invented', 'knownLengthMm': 820})
        with self.assertRaises(WireframeError):
            inspect({**request, 'sha256': '0'*64})
        with self.assertRaises(WireframeError):
            inspect({**request, 'page': 2})

    def test_live_wireframe_uses_full_extractor_and_retains_identity(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'fixture.pdf'
            source_fixture(path)
            content = path.read_bytes()
            from xray.source_wireframe import extract_pdf
            expected = extract_pdf(path, [1])
        request = dict(pdfBase64=base64.b64encode(content).decode(), sha256=hashlib.sha256(content).hexdigest(), page=1, output='wireframe')
        result = inspect(request)
        self.assertEqual(result['schema'], 'xray.source-wireframe/v1')
        self.assertEqual(result['source']['sha256'], request['sha256'])
        self.assertEqual(result['pages'], expected['pages'])
        self.assertEqual(result['authority'], 'presentation-only-not-quantities-or-building-reconstruction')
        self.assertNotIn('image', result)
        with self.assertRaises(WireframeError):
            inspect({**request, 'sha256': '0'*64})
        with self.assertRaises(WireframeError):
            inspect({**request, 'output': 'invented'})


def wireframe_of(shapes):
    """A wireframe answer for one page of `shapes` short or long straight lines, ids p1.., the way the extractor writes them (length in points is the second number of each)."""
    paths = [{'id': f'p{index}', 'commands': [['M', 10.0, 10.0 + index * 0.01], ['L', 10.0 + length, 10.0 + index * 0.01]]} for index, length in enumerate(shapes, 1)]
    return {'schema': 'xray.source-wireframe/v1', 'kind': 'pdf-path-outlines', 'authority': 'presentation-only-not-quantities-or-building-reconstruction',
            'source': {'sha256': 'a' * 64, 'bytes': 1000, 'pageCount': 1}, 'status': 'partial',
            'pages': [{'page': 1, 'widthPt': 3370.0, 'heightPt': 2384.0, 'coordinateSystem': 'display-page-top-left-points', 'status': 'partial', 'pathCount': len(paths),
                       'counts': {'objects': len(paths) + 5, 'paths': len(paths), 'segments': 2 * len(paths)}, 'omissions': {'text': 12}, 'paths': paths}]}


class ThinnedWireframeTests(unittest.TestCase):
    """A sheet whose outline would not fit the answer is shown with its longest shapes, and says how many were left out; one that fits is returned exactly as extracted."""

    def test_a_sheet_that_fits_is_returned_exactly_as_extracted(self):
        from xray.assistant_geometry import thin_wireframe
        answer = wireframe_of([5.0, 900.0, 40.0])
        self.assertIs(thin_wireframe(answer, 1_000_000), answer)
        self.assertNotIn('thinned', answer['pages'][0])

    def test_the_longest_shapes_are_kept_in_their_order_and_the_answer_fits_the_budget(self):
        import json
        from xray.assistant_geometry import thin_wireframe
        lengths = [(index * 37) % 1000 + 1 for index in range(1, 2001)]
        answer = wireframe_of(lengths)
        full = len(json.dumps(answer, separators=(',', ':')).encode())
        thinned = thin_wireframe(answer, full // 3)
        page = thinned['pages'][0]
        self.assertLessEqual(len(json.dumps(thinned, separators=(',', ':')).encode()), full // 3)
        kept = page['paths']
        self.assertEqual(page['pathCount'], len(kept))
        self.assertTrue(0 < len(kept) < 2000)
        self.assertEqual([path['id'] for path in kept], sorted((path['id'] for path in kept), key=lambda name: int(name[1:])))      # drawing order is kept
        shortest_kept = min(path['commands'][1][1] - path['commands'][0][1] for path in kept)
        longest_dropped = page['thinned']['largestDroppedPt']
        self.assertLessEqual(longest_dropped, shortest_kept + 1e-6)                         # nothing longer than a kept shape was dropped
        self.assertEqual(page['thinned'], {'pathsKept': len(kept), 'pathsDropped': 2000 - len(kept), 'largestDroppedPt': longest_dropped})
        self.assertEqual(page['counts'], {'objects': 2005, 'paths': len(kept), 'segments': 2 * len(kept)})
        self.assertEqual(page['omissions'], {'text': 12})
        self.assertEqual(thinned['status'], 'partial')

    def test_inspect_thins_the_wireframe_of_a_page_too_heavy_for_one_answer_and_leaves_a_light_one_alone(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'fixture.pdf'
            source_fixture(path)
            content = path.read_bytes()
        request = dict(pdfBase64=base64.b64encode(content).decode(), sha256=hashlib.sha256(content).hexdigest(), page=1, output='wireframe')
        light = inspect(request)
        self.assertNotIn('thinned', light['pages'][0])
        import json
        full = len(json.dumps(light, separators=(',', ':')).encode())
        with patch('xray.assistant_geometry.WIREFRAME_BUDGET', full + 300):          # room for the rest of the answer and one of the two paths
            heavy = inspect(request)['pages'][0]
        self.assertEqual((heavy['pathCount'], len(heavy['paths']), heavy['thinned']['pathsKept'], heavy['thinned']['pathsDropped']), (1, 1, 1, 1))

    def test_the_answer_is_never_over_the_cap_the_server_enforces(self):
        from xray.assistant_geometry import WIREFRAME_BUDGET
        self.assertLess(WIREFRAME_BUDGET, 12 * 1024 * 1024)

    def test_a_budget_nothing_fits_is_refused_in_the_old_words_not_sent_as_an_empty_page(self):
        from xray.assistant_geometry import thin_wireframe
        with self.assertRaisesRegex(WireframeError, 'Result too large'):
            thin_wireframe(wireframe_of([10.0, 20.0]), 100)

    def test_a_path_too_big_for_what_is_left_does_not_stop_shorter_ones_that_fit(self):
        from xray.assistant_geometry import thin_wireframe
        answer = wireframe_of([1.0] * 200)
        answer['pages'][0]['paths'].insert(0, {'id': 'huge', 'commands': [['M', 0.0, 0.0]] + [['L', float(i), 5000.0] for i in range(1, 4000)]})
        answer['pages'][0]['pathCount'] = 201
        thinned = thin_wireframe(answer, 12000)
        ids = [path['id'] for path in thinned['pages'][0]['paths']]
        self.assertNotIn('huge', ids)
        self.assertGreater(len(ids), 20)
        self.assertGreater(thinned['pages'][0]['thinned']['largestDroppedPt'], 1000)

    def test_a_curve_counts_by_its_extent_and_a_page_of_nothing_survives(self):
        from xray.assistant_geometry import thin_wireframe
        answer = wireframe_of([1.0] * 300)
        answer['pages'][0]['paths'].append({'id': 'curve', 'commands': [['M', 0.0, 0.0], ['C', 100.0, 0.0, 200.0, 50.0, 300.0, 500.0]]})
        answer['pages'][0]['pathCount'] = 301
        thinned = thin_wireframe(answer, 6000)
        self.assertIn('curve', [path['id'] for path in thinned['pages'][0]['paths']])         # 500 pt long: kept before the 1 pt strokes


if __name__ == '__main__':
    unittest.main()
