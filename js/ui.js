import {defaults} from "./config.js";
import {policy} from "./moderators.js";
import {issuerCounts} from "./anchors.js";
import createCharts from "./charts.js";

const doc = document,
	form = doc.getElementById("controls"),
	status = doc.getElementById("status"),
	progress = doc.getElementById("progress"),
	runButton = doc.getElementById("run"),
	stopButton = doc.getElementById("stop"),
	charts = createCharts(doc.querySelector(".results")),
	worker = new Worker(new URL("./simulation.js", import.meta.url), {type: "module"}),

	// the headline figures, each formatted from the snapshot
	kpis = [
		{label: "Legitimate requests degraded or blocked", value: k => pct(k.excluded)},
		{label: "Legitimate users no issuer vouches for", value: k => pct(k.unvouched)},
		{label: "Abusive requests admitted", value: k => pct(k.admitted)},
		{label: "Admitted abuse that carried a token", value: k => pct(k.tokenAdmitted)},
		{label: k => "Requests per abuser per day, X × E = " + k.x + " × " + k.e, value: k => k.bound.toLocaleString()},
		{label: "Attacker spend per admitted abusive request", value: k => k.costPerAdmitted === null ? "–" : k.costPerAdmitted.toLocaleString()},
		{label: "Issuers compromised", value: k => k.compromised.toLocaleString()},
		{label: "Contexts over the presentation limit", value: k => pct(k.overLimit)},
		{label: "Effective anonymity set, last day", value: k => k.anonymity === null ? "–" : k.anonymity.toLocaleString()},
		{label: "Websites a legitimate user visits per day", value: k => k.visits === null ? "–" : k.visits.toLocaleString()},
		{label: "Endorsements a legitimate user redeems per day", value: k => k.redemptions === null ? "–" : k.redemptions.toLocaleString()}
	],

	// format a percentage, or a dash when there was nothing to measure
	pct = value => value === null ? "–" : value.toLocaleString(undefined, {maximumFractionDigits: 1}) + "%",

	// create an element with its attributes and children
	el = (tag, attrs = {}, children = []) => {
		const node = doc.createElement(tag);
		Object.entries(attrs).forEach(([key, value]) => {
			node.setAttribute(key, value);
		});
		node.append(...children);
		return node;
	},

	// the settings paths of the controls, which are the only settings a user can change
	paths = [...form.querySelectorAll("[data-path]")].map(input => input.dataset.path),

	// read and write a value in a settings object by its dotted path
	get = (target, path) => path.split(".").reduce((item, key) => item[key], target),
	set = (target, path, value) => {
		const keys = path.split("."),
			last = keys.pop();
		keys.reduce((item, key) => item[key], target)[last] = value;
	},

	// the defaults with any values of the controls saved in the address laid over them
	load = () => {
		const settings = defaults();
		if (location.hash.length > 1) {
			try {
				const saved = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(1)), c => c.charCodeAt(0))));
				paths.forEach(path => {
					if (typeof saved[path] === typeof get(settings, path)) {
						set(settings, path, saved[path]);
					}
				});
			} catch (error) {
				status.textContent = "The settings in the address could not be read, so the defaults are shown.";
			}
		}
		return settings;
	},

	// save the values of the controls in the address so a scenario can be shared by its link
	save = () => {
		const values = Object.fromEntries(paths.map(path => [path, get(settings, path)])),
			bytes = new TextEncoder().encode(JSON.stringify(values));
		history.replaceState(null, "", "#" + btoa(String.fromCharCode(...bytes)));
	},

	// the share of a Zipf curve's total taken by its first items, summed without building the curve so a million sites stay quick
	head = (count, skew, first) => {
		let top = 0,
			all = 0;
		for (let i = 1; i <= count; i++) {
			const weight = Math.pow(i, -skew);
			all += weight;
			if (i <= first) {
				top += weight;
			}
		}
		return top / all;
	},

	// show the value of each slider, the share of users the largest issuer of each kind holds, the share of visits the top sites get, and what the sternness means for a request without a token
	renderOutputs = () => {
		const treatment = policy(settings.sites.sternness),
			share = value => Math.round(value * 100) + "%",
			largest = Math.max(...issuerCounts(settings).values()),
			count = Math.max(1, Math.round(settings.sites.count)),
			percentile = Math.max(1, Math.round(count / 100));
		form.querySelectorAll("output[data-for]").forEach(output => {
			output.value = get(settings, output.dataset.for);
		});
		doc.getElementById("whales").textContent = largest > 1 ? "The largest of " + largest + " issuers of a kind holds " + share(head(largest, settings.whales, 1)) + " of its users" : "One issuer of each kind, so there is nothing to weight";
		doc.getElementById("popularity").textContent = "The top 10 websites get " + share(head(count, settings.sites.skew, 10)) + " of visits, and the top 1% (" + percentile.toLocaleString() + ") get " + share(head(count, settings.sites.skew, percentile));
		doc.getElementById("sternness").textContent = "Without a token: " + share(treatment.friction) + " CAPTCHA, " + share(treatment.degraded) + " degraded, " + share(treatment.blocked) + " blocked";
	},

	// fill every control from the settings
	render = () => {
		form.querySelectorAll("[data-path]").forEach(input => {
			input.value = get(settings, input.dataset.path);
		});
		renderOutputs();
	},

	// draw the headline figures of a snapshot
	renderKpis = values => {
		doc.getElementById("kpis").replaceChildren(...kpis.map(kpi => el("div", {class: "kpi"}, [
			el("dt", {}, [typeof kpi.label === "function" ? kpi.label(values) : kpi.label]),
			el("dd", {}, [kpi.value(values)])
		])));
	},

	// start a run of the current settings
	run = () => {
		progress.value = 0;
		progress.max = settings.epochs;
		runButton.disabled = true;
		stopButton.disabled = false;
		status.textContent = "Running…";
		worker.postMessage({command: "run", settings: settings});
	},

	// put the buttons back once a run has finished or stopped
	finish = text => {
		runButton.disabled = false;
		stopButton.disabled = true;
		status.textContent = text;
	};

let settings = load();

// update the settings as each control changes, where selects hold text and the others numbers
form.addEventListener("input", e => {
	const value = e.target.tagName === "SELECT" ? e.target.value : parseFloat(e.target.value);
	if (e.target.dataset.path && (typeof value === "string" || !isNaN(value))) {
		set(settings, e.target.dataset.path, value);
		renderOutputs();
		save();
	}
});

// run, stop and reset
form.addEventListener("submit", e => {
	e.preventDefault();
	run();
});
stopButton.addEventListener("click", () => {
	worker.postMessage({command: "stop"});
	finish("Stopped.");
});
doc.getElementById("reset").addEventListener("click", () => {
	settings = defaults();
	history.replaceState(null, "", location.pathname);
	render();
});

// show each epoch's results as they arrive
worker.addEventListener("message", e => {
	if (e.data.type === "epoch") {
		progress.value = e.data.epoch;
		status.textContent = "Day " + e.data.epoch + " of " + settings.epochs;
		renderKpis(e.data.snapshot.kpis);
		charts.update(e.data.snapshot);
	} else if (e.data.type === "done") {
		finish("Finished " + e.data.epoch + " days. Change the settings and run again to compare.");
	}
});
worker.addEventListener("error", e => {
	finish("The simulation failed: " + e.message);
});

render();
run();
