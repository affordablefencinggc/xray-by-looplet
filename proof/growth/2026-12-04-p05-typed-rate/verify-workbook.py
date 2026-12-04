"""Read the normal Estimate Excel export using the Python standard library."""
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree as ET
from zipfile import ZipFile

repo = Path(__file__).resolve().parents[3]
script = """
import { makeP05Fixture } from './proof/growth/2026-12-04-p05-typed-rate-verification/fixture.mjs';
import { pricedWorksheetTable } from './src/studio/pricing/priceBooks.ts';
import { tableXlsx } from './src/studio/tabularXlsx.ts';
const {library} = await makeP05Fixture('p05-xlsx-verification');
process.stdout.write(Buffer.from(tableXlsx([{name: 'Priced worksheet', table: pricedWorksheetTable(library)}])));
"""
binary = subprocess.run(["node", "--input-type=module", "-e", script], cwd=repo, stdout=subprocess.PIPE, check=True).stdout
ns = {"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
with ZipFile(BytesIO(binary)) as book:
    sheet = ET.fromstring(book.read("xl/worksheets/sheet1.xml"))
    shared = []
    if "xl/sharedStrings.xml" in book.namelist():
        shared = ["".join(si.itertext()) for si in ET.fromstring(book.read("xl/sharedStrings.xml")).findall("s:si", ns)]
rows = []
for row in sheet.findall(".//s:sheetData/s:row", ns):
    cells = {}
    for cell in row.findall("s:c", ns):
        column = re.match(r"[A-Z]+", cell.attrib["r"])[0]
        kind = cell.get("t", "n")
        value = cell.findtext("s:v", default="", namespaces=ns)
        if kind == "s":
            value = shared[int(value)]
        if kind == "inlineStr":
            value = "".join(cell.find("s:is", ns).itertext())
        cells[column] = (kind, value)
    rows.append(cells)
columns = {name:col for col, (_, name) in rows[0].items()}
def column(prefix):
    return next(value for name, value in columns.items() if name == prefix or name.startswith(prefix + " ("))
def values(row, keys):
    return [row[column(key)] for key in keys]
terms = ["Pack size", "Stock or lead time", "Delivery"]
expected = [
    ["Carton of 4", "not stated", "Local only"],
    ["not stated", "not stated", "not stated"],
    ["Box of 8, zinc", "not stated", "Collect at depot"],
    ["Box of 8, zinc", 'Awaiting "Monday" count', "Collect at depot"],
    ["Box of 8, zinc", 'Awaiting "Monday" count', "Collect at depot"],
]
actual = [[v for _,v in values(row,terms)] for row in rows[1:]]
assert actual == expected, (list(columns), actual)
assert all(t in ("s","str","inlineStr") for row in rows[1:] for t,_ in values(row,terms))
numbers = [row[column("Line amount")] for row in rows[1:]]
assert all(t == "n" for t,v in numbers)
assert [float(v) for t,v in numbers] == [17.5,37.5,37.5,37.5,25]
print(json.dumps({"worksheet":"Priced worksheet","dataRows":len(actual),"textConditionCells":len(actual)*3,
                  "amountCells":[float(v) for t,v in numbers],"conditions":actual},indent=2))
