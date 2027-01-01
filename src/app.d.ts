import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			pb: PocketBase;
			user: RecordModel | null;
		}
		// interface PageData {}
		interface PageState {
			presetId?: string;
			/** Set when the add button opens a wallet, so the wallet page shows its add form */
			addTransaction?: boolean;
		}
		// interface Platform {}
	}
}

export {};
