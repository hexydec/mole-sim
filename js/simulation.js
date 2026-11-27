import createRng from "./rng.js";
import population from "./population.js";
import {createAnchors, relate, grant, compromise, redeem} from "./anchors.js";
import {createSites, browse, today} from "./moderators.js";
import createMetrics, {SMOOTH, FRICTION, DEGRADED, BLOCKED} from "./metrics.js";

// the current run, a new run or a stop changes it so the loop of the old run ends
let current = 0;

// run the simulation day by day, posting a snapshot of the metrics after each one
const run = async (settings, id) => {
	const rng = createRng(settings.seed),
		config = settings.sites,
		{clients, cohorts} = population(settings, rng),
		sites = createSites(settings, rng);
	browse(clients, cohorts, sites, settings, rng);

	// the Anchors, the clients' relationships with them, and the shared Anchors attackers can buy from, which every site accepts
	const issuers = createAnchors(settings, rng),
		anchors = issuers.anchors,
		buyable = anchors.map(anchor => anchor.id),
		cost = config.cost,
		compromiseAt = Math.ceil(settings.epochs / 3);
	relate(clients, cohorts, settings, issuers, rng);

	const metrics = createMetrics(settings, cohorts, clients, anchors, sites);
	let epoch = 0;

	while (epoch < settings.epochs && current === id) {
		epoch++;

		// the chosen kind of Anchor loses its largest issuer a third of the way through, so the run shows before and after
		if (settings.compromise && epoch === compromiseAt) {
			compromise(settings.compromise, settings, anchors);
		}
		grant(clients, anchors, buyable, rng, metrics);

		// each client makes their depth of requests on each of today's sites, at least one each, while an abuser sends what their own browsing would, sites times depth, at random among their targets, so concentrating does not change how much they send
		clients.forEach(client => {
			const visited = today(client, sites, rng),
				requests = [];
			if (client.targets === null) {
				visited.forEach(s => {
					for (let n = Math.max(1, rng.whole(client.depth)); n > 0; n--) {
						requests.push(s);
					}
				});
			} else {
				for (let n = rng.whole(client.visits * client.depth); n > 0; n--) {
					requests.push(visited[Math.floor(rng.random() * visited.length)]);
				}
			}
			metrics.visited(client, visited.length);
			requests.forEach(s => {
				const abusive = rng.random() < client.bad,
					flagged = rng.random() < (abusive ? config.detection : config.falsePositive);
				let credential = client.credentials.get(s),
					outcome = BLOCKED,
					type = null;

				// the client's hidden Credential state at this site, kept from day to day while they keep visiting
				if (credential === undefined) {
					credential = {credits: 0, anchor: -1, count: 0, seen: epoch};
					client.credentials.set(s, credential);
				}
				credential.seen = epoch;

				// without a usable Credential, Redeem & Issue one from an Endorsement the site accepts
				if (credential.credits < cost) {
					const anchor = redeem(client, s, anchors);
					if (anchor !== null) {
						credential.credits = sites.credits[s];
						credential.anchor = anchor.id;
						metrics.redemption(client, s, anchor);
					}
				}

				// present the Credential, where a request the site's other signals flag is refused and the hidden state penalised
				if (credential.credits >= cost) {
					type = anchors[credential.anchor].type;
					credential.count++;
					if (flagged) {
						if (config.penalty === "zero") {
							credential.credits = 0;
						} else if (config.penalty === "half") {
							credential.credits = Math.floor(credential.credits / 2);
						}
					} else {
						credential.credits -= cost;
						outcome = SMOOTH;
					}

				// with no token, the site falls back on a CAPTCHA, a degraded experience or silent rejection (architecture §2.1), as its sternness decides
				} else if (!flagged) {
					const roll = rng.random();
					if (roll < sites.friction[s]) {
						outcome = rng.random() < (client.automated ? config.captchaBot : config.captchaHuman) ? FRICTION : BLOCKED;
					} else if (roll < sites.friction[s] + sites.degraded[s]) {
						outcome = !abusive || rng.random() < config.degradedLeak ? DEGRADED : BLOCKED;
					}
				}
				metrics.request(client, s, abusive, outcome, type);
			});
		});

		// count each context's presentations, then forget the Credentials of sites the client did not visit today
		clients.forEach(client => {
			client.credentials.forEach((credential, s) => {
				if (credential.count > 0) {
					metrics.context(credential.count);
				}
				if (credential.seen < epoch) {
					client.credentials.delete(s);
				} else {
					credential.count = 0;
				}
			});
		});
		metrics.endEpoch(epoch);
		postMessage({type: "epoch", epoch, snapshot: metrics.snapshot()});

		// yield so a stop or a new run can be received
		await new Promise(resolve => setTimeout(resolve, 0));
	}
	if (current === id) {
		postMessage({type: "done", epoch});
	}
};

// start a run, or stop the one in progress
self.addEventListener("message", e => {
	current++;
	if (e.data.command === "run") {
		run(e.data.settings, current);
	}
});
