/// <reference path="../pb_data/types.d.ts" />

// Rejects a write when a value it was calculated from has changed since the app read it. The app
// lists those values in an X-If-Unchanged header. Inside a batch this runs in the batch's
// transaction, so a rejected write undoes the whole batch.
onRecordUpdateRequest((e) => {
    const { checkUnchanged } = require(`${__hooks}/if_unchanged.js`);
    checkUnchanged(e, e.record.original());
    e.next();
}, "transactions", "wallets", "recurring_schedules");

onRecordDeleteRequest((e) => {
    const { checkUnchanged } = require(`${__hooks}/if_unchanged.js`);
    checkUnchanged(e, e.record);
    e.next();
}, "transactions");
