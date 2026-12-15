"""Explicit same-work references in the published v15 catalogue."""

HANUMAN_CHALISA_ID = "HDL2-CWID-25F980F2BD34A2107382"

# These v15 entries cross-list the same traditional Awadhi Chalisa by deity,
# community, author, form and language. The Sanskrit recording and entries
# catalogued as Chalisa Homa / Yajna are outside this verified association.
HANUMAN_CHALISA_SOURCES = {
    HANUMAN_CHALISA_ID: 1150,
    "HDL2-CWID-17361F7D3CE7243C2419": 2115,
    "HDL2-CWID-34AE50BDC36CB9F83F8F": 2278,
    "HDL2-CWID-9DDBB22CA24963503D1B": 3677,
    "HDL2-CWID-5DA0C2E7378D94F0E8AF": 5120,
    "HDL2-CWID-D65A025D37D433179D88": 6377,
    "HDL2-CWID-EF119FB5A4EEC4FE118B": 6964,
    "HDL2-CWID-DF04B3C33A3E88C73DAA": 7168,
}
HANUMAN_CHALISA_SEARCH = "https://www.youtube.com/results?search_query=Hanuman+Chalisa"


def find_work_identity(data, read_path):
    sources = {}
    for category in data["categories"]:
        for group in category["merged"]:
            for part in group["parts"]:
                for form in part["forms"]:
                    for work in form["works"]:
                        record_id = work["cwid"]
                        page = HANUMAN_CHALISA_SOURCES.get(record_id)
                        if page is None:
                            continue
                        witness = work.get("source_v15", {})
                        if (record_id in sources or not work.get("_catalogue_v15")
                                or (work["title"], work["language"], work["form"], work["url"])
                                != ("Hanuman Chalisa", "Awadhi", "Chalisa", HANUMAN_CHALISA_SEARCH)
                                or (witness.get("page"), witness.get("section"), witness.get("group"))
                                != (page, "CHALISA", group["name"])):
                            raise ValueError(f"Recheck Find work identity source {record_id}")
                        sources[record_id] = {
                            "url": f'{part["url"]}#work-{record_id}', "group": group["name"], "page": page,
                        }
    if sources.keys() != HANUMAN_CHALISA_SOURCES.keys():
        raise ValueError("A verified Hanuman Chalisa reference is absent from the catalogue")
    return {"primary": HANUMAN_CHALISA_ID, "read": read_path, "sources": sources}
