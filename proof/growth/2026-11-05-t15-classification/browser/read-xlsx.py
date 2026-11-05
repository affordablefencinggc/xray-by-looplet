# Independent reader for the XLSX exports: openpyxl, not the app's own writer.
# Usage: python -P read-xlsx.py <file.xlsx>   (-P keeps the script folder off sys.path)
# Prints {"sheets": {name: [[cell, ...], ...]}} as JSON; every cell is read back as text.
import json
import sys

import openpyxl

workbook = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
sheets = {}
for sheet in workbook.worksheets:
    sheets[sheet.title] = [["" if cell is None else str(cell) for cell in row] for row in sheet.iter_rows(values_only=True)]
print(json.dumps({"sheets": sheets}))
