"""The findings catalog: stable, complete and bilingual (decision 0012, item 4)."""

import re

from app.findings.catalog import CATALOG, RULES
from app.findings.model import Category

PREFIX = {
    Category.PERFORMANCE: "performance",
    Category.SEO: "seo",
    Category.ACCESSIBILITY: "accessibility",
    Category.MOBILE: "mobile",
    Category.TECHNICAL_QUALITY: "technical",
    Category.SECURITY: "security",
    Category.TECHNOLOGY: "technology",
}
ARABIC = re.compile(r"[؀-ۿ]")


def test_codes_are_unique_and_match_their_category() -> None:
    assert len(CATALOG) == len(RULES)
    for rule in RULES:
        assert rule.code.split(".")[0] == PREFIX[rule.category], rule.code


def test_every_rule_has_texts_in_both_languages() -> None:
    for rule in RULES:
        for text in (rule.title, rule.description):
            assert text.en.strip(), rule.code
            assert text.ar.strip(), rule.code
            assert ARABIC.search(text.ar), f"{rule.code}: Arabic text has no Arabic letters"
            assert not ARABIC.search(text.en), f"{rule.code}: English text has Arabic letters"
