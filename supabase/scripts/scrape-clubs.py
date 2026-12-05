#!/usr/bin/env python3
"""Scrape the public BMCC and Hunter Club directories and produce a SQL import."""

import argparse
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen

BMCC_URL = "https://www.bmcc.cuny.edu/student-affairs/student-activities/clubs/"
HUNTER_URL = "https://www.hunter.cuny.edu/students/campus-life/student-clubs/"

# Both departments publish a Wednesday 2–4 p.m. weekly meeting for these Clubs.
BMCC_WEEKLY_CLUBS = {
    # https://www.bmcc.cuny.edu/academics/departments/cis/computer-network-technology/
    # https://sites.google.com/view/bmcccpc/home
    "Computer Programming Club": (
        "Build technology projects and learn through workshops and guest talks online and in person.",
        "hybrid",
    ),
    # https://www.bmcc.cuny.edu/academics/departments/math/math-stem-student-activities/
    "Math Club": (
        "Join math games and workshops and get advice about Math courses and transferring.",
        None,
    ),
}


class DirectoryBlocks(HTMLParser):
    """Read block text, including text inside formatting tags and HTML entities."""

    def __init__(self, html, tags):
        super().__init__()
        self.tags = tags
        self.blocks = []
        self.tag = None
        self.parts = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == "hr":
            self.blocks.append((tag, ""))
        elif tag in self.tags:
            self.tag = tag
            self.parts = []
        elif tag == "br" and self.tag:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag == self.tag:
            text = " ".join("".join(self.parts).split())
            if text:
                self.blocks.append((tag, text))
            self.tag = None

    def handle_data(self, text):
        if self.tag:
            self.parts.append(text)


@dataclass
class Club:
    name: str
    status: str = "listed"
    description: str | None = None
    categories: set[str] = field(default_factory=set)


def bmcc_clubs(html):
    directory = re.search(r'<div class="col-left-padded">(.*?)</div>', html, re.S)
    if not directory:
        raise ValueError("BMCC directory container was not found")
    clubs = {}
    category = None
    for tag, text in DirectoryBlocks(directory[1], {"h2", "li"}).blocks:
        if tag == "h2":
            category = text
        elif tag == "li" and category:
            clubs.setdefault(text.casefold(), Club(text)).categories.add(category)
    return clubs.values()


def hunter_clubs(html):
    panels = re.findall(
        r'aria-controls="(accordion-panel-2-\d+)"[^>]*><span>(.*?)</span></button>'
        r'.*?\bid="\1"[^>]*>(.*?)</div>', html, re.S
    )
    if len(panels) < 11:
        raise ValueError("Hunter directory panels were not found")
    clubs = {}
    for _, category_html, panel in panels:
        category = DirectoryBlocks(f"<h4>{category_html}</h4>", {"h4"}).blocks[0][1]
        status = {"Inactive Clubs": "inactive", "Suspended Clubs": "suspended"}.get(category, "listed")
        if status == "suspended":
            # The current panel contains a policy notice. A future nonempty list uses the same blocks.
            panel = re.sub(r"^\s*<p><strong>These clubs.*?</p>\s*<p>While under suspension.*?</p>", "", panel, flags=re.S)
        entry = []

        def save_entry():
            if not entry:
                return
            name = entry[0].rstrip(":")
            club = clubs.setdefault(name.casefold(), Club(name, status, "\n\n".join(entry[1:]) or None))
            if status == club.status:
                club.categories.add(category)

        for tag, value in [*DirectoryBlocks(panel, {"p", "h4"}).blocks, ("hr", "")]:
            if tag == "p":
                entry.append(value)
            else:
                save_entry()
                entry = []
                if tag == "h4":
                    category = value.title()
    return clubs.values()


def retrieve(url, local_file):
    if local_file:
        return local_file.read_text(encoding="utf-8")
    with urlopen(Request(url, headers={"User-Agent": "CUNY Connect club directory import"}), timeout=30) as response:
        return response.read().decode("utf-8")


def sql_text(value):
    if value is None:
        return "null"
    # Explicit escape string syntax is independent of the database session settings.
    return "E'" + value.replace("\\", "\\\\").replace("'", "''") + "'"


def import_sql(catalogs):
    values = []
    for code, url, clubs in catalogs:
        for club in sorted(clubs, key=lambda club: club.name.casefold()):
            categories = ", ".join(map(sql_text, sorted(club.categories)))
            details = BMCC_WEEKLY_CLUBS if code == "BMCC" else {}
            description, mode = details.get(club.name, (club.description, None))
            fields = [code, club.name, description, url, club.status, mode]
            values.append(f"  ({', '.join(map(sql_text, fields))}, array[{categories}]::text[])")
    weekly_names = ", ".join(map(sql_text, BMCC_WEEKLY_CLUBS))
    return """with imported as (
insert into public.clubs (
  campus_id, name, description, directory_url, directory_status, meeting_mode, categories
)
select
  (select id from public.campuses where short_code = entry.campus),
  entry.name, entry.description, entry.directory_url, entry.directory_status, entry.meeting_mode, entry.categories
from (values
""" + ",\n".join(values) + """
) as entry(campus, name, description, directory_url, directory_status, meeting_mode, categories)
on conflict (campus_id, name) do update set
  description = excluded.description,
  directory_url = excluded.directory_url,
  directory_status = excluded.directory_status,
  meeting_mode = coalesce(excluded.meeting_mode, clubs.meeting_mode),
  categories = excluded.categories
returning id, campus_id, name
)
insert into public.club_meetings (club_id, days, start_time, end_time)
select imported.id, array['We'], time '14:00', time '16:00'
from imported
join public.campuses on campuses.id = imported.campus_id
where campuses.short_code = 'BMCC' and imported.name in (""" + weekly_names + """)
on conflict (club_id, days, start_time, end_time) do nothing;
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bmcc-html", type=Path)
    parser.add_argument("--hunter-html", type=Path)
    args = parser.parse_args()
    catalogs = [
        ("BMCC", BMCC_URL, bmcc_clubs(retrieve(BMCC_URL, args.bmcc_html))),
        ("HTR", HUNTER_URL, hunter_clubs(retrieve(HUNTER_URL, args.hunter_html))),
    ]
    for campus, _, clubs in catalogs:
        if not clubs:
            raise ValueError(f"No Clubs found for {campus}")
        print(f"{campus}: {len(clubs)} Clubs ({sum(club.status == 'listed' for club in clubs)} listed)", file=sys.stderr)
    print(import_sql(catalogs), end="")


if __name__ == "__main__":
    main()
