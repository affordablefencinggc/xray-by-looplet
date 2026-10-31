---
name: feedback-regex-backslashes-in-generated-edits
description: "Regex backslashes were silently lost whenever I generated a source edit through a node heredoc script; use the Edit tool for any line that contains a backslash, and re-read the line"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-28T17:20:35.224Z
---

When a patch script (a `node` heredoc that rewrites a file with a template literal) carried regex or escape text, the backslashes came out missing in the written file: `/(\d+) wall runs/` became `/(d+) wall runs/`, `\s+` became `s+`, `\(` became `(`. Seen three times on 2026-10-26 (a wall-length regex in takeoffQuantities.ts, two test files, a harness). The symptoms were confusing: a test passing the wrong way, option text with the letter "s" replaced by a space, `Invalid regular expression: Unmatched ')'`.

**Why:** the text goes through the shell and the tool call before it reaches the script, and one level of escaping is consumed; doubling the backslash did not reliably fix it.

**How to apply:** make every line that contains a backslash with the Edit tool (exact text in, exact text out), or build it with `String.fromCharCode(92)` in the script; then `grep -n` the line to confirm. Use patch scripts only for backslash-free changes (imports, plain strings, renames). Related: [[reference-reproving-expired-rows]].

**Added 2026-10-27 (w-editor session):** (a) the Edit tool turns a typed `\uXXXX` into the literal character, so an ASCII-only proof file cannot get a unicode escape that way; avoid the characters instead (node's `--test-reporter=tap` prints plain ASCII, no cross or info glyphs to match). (b) A large bash heredoc full of regexes failed with "unexpected EOF" and wrote nothing; write the text with the Write tool into the scratchpad and `cat` it onto the file. (c) A patch script written by the Write tool that requires each old string to match exactly once (throw otherwise) worked every time for 19-edit changes; backticks in template literals are fine there. (d) A red run that ends in `git checkout -- file` also discards an uncommitted fix to that file: commit the fix first (I lost one and had to restore it from a /tmp copy).

**Added 2026-10-29:** the `\uXXXX` conversion also happens in the Write tool and in bash heredocs, and `\\` is halved in a heredoc (so `(\\d+)` became `(\d+)`, which a JS string reads as `d+`). A literal combining accent or compatibility sign in a test (decomposed e + acute, the angstrom sign) is also silently normalised by tools: build such characters with `String.fromCharCode(...)` so the test tests what it says. To write a backslash plus `u` into a file use `String.fromCharCode(92) + "u"`. The Write tool refuses to overwrite a file that another tool changed since the last Read: Read it again first. A foreground `sleep` over about 20 seconds is blocked: wait with a Monitor until-loop or a background command.
