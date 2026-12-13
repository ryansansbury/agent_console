"""The Chrome check's own rules that need no browser: which shots have an audit log entry too tall to read, and that its
height isn't counted as a layout problem of its own."""
import unittest

from owner import browser_check


class AuditEntries(unittest.TestCase):
    # 12/13: on a phone the log's nine columns left the On column two characters wide and an entry 565 px tall.
    def test_a_shot_with_an_entry_over_the_limit_is_named(self):
        layout = {"390-audit": {"ledger_row_max": 565}, "768-audit": {"ledger_row_max": 58},
                  "1440-audit": {"ledger_row_max": browser_check.LEDGER_ROW_MAX}, "1440-trace": {"ledger_row_max": 0},
                  "card-1600": {}}
        self.assertEqual(browser_check.tall_ledgers(layout), {"390-audit": 565})

    def test_the_limit_leaves_room_for_four_lines_and_no_more(self):
        self.assertGreaterEqual(browser_check.LEDGER_ROW_MAX, 120)
        self.assertLessEqual(browser_check.LEDGER_ROW_MAX, 200)

    def test_the_entrys_height_alone_is_no_layout_problem(self):
        layout = {"390-audit": {"ledger_row_max": 90, "short_last_lines": [], "overlaps": []},
                  "390-how": {"ledger_row_max": 0, "short_last_lines": [{"text": "a line", "fill": 40}]}}
        self.assertEqual(browser_check.layout_problems(layout), {"390-how": {"short_last_lines": [{"text": "a line", "fill": 40}]}})

    def test_the_page_measures_its_tallest_entry(self):
        self.assertIn("out.ledger_row_max", browser_check.LAYOUT_JS)
        self.assertIn(".ledger tbody tr", browser_check.LAYOUT_JS)


if __name__ == "__main__":
    unittest.main()
