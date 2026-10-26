"""The dimension strings printed on a sheet: reading them, and the check of the traced model's overall size against them."""
from pathlib import Path
import tempfile
import unittest

from xray.dimension_strings import (check_dimensions, clean_dimension_strings, dimension_strings_from_lines, parse_dimension)
from xray.source_wireframe import extract_pdf
from xray.test_opening_tags import raw_pdf

MM_PER_PT = 35.28
HOUSE = (200.0, 150.0, 840.0, 590.0)   # 640 x 440 points: 22,579 x 15,523 mm at 1:100


def string(text, x, y, value=None):
    return {'text': text, 'valueMm': float(value if value is not None else parse_dimension(text)), 'x': x, 'y': y, 'box': [x - 20, y - 4, x + 20, y + 4]}


ABOVE = string('22580', 520, 120)     # centred over the walls, above them
BESIDE = string('15520', 170, 370)    # centred along the walls' height, to their left


class ParsingTests(unittest.TestCase):
    def test_a_whole_line_that_is_a_number_of_a_metre_or_more_is_a_dimension_in_millimetres(self):
        for text in ('22580', '22 580', '22,580', '22.580', '22580mm', '22580 mm', ' 22580 '):
            self.assertEqual(parse_dimension(text), 22580, text)

    def test_other_text_is_not_a_dimension(self):
        for text in ('1:100', 'A3', '1200H -1510W ASW', '870 @ 2040', '999', '100001', '12.50', '', 'BED 1', '22580 AHD', '2 580 1', '0999', '0,500'):
            self.assertIsNone(parse_dimension(text), text)

    def test_a_dimension_is_placed_at_the_centre_of_its_text_and_other_lines_are_left_out(self):
        lines = [{'text': '22580', 'box': (100, 40, 140, 48)}, {'text': 'LIVING', 'box': (10, 10, 60, 18)}]
        (found,) = dimension_strings_from_lines(lines)
        self.assertEqual((found['valueMm'], found['x'], found['y']), (22580, 120.0, 44.0))

    def test_at_most_the_limit_of_strings_are_kept(self):
        lines = [{'text': '3000', 'box': (i, 0, i + 20, 8)} for i in range(50)]
        self.assertEqual(len(dimension_strings_from_lines(lines, limit=10)), 10)

    def test_malformed_strings_are_dropped_when_a_page_is_cleaned(self):
        good = string('22580', 520, 120)
        raw = [good, {'text': 'x'}, {'text': '5', 'valueMm': 5, 'x': 1, 'y': 1, 'box': [0, 0, 1, 1]}, {'text': 'n', 'valueMm': float('nan'), 'x': 1, 'y': 1, 'box': [0, 0, 1, 1]}, 'junk', None]
        self.assertEqual(clean_dimension_strings(raw), [good])
        self.assertEqual(clean_dimension_strings(None), [])


class CheckTests(unittest.TestCase):
    def test_strings_beside_the_walls_that_match_their_width_and_depth_confirm_both(self):
        result = check_dimensions([ABOVE, BESIDE], HOUSE, MM_PER_PT)
        self.assertEqual(result['checked'], 2)
        self.assertEqual(result['agree'], [{'axis': 'width', 'modelMm': 22579, 'sheetMm': 22580, 'text': '22580'},
                                           {'axis': 'depth', 'modelMm': 15523, 'sheetMm': 15520, 'text': '15520'}])

    def test_a_sheet_with_no_dimension_strings_has_no_check(self):
        self.assertIsNone(check_dimensions([], HOUSE, MM_PER_PT))

    def test_strings_that_do_not_match_confirm_nothing_and_say_how_many_were_looked_at(self):
        result = check_dimensions([string('18000', 520, 120), string('9000', 170, 370)], HOUSE, MM_PER_PT)
        self.assertEqual(result, {'checked': 2, 'agree': []})

    def test_a_string_within_two_percent_agrees_and_one_just_outside_does_not(self):
        self.assertEqual(len(check_dimensions([string('23000', 520, 120)], HOUSE, MM_PER_PT)['agree']), 1)    # 1.9 percent over
        self.assertEqual(check_dimensions([string('23100', 520, 120)], HOUSE, MM_PER_PT)['agree'], [])        # 2.3 percent over

    def test_a_small_sheet_gets_the_hundred_millimetre_floor_of_the_tolerance(self):
        small = (100.0, 100.0, 160.0, 140.0)   # 60 x 40 points: 2,117 x 1,411 mm
        self.assertEqual(len(check_dimensions([string('2200', 130, 80)], small, MM_PER_PT)['agree']), 1)       # 83 mm over
        self.assertEqual(check_dimensions([string('2250', 130, 80)], small, MM_PER_PT)['agree'], [])           # 133 mm over

    def test_a_string_inside_the_walls_is_not_a_dimension_of_them(self):
        self.assertEqual(check_dimensions([string('22580', 520, 370)], HOUSE, MM_PER_PT)['agree'], [])

    def test_a_string_off_the_end_of_the_walls_is_not_their_dimension(self):
        self.assertEqual(check_dimensions([string('22580', 1500, 120)], HOUSE, MM_PER_PT)['agree'], [])

    def test_a_width_string_to_the_side_does_not_confirm_the_width_and_a_depth_string_above_does_not_confirm_the_depth(self):
        self.assertEqual(check_dimensions([string('22580', 170, 370), string('15520', 520, 120)], HOUSE, MM_PER_PT)['agree'], [])

    def test_the_closest_string_wins_each_axis(self):
        result = check_dimensions([string('22700', 400, 120), string('22580', 520, 120), string('22450', 600, 120)], HOUSE, MM_PER_PT)
        self.assertEqual(result['agree'], [{'axis': 'width', 'modelMm': 22579, 'sheetMm': 22580, 'text': '22580'}])

    def test_one_axis_can_agree_without_the_other(self):
        result = check_dimensions([ABOVE], HOUSE, MM_PER_PT)
        self.assertEqual([item['axis'] for item in result['agree']], ['width'])

    def test_the_same_numbers_at_the_wrong_scale_confirm_nothing(self):
        # The sheet prints 22,580 and 15,520 but the model was built at half the scale: 11,290 x 7,762 mm.
        self.assertEqual(check_dimensions([ABOVE, BESIDE], HOUSE, MM_PER_PT / 2)['agree'], [])


class ExtractionTests(unittest.TestCase):
    def test_the_dimension_strings_of_a_real_pdf_are_read_with_their_position_in_page_points_from_the_top_left(self):
        content = ('0 g 100 100 300 10 re f BT /F1 10 Tf 200 540 Td (22580) Tj ET BT /F1 10 Tf 60 300 Td (15,520) Tj ET '
                   'BT /F1 10 Tf 300 400 Td (1:100) Tj ET BT /F1 10 Tf 50 50 Td (ROOM 1) Tj ET')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'dimensions.pdf'
            path.write_bytes(raw_pdf(content))
            page = extract_pdf(path)['pages'][0]
        found = sorted(page['dimensionStrings'], key=lambda item: item['valueMm'])
        self.assertEqual([(item['text'], item['valueMm']) for item in found], [('15,520', 15520), ('22580', 22580)])
        self.assertAlmostEqual(found[1]['x'], 200 + 14, delta=8)       # five digits of 10 pt Helvetica are about 28 points long
        self.assertAlmostEqual(found[1]['y'], 595 - 540 - 4, delta=8)
        self.assertAlmostEqual(found[0]['y'], 595 - 300 - 4, delta=8)

    def test_a_page_with_no_dimension_strings_has_none(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'plain.pdf'
            path.write_bytes(raw_pdf('0 g 100 100 300 10 re f BT /F1 10 Tf 50 50 Td (ROOM 1) Tj ET'))
            self.assertEqual(extract_pdf(path)['pages'][0]['dimensionStrings'], [])


if __name__ == '__main__':
    unittest.main()
