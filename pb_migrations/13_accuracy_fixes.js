/// <reference path="../pb_data/types.d.ts" />

migrate(
	(app) => {
		// The app writes transactions and wallet balances together through the batch API, which runs
		// in one database transaction. It is off by default.
		const settings = app.settings();
		settings.batch.enabled = true;
		// Seconds. The default of 3 can expire while a busy server waits for its turn to write
		settings.batch.timeout = 10;
		app.save(settings);

		// The user's local date (YYYY-MM-DD) when the wallet was created; `created` is in UTC.
		// Empty on older wallets, which fall back to `created`.
		const wallets = app.findCollectionByNameOrId('wallets');
		wallets.fields.add(new TextField({ name: 'opening_date', required: false, max: 10 }));
		app.save(wallets);

		// Next date (YYYY-MM-DD) a schedule creates a transaction on. Empty on older schedules;
		// the cron hook fills it in.
		const schedules = app.findCollectionByNameOrId('recurring_schedules');
		schedules.fields.add(new TextField({ name: 'next_date', required: false, max: 10 }));
		app.save(schedules);

		// Receipts need a file token; the app serves them from /receipts/[id]
		const transactions = app.findCollectionByNameOrId('transactions');
		transactions.fields.getByName('receipt').protected = true;
		app.save(transactions);

		// A wallet with a single category shows the money left in it, not only the month's income
		for (const wallet of app.findRecordsByFilter('wallets', "budget_type != 'fixed'", '', 0, 0)) {
			const categories = JSON.parse(wallet.getString('categories') || '[]');
			if (!Array.isArray(categories) || categories.length !== 1) continue;
			if (categories[0]?.percentage !== 100) continue;
			wallet.set('carry_forward', true);
			app.save(wallet);
		}
	},
	(app) => {
		const transactions = app.findCollectionByNameOrId('transactions');
		transactions.fields.getByName('receipt').protected = false;
		app.save(transactions);

		const schedules = app.findCollectionByNameOrId('recurring_schedules');
		schedules.fields.removeByName('next_date');
		app.save(schedules);

		const wallets = app.findCollectionByNameOrId('wallets');
		wallets.fields.removeByName('opening_date');
		app.save(wallets);
		// Batch settings and carry_forward stay as they are: their earlier values are not known
	}
);
