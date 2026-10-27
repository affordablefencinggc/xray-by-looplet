"""The window and door tags printed on a sheet: reading them, matching them to the traced openings, and the heights they give."""
from pathlib import Path
import tempfile
import unittest

from xray.opening_tags import clean_tags, door_head_mm, match_tags, opening_levels, read_page_tags, schedule_marks, shorthand_tags_from_lines, tags_from_lines, tags_from_marks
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


class ShorthandTextpage:
    """A fake pdfium text page: the text as given, one character box per character laid out along x (1 wide, 8 tall) from `x0`, or down y when `vertical`."""

    def __init__(self, text, x0=0.0, y0=10.0, vertical=False, step=1.0, jumps=()):
        self.text, self.x0, self.y0, self.vertical, self.step, self.jumps = text, x0, y0, vertical, step, jumps

    def get_text_range(self):
        return self.text

    def get_charbox(self, index, loose=False):
        along = index * self.step + sum(amount for at, amount in self.jumps if index >= at)       # a jump moves every later character along the line
        if self.vertical:
            return (self.x0, self.y0 + along, self.x0 + 8.0, self.y0 + along + 1.0)
        return (self.x0 + along, self.y0, self.x0 + along + 1.0, self.y0 + 8.0)


def read_shorthand(text, **options):
    return read_page_tags(ShorthandTextpage(text, **options), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))


class ShorthandTagTests(unittest.TestCase):
    """Some drawing offices tag an opening "<height>-<width><code>" in decimetres ("12-30asw" is 1200 high and 3000 wide). Only a code that is known to mean a door or a window is read; every other code stays unmapped."""

    def test_height_then_width_in_decimetres_and_a_known_code_give_the_kind_and_size(self):
        tags = read_shorthand('ROBE\r\n12-30asw\r\n21-24SD\r\n30-30roller door\r\n21-48panelift door\r\n')
        self.assertEqual([(t['kind'], t['widthMm'], t['heightMm'], t['code'], t['type'], t.get('overhead')) for t in tags],
                         [('window', 3000.0, 1200.0, 'ASW', 'sliding window', None), ('door', 2400.0, 2100.0, 'SD', 'sectional door', True),
                          ('door', 3000.0, 3000.0, 'ROLLER DOOR', 'roller door', True), ('door', 4800.0, 2100.0, 'PANELIFT DOOR', 'panelift door', True)])
        self.assertTrue(all(t['shorthand'] is True for t in tags))
        self.assertEqual([t['text'] for t in tags], ['12-30asw', '21-24SD', '30-30roller door', '21-48panelift door'])

    def test_a_space_before_the_code_and_the_other_sliding_code_are_read_too(self):
        tags = read_shorthand('12-18 ASW\r\n21-09 ASD\r\n30-30rollerdoor\r\n')
        self.assertEqual([(t['kind'], t['widthMm'], t['heightMm'], t['type']) for t in tags],
                         [('window', 1800.0, 1200.0, 'sliding window'), ('door', 900.0, 2100.0, 'sliding door'), ('door', 3000.0, 3000.0, 'roller door')])

    def test_two_labels_on_one_line_are_two_tags_each_with_its_own_place(self):
        tags = read_shorthand('30-30roller door 30-30roller door\r\n')
        self.assertEqual(len(tags), 2)
        self.assertLess(tags[0]['x'], tags[1]['x'])
        self.assertAlmostEqual(tags[1]['x'] - tags[0]['x'], 17.0, delta=0.01)        # the second starts 17 characters after the first

    def test_a_width_with_a_cavity_sliding_door_code_on_the_next_line_is_a_door_with_no_stated_height(self):
        (tag,) = read_shorthand('SKL\r\n870\r\nCSD\r\nREF.\r\n', x0=100.0)
        self.assertEqual((tag['kind'], tag['widthMm'], tag['heightMm'], tag['code'], tag['type'], tag['text'], tag.get('overhead')), ('door', 870.0, None, 'CSD', 'cavity sliding door', '870 CSD', None))
        self.assertTrue(tag['shorthand'])
        # a width alone, a code alone, a width that is no door's, or the two far apart, are not a tag
        for text in ('870\r\nREF.\r\n', 'CSD\r\n', '60\r\nCSD\r\n', '9000\r\nCSD\r\n', '820\r\nSKL\r\n', '282\r\nSUB\r\n', '1883\r\nTOW\r\n'):      # the last three are on the public sheets: not doors
            self.assertEqual(read_shorthand(text), [], text)
        self.assertEqual(shorthand_tags_from_lines([line('870', 100, 100, 20), line('CSD', 5000, 4000, 20)]), [])
        self.assertEqual(len(shorthand_tags_from_lines([line('870', 100, 100, 20), line('CSD', 125, 100, 20)])), 1)

    def test_text_with_codes_that_are_not_openings_is_not_read(self):
        text = '\r\n'.join(['14-30 R RECEPTACLES', '03-10 Layouts', '04-07 Main Slab', '34-38 INCHES', '30-60 DEG', '24-30', '12-30', '12-30xyz', '12-30 asx', '12-30aswx', '12-30as', 'A12-30asw',
                           '7-04-2026', '121-30asw', '12-300asw', '12.-30asw', '58-28 asphalt binder', '21-24SDA', '21-24 sd1', '00-30asw', '99-99asw', '12-99SD', '03-30SD', '60-60roller door'])
        self.assertEqual(read_shorthand(text + '\r\n'), [])

    def test_sizes_that_are_not_an_opening_s_are_left_out(self):
        # a window 3 to 30 dm high and 3 to 60 wide; a door 18 to 45 high and 5 to 60 wide
        self.assertEqual([t['kind'] for t in read_shorthand('03-03asw\r\n30-60asw\r\n')], ['window', 'window'])
        for text in ('02-30asw', '31-30asw', '12-02asw', '12-61asw', '17-24SD', '46-24SD', '21-04SD', '21-61SD'):
            self.assertEqual(read_shorthand(text + '\r\n'), [], text)
        self.assertEqual([t['kind'] for t in read_shorthand('18-05SD\r\n45-60SD\r\n')], ['door', 'door'])

    def test_a_sheet_that_prints_size_tags_keeps_only_those(self):
        tags = read_shorthand('900H -600W ASW\r\n21-24SD\r\n')
        self.assertEqual([(t['kind'], t.get('shorthand')) for t in tags], [('window', None)])
        # and an opening schedule's marks come before the shorthand: one shorthand-shaped note on a schedule sheet must not throw the marks away
        tags = read_shorthand('D1\r\n21-24SD\r\nMARK TYPE HEIGHT WIDTH\r\nD1 PA DOOR 2040 820\r\n')
        self.assertEqual([(t['code'], t.get('scheduled'), t.get('shorthand')) for t in tags], [('D1', True, None)])

    def test_a_schedule_sheet_with_a_shorthand_note_keeps_every_scheduled_mark(self):
        text = '\r\n'.join(['D1', 'D2', 'W1', 'GARAGE 21-48 PANELIFT DOOR', '820', 'CSD', 'MARK TYPE HEIGHT WIDTH', 'D1 PA DOOR 2040 820', 'D2 PA DOOR 2040 870', 'W1 AWNING WINDOW 1200 1800']) + '\r\n'
        tags = read_shorthand(text)
        self.assertEqual([(t['code'], t['kind'], t['widthMm'], t['heightMm'], t.get('scheduled')) for t in tags],
                         [('D1', 'door', 820.0, 2040.0, True), ('D2', 'door', 870.0, 2040.0, True), ('W1', 'window', 1800.0, 1200.0, True)])
        self.assertEqual(door_head_mm(tags), 2040.0)
        # a schedule whose marks stand nowhere on the plan sizes nothing, and then the shorthand is read
        tags = read_shorthand('21-24SD\r\nMARK TYPE HEIGHT WIDTH\r\nD1 PA DOOR 2040 820\r\n')
        self.assertEqual([(t['code'], t.get('shorthand')) for t in tags], [('SD', True)])

    def test_one_character_lines_with_spaces_around_them_are_placed_on_their_own_characters(self):
        # the run is joined from the characters, not from the raw lines: a space before or after a character must not shift the tag or break the reader
        for letters in ('abc', 'NEWDOOR'):
            text = ''.join(f'{letter} \r\n' for letter in letters) + '\r\n'.join(' 2 1 - 2 4 S D'.split(' ')[1:]) + '\r\n'
            first, last = text.index('2'), text.rindex('D')
            # a turned note set apart from the label on the sheet (60 points before it): the label is read on its own characters
            textpage = ShorthandTextpage(text, step=1.0, jumps=((first, 60.0),))
            tags = read_page_tags(textpage, (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))
            self.assertEqual([(t['code'], t['widthMm']) for t in tags], [('SD', 2400.0)], letters)
            self.assertEqual(tags[0]['box'], [float(first) + 60.0, 10.0, float(last) + 61.0, 18.0], letters)
            # run straight into the label, the note's last letter makes "R21-24SD", which is no tag; reading it never fails
            self.assertEqual(read_page_tags(ShorthandTextpage(text, step=1.0), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y)), [], letters)
        # spaces before the characters of the label itself, too
        text = '\r\n'.join(f' {character}' for character in '21-24SD') + '\r\n'
        tags = read_page_tags(ShorthandTextpage(text, step=1.0), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))
        self.assertEqual([t['text'] for t in tags], ['21-24SD'])
        self.assertEqual(tags[0]['box'][0], float(text.index('2')))

    def test_one_character_per_line_text_is_read_when_the_characters_run_along_a_line(self):
        # some exports break turned text into one line per character
        text = '\r\n'.join('21-24SD') + '\r\n'
        for vertical in (False, True):
            (tag,) = read_shorthand(text, vertical=vertical, step=3.0)
            self.assertEqual((tag['kind'], tag['widthMm'], tag['heightMm'], tag['text']), ('door', 2400.0, 2100.0, '21-24SD'), vertical)
        # two labels one after the other in the text but far apart on the sheet (the second starts at character 45) are two tags, not one run
        both = '\r\n'.join('30-30rollerdoor') + '\r\n' + '\r\n'.join('30-30rollerdoor') + '\r\n'
        tags = read_shorthand(both, vertical=True, step=3.0, jumps=((45, 400.0),))
        self.assertEqual([(t['code'], t['widthMm']) for t in tags], [('ROLLER DOOR', 3000.0), ('ROLLER DOOR', 3000.0)])
        self.assertGreater(tags[1]['y'] - tags[0]['y'], 400.0)
        # the tag's place is the middle of its characters
        (tag,) = read_shorthand('\r\n'.join('12-30asw') + '\r\n', x0=100.0, vertical=True, y0=50.0, step=3.0)
        self.assertAlmostEqual(tag['y'], 50.0 + (9.0 * 7 + 1.0) / 2.0, delta=0.01)        # eight characters, each line three text characters long at 3 points a character

    def test_one_character_lines_that_do_not_lie_along_a_line_are_not_one_tag(self):
        class Scattered(ShorthandTextpage):
            def get_charbox(self, index, loose=False):
                left, bottom = (index * 1000.0 % 4000.0) / 4.0, (index * 337.0 % 900.0)
                return (left, bottom, left + 1.0, bottom + 8.0)

        text = '\r\n'.join('21-24SD') + '\r\n'
        self.assertEqual(read_page_tags(Scattered(text), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y)), [])

    def test_one_character_lines_that_zigzag_or_run_back_are_not_one_tag(self):
        class Zigzag(ShorthandTextpage):
            def get_charbox(self, index, loose=False):
                character = index // 3
                left, bottom = character * 9.0, (12.0 if character % 2 else 0.0)          # close enough together, but every other character is a line's width off
                return (left, bottom, left + 1.0, bottom + 8.0)

        class Backwards(ShorthandTextpage):
            def get_charbox(self, index, loose=False):
                character = index // 3
                character = {2: 3, 3: 2}.get(character, character)                         # the third and fourth characters trade places along the line
                return (character * 9.0, 10.0, character * 9.0 + 1.0, 18.0)

        text = '\r\n'.join('21-24SD') + '\r\n'
        for textpage in (Zigzag(text), Backwards(text)):
            self.assertEqual(read_page_tags(textpage, (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y)), [], type(textpage).__name__)
        self.assertEqual(len(read_page_tags(ShorthandTextpage(text, step=3.0), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))), 1)

    def test_a_real_pdf_gives_its_shorthand_tags_with_their_place_on_the_page(self):
        content = ('0 g 100 100 300 10 re f BT /F1 10 Tf 200 400 Td (21-24SD) Tj ET BT /F1 10 Tf 300 300 Td (12-30asw) Tj ET BT /F1 10 Tf 0 1 -1 0 500 100 Tm (30-30roller door) Tj ET '
                   'BT /F1 10 Tf 50 50 Td (03-10 Layouts) Tj ET')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'shorthand.pdf'
            path.write_bytes(raw_pdf(content))
            page = extract_pdf(path)['pages'][0]
        by_code = {tag['code']: tag for tag in page['openingTags']}
        self.assertEqual(sorted(by_code), ['ASW', 'ROLLER DOOR', 'SD'])
        self.assertEqual((by_code['SD']['kind'], by_code['SD']['widthMm'], by_code['SD']['heightMm']), ('door', 2400.0, 2100.0))
        self.assertAlmostEqual(by_code['SD']['y'], 595 - 400 - 4, delta=8)
        self.assertEqual((by_code['ASW']['kind'], by_code['ASW']['widthMm'], by_code['ASW']['heightMm']), ('window', 3000.0, 1200.0))
        self.assertEqual((by_code['ROLLER DOOR']['kind'], by_code['ROLLER DOOR']['widthMm']), ('door', 3000.0))
        self.assertAlmostEqual(by_code['ROLLER DOOR']['x'], 500 - 4, delta=8)        # turned a quarter: the text runs up the page at x 500

    def test_roller_sectional_and_panelift_doors_never_set_the_sheet_s_door_head_and_other_doors_do(self):
        overhead = read_shorthand('21-24SD\r\n30-30roller door\r\n21-48panelift door\r\n')
        self.assertEqual(len(overhead), 3)
        self.assertIsNone(door_head_mm(overhead))
        ordinary = tags_from_lines([line('870 @ 2040', 100, 100)])
        self.assertEqual(door_head_mm(overhead + ordinary), 2040.0)
        sliding = read_shorthand('20-09ASD\r\n')           # an ordinary sliding door, 2000 high
        self.assertEqual(door_head_mm(sliding), 2000.0)
        # a door with no stated height says nothing about the head
        self.assertIsNone(door_head_mm(read_shorthand('870\r\nCSD\r\n', x0=100.0)))

    def test_a_door_with_no_stated_height_takes_the_sheet_s_head_and_a_stated_height_is_its_own(self):
        (cavity,) = read_shorthand('870\r\nCSD\r\n', x0=100.0)
        self.assertEqual(opening_levels(cavity, 2040.0, 2100.0), (2040.0, 0.0))
        self.assertEqual(opening_levels(cavity, None, 2100.0), (2100.0, 0.0))
        (sectional,) = read_shorthand('21-24SD\r\n')
        self.assertEqual(opening_levels(sectional, 2040.0, 2100.0), (2100.0, 0.0))

    def test_a_shorthand_tag_matches_an_opening_of_about_its_width_and_no_other(self):
        tag = shorthand_tags_from_lines([line('21-09SD', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([tag], [GAP], 1.0), ({0: tag}, []))                      # 900 mm against the 870 mm gap
        far = shorthand_tags_from_lines([line('21-24SD', 1400, 600, 60)])[0]
        self.assertEqual(match_tags([far], [GAP], 1.0), ({}, [far]))                         # 2400 mm against 870

    def test_cleaned_tags_keep_what_makes_them_shorthand_and_a_missing_height_only_for_a_shorthand_door(self):
        tags = read_shorthand('21-24SD\r\n12-30asw\r\n870\r\nCSD\r\n', x0=100.0)
        again = clean_tags(tags)
        self.assertEqual(again, tags)
        door = dict(tags[0], heightMm=None)
        window = dict(tags[1], heightMm=None)
        plain = dict(tags_from_lines([line('870 @ 2040', 100, 100)])[0], heightMm=None)
        self.assertEqual(clean_tags([door, window, plain]), [dict(door, heightMm=None)])
        self.assertEqual(clean_tags([dict(tags[0], overhead='yes', type=5)])[0].get('overhead'), None)
        self.assertEqual(len(clean_tags([dict(tags[0], type='x' * 200)])[0]['type']), 40)

    def test_the_reader_does_not_read_a_digit_line_for_every_number_on_a_page(self):
        # only a width followed at once by a code line has its characters measured
        class Counting(ShorthandTextpage):
            calls = 0

            def get_charbox(self, index, loose=False):
                Counting.calls += 1
                return super().get_charbox(index, loose)

        text = '\r\n'.join(['1200', '3000', '4500', '870', '2040', 'ROOM 1', '21-24SD']) + '\r\n'
        Counting.calls = 0
        read_page_tags(Counting(text), (1, 0, 0, 1, 0, 0), lambda matrix, x, y: (x, y))
        self.assertLess(Counting.calls, 40)


if __name__ == '__main__':
    unittest.main()
