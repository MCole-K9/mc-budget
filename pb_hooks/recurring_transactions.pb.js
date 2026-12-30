/// <reference path="../pb_data/types.d.ts" />

// Runs daily at 6 AM. See recurring.js for how due schedules are resolved.
// Catch up after downtime right away. Otherwise a schedule resumed before the next daily run would
// also get the dates it was paused on.
onServe((e) => {
    const { createRecurringTransactions } = require(`${__hooks}/recurring.js`);
    createRecurringTransactions(e.app, new Date());
    e.next();
});

$app.cron().add("create-recurring-transactions", "0 6 * * *", () => {
    const { createRecurringTransactions } = require(`${__hooks}/recurring.js`);
    createRecurringTransactions($app, new Date());
});
