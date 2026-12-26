# INVALID | Input constraints

Except for duplicate keys, reject missing identifiers, unknown statuses or malformed numbers first. Status must be complete, partial or skipped. Minutes may be empty or unsigned decimal digits with up to two fractional digits, at most 1440. Events may be empty or unsigned whole digits up to 1000000000. These are import limits for this example protocol. A blank field has its own meaning.

Do not silently coerce NA, a minus sign, a comma decimal or scientific notation. Ask for the original entry and document corrections.
