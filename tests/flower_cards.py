"""分组花材库里的品种卡。

玫瑰 / 百合收在分组卡片里，要点开 .card-family 之后，
.card[data-type=...] 才会出现。分组已经展开时不再点，否则会收起。
"""

FAMILY = {
    "rose": "rose",
    "mrose": "rose",
    "sprayrose": "rose",
    "rose_cut": "rose",
    "lily": "lily",
    "manissa": "lily",
    "tabledance": "lily",
    "siberia": "lily",
    "siberia_double": "lily",
    "twlily": "lily",
}

def _press(page, selector, tap):
    if tap:
        page.tap(selector)
    else:
        page.click(selector)

def ensure_flower_group(page, type_id, *, tap=False):
    group = FAMILY.get(type_id)
    if not group:
        return
    opened = page.evaluate(
        """(group) => {
          const el = document.querySelector(`.card-group[data-group="${group}"]`);
          return !!(el && el.classList.contains("is-open"));
        }""",
        group,
    )
    if opened:
        return
    _press(page, f'.card-group[data-group="{group}"] .card-family', tap)
    page.wait_for_selector(f'.card[data-type="{type_id}"]', state="visible", timeout=30000)

def click_flower_card(page, type_id, *, tap=False):
    ensure_flower_group(page, type_id, tap=tap)
    _press(page, f'.card[data-type="{type_id}"]', tap)
