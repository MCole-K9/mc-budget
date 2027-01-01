export const CONNECTION_LOST_MESSAGE =
	"Can't reach MC Budget. Your entry is still here. Try again once you're connected, then check the list: if it was saved twice, delete one.";

interface SubmittedForm {
	submit(): Promise<boolean>;
	element: HTMLFormElement;
}

/**
 * Submits a remote form and clears it after a save. Returns false if the connection failed, and
 * keeps the input. SvelteKit would otherwise replace the page with its error page.
 */
export async function submitOrKeepInput({ submit, element }: SubmittedForm): Promise<boolean> {
	try {
		if (await submit()) element.reset();
		return true;
	} catch (err) {
		// fetch reports a failed connection as a TypeError; the reply may also have been lost after a save
		if (err instanceof TypeError) return false;
		throw err;
	}
}
