"""Dollars on the page and in the README: one rule in whole micro-dollars, and each recorded morning's lanes add up to
the total it shows. tests/js/check_app.js holds the page script's money() to the same table (12/8)."""
import json
import unittest
from pathlib import Path

from app import page, readme

HERE = Path(__file__).resolve().parent.parent

# The same table is in tests/js/check_app.js, so the page and the build can't drift apart.
CASES = {0: "$0.00", 49: "<$0.0001", 50: "$0.0001", 766: "$0.0008", 1037: "$0.0010", 2712: "$0.0027", 7484: "$0.0075",
         35545: "$0.0355", 35632: "$0.0356", 99949: "$0.0999", 100000: "$0.100", 123140: "$0.123", 999499: "$0.999",
         1000000: "$1.00", 1234567: "$1.23"}


def dollars(text):
    return float(text.lstrip("<$"))


class Money(unittest.TestCase):
    def test_the_rule(self):
        for micro, want in CASES.items():
            self.assertEqual(page.money(micro), want, micro)

    def test_the_readme_rounds_like_the_page(self):
        self.assertIs(readme.money, page.money)

    def test_each_recorded_morning_adds_up(self):
        data = HERE.joinpath("site", "data.js").read_text(encoding="utf-8")
        ac = json.loads(data[data.index("{"):data.rindex("}") + 1])
        for model, morning in ac["mornings"].items():
            parts = [page.money(lane["cost_micro"]) for lane in morning["lanes"]]
            total = page.money(sum(lane["cost_micro"] for lane in morning["lanes"]))
            self.assertFalse(any(p.startswith("<") for p in parts), (model, parts))
            self.assertEqual(round(sum(dollars(p) for p in parts) * 1e4), round(dollars(total) * 1e4),
                             f"{model}: {' + '.join(parts)} against {total}")


if __name__ == "__main__":
    unittest.main()
