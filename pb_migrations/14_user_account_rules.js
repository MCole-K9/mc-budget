/// <reference path="../pb_data/types.d.ts" />

// Sets the users rules explicitly. Migration 08 could not extend the existing update rule: a rule
// read from a collection is not a JS string, so its `typeof rule === 'string'` check fails.
//
// `approved` comes last because the rollback of migration 08 removes it from the end.
const protectedFlags =
	'@request.body.admin:isset = false && @request.body.approved:isset = false';

migrate(
	(app) => {
		const users = app.findCollectionByNameOrId('users');
		// null means superusers only, which is stricter
		if (users.createRule !== null) users.createRule = protectedFlags;
		if (users.updateRule !== null) {
			users.updateRule = `id = @request.auth.id && ${protectedFlags}`;
		}
		app.save(users);
	},
	() => {
		// Keep the rules: the earlier ones were too open
	}
);
