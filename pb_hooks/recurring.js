/// <reference path="../pb_data/types.d.ts" />

// Most entries one schedule creates per run. A longer backlog continues on the next run.
const MAX_PER_RUN = 24;

const pad = (n) => String(n).padStart(2, "0");

/** The schedule's day in the month `offset` months after `ymd` (days are 1-28, so always valid). */
function occurrence(ymd, offset, day) {
    const months = Number(ymd.slice(0, 4)) * 12 + Number(ymd.slice(5, 7)) - 1 + offset;
    return `${Math.floor(months / 12)}-${pad((months % 12) + 1)}-${pad(day)}`;
}

/**
 * First date for a schedule saved before next_date existed: the month after its latest linked
 * transaction, but never earlier than this month.
 */
function initialDate(app, schedule, today, day) {
    const thisMonth = occurrence(today, 0, day);
    const latest = app.findRecordsByFilter(
        "transactions",
        "recurring_source_id = {:id} && wallet = {:wallet}",
        "-date",
        1,
        0,
        { id: schedule.id, wallet: schedule.getString("wallet") }
    );
    if (latest.length === 0) return thisMonth;
    const afterLatest = occurrence(latest[0].getString("date"), 1, day);
    return afterLatest > thisMonth ? afterLatest : thisMonth;
}

// Creates a transaction for every schedule date up to today, including dates missed while the
// server was down. next_date moves on in the same database transaction, so a date is handled
// once: deleting its transaction does not bring it back. Dates that pass while a schedule is
// paused or its wallet is archived are skipped.
function createRecurringTransactions(app, now) {
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let created = 0;

    for (const { id } of app.findRecordsByFilter("recurring_schedules", "id != ''", "", 0, 0)) {
        try {
            app.runInTransaction((txApp) => {
                const schedule = txApp.findRecordById("recurring_schedules", id);
                const wallet = txApp.findRecordById("wallets", schedule.getString("wallet"));
                const day = schedule.getInt("recur_day") || 1;
                const amount = schedule.getFloat("amount");
                const runs = schedule.getBool("active") && !wallet.getBool("archived") && amount !== 0;

                const saved = schedule.getString("next_date");
                let next = saved || initialDate(txApp, schedule, today, day);
                let added = 0;
                for (; next <= today && added < MAX_PER_RUN; next = occurrence(next, 1, day)) {
                    if (!runs) continue;
                    const copy = new Record(txApp.findCollectionByNameOrId("transactions"));
                    copy.set("wallet", wallet.id);
                    copy.set("category", schedule.getString("category"));
                    copy.set("amount", amount);
                    copy.set("description", schedule.getString("description"));
                    copy.set("date", next);
                    copy.set("recurring_source_id", id);
                    txApp.save(copy);
                    added++;
                }

                if (added > 0) {
                    wallet.set("balance", wallet.getFloat("balance") + amount * added);
                    if (amount > 0) {
                        wallet.set("total_funded", wallet.getFloat("total_funded") + amount * added);
                    }
                    txApp.save(wallet);
                }
                if (next !== saved) {
                    schedule.set("next_date", next);
                    txApp.save(schedule);
                }
                created += added;
            });
        } catch (err) {
            console.log(`[recurring] schedule ${id} failed: ${err}`);
        }
    }
    return created;
}

module.exports = { createRecurringTransactions };
