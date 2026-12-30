/// <reference path="../pb_data/types.d.ts" />

function checkUnchanged(e, current) {
    // requestInfo() lowercases header names and turns "-" into "_"
    const header = e.requestInfo().headers["x_if_unchanged"];
    if (!header) return;
    for (const [field, expected] of Object.entries(JSON.parse(header))) {
        if (String(current.get(field)) !== String(expected)) {
            throw new ApiError(409, "This was changed at the same time. Try again.");
        }
    }
}

module.exports = { checkUnchanged };
