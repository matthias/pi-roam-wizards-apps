/**
 * Print an HTML document from a hidden iframe (avoids popup blockers that
 * `window.open` hits). Used for PDF export via the system Save as PDF dialog.
 */
export function printHtmlDocument(html: string): void {
	const iframe = document.createElement("iframe");
	iframe.setAttribute("aria-hidden", "true");
	iframe.setAttribute("title", "Print");
	iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
	document.body.appendChild(iframe);

	const frameWindow = iframe.contentWindow;
	const frameDocument = iframe.contentDocument;
	if (!(frameWindow && frameDocument)) {
		iframe.remove();
		throw new Error("Could not open a print frame");
	}

	let cleaned = false;
	const cleanup = () => {
		if (cleaned) {
			return;
		}
		cleaned = true;
		iframe.remove();
	};

	frameWindow.addEventListener("afterprint", cleanup);
	frameDocument.open();
	frameDocument.write(html);
	frameDocument.close();

	const trigger = () => {
		frameWindow.focus();
		frameWindow.print();
		window.setTimeout(cleanup, 2000);
	};

	window.setTimeout(trigger, 300);
}
