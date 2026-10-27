"""The window and door tags printed on a sheet: reading them, matching them to the traced openings, and the heights they give."""
from pathlib import Path
import tempfile
import unittest

from xray.opening_tags import door_head_mm, match_tags, opening_levels, read_page_tags, schedule_marks, tags_from_lines, tags_from_marks
from xray.source_wireframe import extract_pdf


def line(text, x, y, width=60.0, height=8.0):
    return {'text': text, 'box': (x, y, x + width, y + height)}


GAP = {'axis': 'h', 'perp': 50.0, 'a': 1000.0, 'b': 1870.0, 'thicknessMm': 100.0, 'widthMm': 870.0}


class ReadingTagTests(unittest.TestCase):
    def test_a_window_tag_gives_its_size_and_a_sliding_door_code_makes_it_a_door(self):
        window, door = tags_from_lines([line('900H -600W ASW', 100, 100), line('2100H -2400W ASD', 400, 100)])
        self.assertEqual((window['kind'], window['widthMm'], window['heightMm'], window['code']), ('window', 600.0, 900.0, 'ASW'))
        self.assertEqual((door['kind'], door['widthMm'], door['heightMm'], door['code']), ('door', 2400.0, 2100.0, 'ASD'))

    def test_a_door_tag_on_one_line_or_two_gives_the_same_door(self):
        one, two = tags_from_lines([line('870 @ 2040', 100, 100, 50), line('870', 400, 100, 20), line('@ 2040', 400, 110, 40)])
        for tag in (one, two):
            self.assertEqual((tag['kind'], tag['widthMm'], tag['heightMm']), ('door', 870.0, 2040.0))
        self.assertEqual(len(tags_from_lines([line('870', 400, 100, 20), line('@ 2040', 400, 110, 40)])), 1)

    def test_a_tag_is_placed_at_the_centre_of_its_text(self):
        (tag,) = tags_from_lines([line('870', 400, 100, 20, 8), line('@ 2040', 400, 110, 40, 8)])
        self.assertAlmostEqual(tag['x'], 420.0, delta=0.01)
        self.assertAlmostEqual(tag['y'], 109.0, delta=0.01)

    def test_other_text_is_not_a_tag(self):
        lines = [line(text, 100 + 10 * i, 100) for i, text in enumerate(['1200H', 'ROBE', '700 V', 'FLOOR PLAN', '900V', '2040', '@', '@ 2040', '12H -10W ASW', '5000H -600W ASW',
                                                                          '2400 @ 9000', '300 @ 2040', 'ISSUE 11/06/2026 H CONSTRUCTION'])]
        self.assertEqual(tags_from_lines(lines), [])

    def test_two_lines_far_apart_are_not_one_door_tag(self):
        self.assertEqual(tags_from_lines([line('870', 100, 100, 20), line('@ 2040', 5000, 4000, 40)]), [])

    def test_a_window_code_that_is_not_known_follows_the_height(self):
        short, tall = tags_from_lines([line('1200H -1510W', 100, 100), line('2100H -900W', 400, 100)])
        self.assertEqual((short['kind'], tall['kind']), ('window', 'door'))

    def test_a_page_of_text_is_read_through_its_character_boxes(self):
        class Textpage:
            text = 'ROBE\r\n900H -600W ASW\r\n870\r\n@ 2040\r\n'

            def get_text_range(self):
                return self.text

            def get_charbox(self, index, loose=False):
                return (float(index), 10.0, float(index) + 1.0, 18.0)

        tags = read_page_tags(Textpage(), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))
        self.assertEqual([(tag['kind'], tag['widthMm'], tag['heightMm']) for tag in tags], [('window', 600.0, 900.0), ('door', 870.0, 2040.0)])


NL = chr(10)


def raw_pdf(content):
    """A one-page 842 x 595 PDF whose content stream is `content`, Helvetica as /F1."""
    objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
               '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
               f'<< /Length {len(content)} >>{NL}stream{NL}{content}{NL}endstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    body, offsets = f'%PDF-1.4{NL}', []
    for number, text in enumerate(objects, 1):
        offsets.append(len(body))
        body += f'{number} 0 obj{NL}{text}{NL}endobj{NL}'
    xref = len(body)
    body += f'xref{NL}0 {len(objects) + 1}{NL}0000000000 65535 f {NL}' + ''.join(f'{offset:010d} 00000 n {NL}' for offset in offsets)
    return (body + f'trailer{NL}<< /Size {len(objects) + 1} /Root 1 0 R >>{NL}startxref{NL}{xref}{NL}%%EOF{NL}').encode('latin-1')


class ExtractionTests(unittest.TestCase):
    def test_the_tags_in_a_real_pdf_are_read_with_their_position_in_page_points_from_the_top_left(self):
        content = ('0 g 100 100 300 10 re f BT /F1 10 Tf 200 400 Td (900H -600W ASW) Tj ET BT /F1 10 Tf 300 300 Td (870) Tj ET '
                   'BT /F1 10 Tf 300 288 Td (@ 2040) Tj ET BT /F1 10 Tf 50 50 Td (ROOM 1) Tj ET')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'tags.pdf'
            path.write_bytes(raw_pdf(content))
            page = extract_pdf(path)['pages'][0]
        window, door = sorted(page['openingTags'], key=lambda tag: tag['kind'] != 'window')
        self.assertEqual((window['kind'], window['widthMm'], window['heightMm'], window['text']), ('window', 600.0, 900.0, '900H -600W ASW'))
        self.assertEqual((door['kind'], door['widthMm'], door['heightMm']), ('door', 870.0, 2040.0))
        self.assertAlmostEqual(window['x'], 200 + 35, delta=15)        # the text starts at x 200 and is about 70 points long
        self.assertAlmostEqual(window['y'], 595 - 400 - 4, delta=8)    # PDF y 400 is 195 points from the top; the glyphs sit just above the baseline
        self.assertAlmostEqual(door['y'], 595 - 294, delta=14)         # the two lines (baselines at 300 and 288) are one tag around y 294
        self.assertEqual(len(page['openingTags']), 2)

    def test_a_page_with_no_tags_has_none(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'plain.pdf'
            path.write_bytes(raw_pdf('0 g 100 100 300 10 re f BT /F1 10 Tf 50 50 Td (ROOM 1) Tj ET'))
            self.assertEqual(extract_pdf(path)['pages'][0]['openingTags'], [])


class ScheduleReadingTests(unittest.TestCase):
    def test_a_schedule_row_gives_its_mark_a_kind_and_a_size(self):
        marks, table = schedule_marks(['OPENING SCHEDULE', 'MARK TYPE HEIGHT WIDTH DESCRIPTION', 'D1 PA DOOR 2040 820 COLORBOND', 'W01 WINDOW 1200 1800 ALUMINIUM'])
        self.assertEqual(marks['D1'], {'kind': 'door', 'widthMm': 820.0, 'heightMm': 2040.0, 'type': 'PA DOOR'})
        self.assertEqual((marks['W01']['kind'], marks['W01']['widthMm'], marks['W01']['heightMm']), ('window', 1800.0, 1200.0))
        self.assertEqual(table, {1, 2, 3})

    def test_the_header_says_which_number_is_the_width_and_which_the_height(self):
        marks, _ = schedule_marks(['MARK TYPE WIDTH HEIGHT', 'D1 DOOR 820 2040'])
        self.assertEqual((marks['D1']['widthMm'], marks['D1']['heightMm']), (820.0, 2040.0))
        marks, _ = schedule_marks(['MARK TYPE HEIGHT WIDTH', 'D1 DOOR 2040 820'])
        self.assertEqual((marks['D1']['widthMm'], marks['D1']['heightMm']), (820.0, 2040.0))

    def test_a_mark_range_gives_every_mark_in_it_the_row(self):
        marks, _ = schedule_marks(['MARK TYPE HEIGHT WIDTH', 'D0-1 ROLLER DOOR 3400 2850', 'D-04 DOOR 2040 820'])
        self.assertEqual(sorted(marks), ['D0', 'D04', 'D1'])
        self.assertEqual((marks['D0']['widthMm'], marks['D1']['widthMm'], marks['D0']['heightMm']), (2850.0, 2850.0, 3400.0))

    def test_a_row_without_a_door_or_window_type_follows_its_mark_letter_and_other_rows_are_left(self):
        marks, table = schedule_marks(['MARK TYPE HEIGHT WIDTH', 'D2 PA 2040 820', 'W3 FIXED 600 900', 'L1 LOUVRE 600 600', 'X1 SKYLIGHT 900 900', 'D4 DOOR WINDOW 2100 900'])
        self.assertEqual(sorted(marks), ['D2', 'W3'])
        self.assertEqual((marks['D2']['kind'], marks['W3']['kind']), ('door', 'window'))
        self.assertEqual(table, {0, 1, 2, 3, 4, 5})

    def test_without_a_header_that_names_mark_width_and_height_nothing_is_read(self):
        for header in ('MARK TYPE', 'MARK HEIGHT', 'TYPE HEIGHT WIDTH', 'MARKED UP HEIGHTS WIDTHS'):
            self.assertEqual(schedule_marks([header, 'D1 DOOR 2040 820']), ({}, set()), header)
        self.assertEqual(schedule_marks(['D1 PA DOOR 2040 820']), ({}, set()))

    def test_sizes_that_are_not_an_opening_and_marks_defined_twice_are_dropped(self):
        marks, _ = schedule_marks(['MARK TYPE HEIGHT WIDTH', 'D5 DOOR 20 9000', 'D6 DOOR 2040 820', 'D6 DOOR 2100 900', 'D7 DOOR 2040 820', 'D7 DOOR 2040 820'])
        self.assertEqual(sorted(marks), ['D7'])

    def test_the_rows_stop_at_the_first_line_that_is_not_one_and_two_schedules_are_both_read(self):
        marks, table = schedule_marks(['MARK TYPE HEIGHT WIDTH', 'D1 DOOR 2040 820', 'NOTES: ALL SIZES IN MM', 'D9 DOOR 2040 820', 'WINDOW SCHEDULE', 'MARK HEIGHT WIDTH', 'W1 WINDOW 1200 1800'])
        self.assertEqual(sorted(marks), ['D1', 'W1'])
        self.assertEqual(table, {0, 1, 5, 6})


class MarkTagTests(unittest.TestCase):
    MARKS = {'D1': {'kind': 'door', 'widthMm': 820.0, 'heightMm': 2040.0, 'type': 'PA DOOR'}, 'W1': {'kind': 'window', 'widthMm': 1800.0, 'heightMm': 1200.0, 'type': 'WINDOW'}}

    @staticmethod
    def textpage(text):
        class Textpage:
            def get_text_range(self):
                return text

            def get_charbox(self, index, loose=False):
                return (float(index), 10.0, float(index) + 1.0, 18.0)

        return Textpage()

    def read(self, text):
        return read_page_tags(self.textpage(text), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))

    def test_each_mark_on_the_plan_is_a_tag_with_the_size_its_schedule_row_gives(self):
        tags = tags_from_marks([line('D1', 100, 100, 12), line('W1', 400, 100, 12), line('W1', 700, 100, 12), line('D2', 900, 100, 12)], self.MARKS)
        self.assertEqual([(tag['kind'], tag['widthMm'], tag['heightMm'], tag['code']) for tag in tags], [('door', 820.0, 2040.0, 'D1'), ('window', 1800.0, 1200.0, 'W1'), ('window', 1800.0, 1200.0, 'W1')])
        self.assertTrue(all(tag['scheduled'] for tag in tags))
        self.assertAlmostEqual(tags[0]['x'], 106.0, delta=0.01)

    def test_a_page_of_text_with_a_schedule_gives_a_tag_per_mark_beside_the_plan_and_none_for_the_table(self):
        tags = self.read('FLOOR PLAN\r\nD1 W1\r\nOPENING SCHEDULE\r\nMARK TYPE HEIGHT WIDTH\r\nD1 PA DOOR 2040 820\r\nW1 WINDOW 1200 1800\r\n')
        self.assertEqual([(tag['code'], tag['kind'], tag['widthMm'], tag['heightMm']) for tag in tags], [('D1', 'door', 820.0, 2040.0), ('W1', 'window', 1800.0, 1200.0)])
        self.assertAlmostEqual(tags[1]['x'] - tags[0]['x'], 3.0, delta=0.01)         # the two marks are three characters apart on their line

    def test_a_sheet_that_prints_size_tags_keeps_them_and_ignores_the_schedule(self):
        tags = self.read('900H -600W ASW\r\nD1\r\nMARK TYPE HEIGHT WIDTH\r\nD1 PA DOOR 2040 820\r\n')
        self.assertEqual([(tag['kind'], tag.get('scheduled')) for tag in tags], [('window', None)])

    def test_marks_with_no_schedule_on_the_sheet_are_not_tags(self):
        self.assertEqual(self.read('FLOOR PLAN\r\nD1 D2 W1\r\n'), [])

    def test_the_marks_and_schedule_of_a_real_pdf_are_read(self):
        content = ('0 g 100 100 300 10 re f BT /F1 10 Tf 200 400 Td (D1) Tj ET BT /F1 10 Tf 300 400 Td (W1) Tj ET '
                   'BT /F1 10 Tf 50 120 Td (MARK TYPE HEIGHT WIDTH) Tj ET BT /F1 10 Tf 50 108 Td (D1 PA DOOR 2040 820) Tj ET BT /F1 10 Tf 50 96 Td (W1 WINDOW 1200 1800) Tj ET')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'schedule.pdf'
            path.write_bytes(raw_pdf(content))
            page = extract_pdf(path)['pages'][0]
        door, window = sorted(page['openingTags'], key=lambda tag: tag['x'])
        self.assertEqual((door['kind'], door['widthMm'], door['heightMm'], door['code']), ('door', 820.0, 2040.0, 'D1'))
        self.assertEqual((window['kind'], window['widthMm'], window['heightMm']), ('window', 1800.0, 1200.0))
        self.assertEqual(len(page['openingTags']), 2)
        self.assertAlmostEqual(door['x'], 206, delta=10)
        self.assertAlmostEqual(door['y'], 595 - 400 - 4, delta=8)

    def test_a_door_taller_than_a_door_is_not_the_sheet_s_door_head(self):
        roller = tags_from_marks([line('R1', 100, 100, 12)], {'R1': {'kind': 'door', 'widthMm': 2850.0, 'heightMm': 3400.0, 'type': 'ROLLER DOOR'}})
        ordinary = tags_from_marks([line('D3', 100, 100, 12)], {'D3': {'kind': 'door', 'widthMm': 820.0, 'heightMm': 2040.0, 'type': 'PA DOOR'}})
        self.assertIsNone(door_head_mm(roller))
        self.assertEqual(door_head_mm(roller + ordinary), 2040.0)


class MatchingTagTests(unittest.TestCase):
    def test_a_tag_of_about_the_width_that_sits_beside_the_opening_belongs_to_it(self):
        tag = tags_from_lines([line('870 @ 2040', 1400, 600, 60)])[0]
        assigned, left = match_tags([tag], [GAP], 1.0)
        self.assertEqual(assigned, {0: tag})
        self.assertEqual(left, [])

    def test_a_tag_of_another_width_or_far_away_belongs_to_no_opening(self):
        wide = tags_from_lines([line('1200H -1510W ASW', 1400, 600, 60)])[0]
        far = tags_from_lines([line('870 @ 2040', 1400, 5000, 60)])[0]
        for tag in (wide, far):
            assigned, left = match_tags([tag], [GAP], 1.0)
            self.assertEqual((assigned, left), ({}, [tag]))

    def test_the_stated_width_may_differ_from_the_gap_by_a_little_but_not_a_lot(self):
        near = tags_from_lines([line('820 @ 2040', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([near], [dict(GAP, widthMm=912.0, b=1912.0)], 1.0)[0], {0: near})
        off = tags_from_lines([line('820 @ 2040', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([off], [dict(GAP, widthMm=1010.0, b=2010.0)], 1.0)[0], {})

    def test_the_nearest_pair_is_settled_first_and_each_opening_and_tag_is_used_once(self):
        second = dict(GAP, a=3000.0, b=3870.0)
        near_second = tags_from_lines([line('870 @ 2040', 3300, 400, 60)])[0]
        near_first = tags_from_lines([line('870 @ 2040', 1300, 400, 60)])[0]
        assigned, left = match_tags([near_second, near_first], [GAP, second], 1.0)
        self.assertEqual(assigned, {0: near_first, 1: near_second})
        self.assertEqual(left, [])
        # three tags for two openings: the extra one is left over
        extra = tags_from_lines([line('870 @ 2040', 2100, 400, 60)])[0]
        assigned, left = match_tags([near_second, near_first, extra], [GAP, second], 1.0)
        self.assertEqual(len(assigned), 2)
        self.assertEqual(left, [extra])

    def test_a_long_label_is_near_an_opening_by_its_nearest_end_not_its_middle(self):
        label = tags_from_lines([line('870 @ 2040', 1850, 100, 1200)])[0]       # its middle is 580 points along from the gap, its near end is on it
        self.assertEqual(match_tags([label], [GAP], 4.0)[0], {0: label})

    def test_distances_use_the_scale(self):
        tag = tags_from_lines([line('870 @ 2040', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([tag], [GAP], 4.0)[0], {})      # at 4 mm per point the same tag is four times as far away


class OpeningHeightTests(unittest.TestCase):
    def test_the_sheet_s_door_head_is_the_median_of_its_door_tags(self):
        tags = tags_from_lines([line('870 @ 2040', 100, 100), line('820 @ 2040', 300, 100), line('2100H -2400W ASD', 500, 100), line('900H -600W ASW', 700, 100)])
        self.assertEqual(door_head_mm(tags), 2040.0)
        self.assertIsNone(door_head_mm(tags_from_lines([line('900H -600W ASW', 700, 100)])))

    def test_a_door_is_as_tall_as_its_tag_and_a_window_hangs_from_the_door_head(self):
        door = tags_from_lines([line('870 @ 2040', 100, 100)])[0]
        window = tags_from_lines([line('1200H -1510W ASW', 300, 100)])[0]
        self.assertEqual(opening_levels(door, 2100.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(window, 2040.0, 2100.0), (2040.0, 840.0))
        self.assertEqual(opening_levels(window, None, 2100.0), (2100.0, 900.0))

    def test_a_window_as_tall_as_the_doors_starts_at_the_floor_and_an_untagged_opening_takes_the_door_head(self):
        tall = tags_from_lines([line('2040H -900W ASW', 300, 100)])[0]
        self.assertEqual(opening_levels(tall, 2040.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(None, 2040.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(None, None, 2100.0), (2100.0, 0.0))


if __name__ == '__main__':
    unittest.main()
