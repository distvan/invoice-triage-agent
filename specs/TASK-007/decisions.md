# Decisions for TASK-007

D1: A value counts as "missing" only when it is absent (`undefined`). An empty string is present: an empty `vendor` or
`invoiceNumber` becomes `UNKNOWN` in the file name, an empty `category` gives the category error
(`"auto route needs an allowed category other than Needs_Manual_Review: "`), and an empty `date` gives the date error.
Why: the type says a value is a string or absent, and the sanitize rule already turns an empty segment into `UNKNOWN`.

D2: For route `"auto"` the checks run in the task's order and the first failing one is thrown: missing values, then the
category, then the date (category `"Marketing"` with date `"../2026"` throws the category error). Why: the task lists
the errors in this order, and only one error can be thrown.

D3: Route `"pending_approval"` neither checks nor uses `category`: with no category, an allowed one
(`"Needs_Manual_Review"` included) or a not-allowed one (`"Marketing"`), the path is the same. Its "missing value" check
covers `date`, `vendor` and `invoiceNumber` and throws the same message as the auto route,
`"auto route needs category, date, vendor and invoiceNumber"`. Why: the category is not part of the pending path, the
task gives no error message for it, and the task says "the same missing value error".

D4: Route `"pending_approval"` applies the same date rule as `"auto"` and throws the same
`"auto route needs a YYYY-MM-DD date"` for a date that does not match `^\d{4}-\d{2}-\d{2}$`. Why: the date goes
unsanitised into the file name, so without this check `"../2026"` would break the task's path guarantee ("same
segments").

D5: For route `"manual_review"` the "last extension" is everything from the last `.` of the original file name to its
end; a name without `.` is its own stem. So `"archive.tar.gz"` gives `needs_manual_review/archive-tar.pdf`, `"README"`
gives `needs_manual_review/README.pdf` and `".pdf"` gives `needs_manual_review/UNKNOWN.pdf`. This route never throws,
whatever the other values are. Why: the simplest reading of "without its last extension", and the manual-review route
must always give a usable path.
