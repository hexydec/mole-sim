import {cumulate, zipf} from "./rng.js";
import {clamp} from "./population.js";

// what an attacker pays for an Endorsement from a compromised Anchor, which grants without limit (architecture §10.1)
const compromisedCost = 0.01,

	// the most Endorsements one attacker buys in an epoch, to bound the work of a run
	purchaseLimit = 500,

	// how sharply the chance of passing an Anchor's criteria rises as privilege passes its minimum
	steepness = 0.08,

	// whether a client passes an Anchor type's criteria, more likely the further their privilege is above its minimum
	passes = (client, type, rng) => rng.random() < 1 / (1 + Math.exp((type.minPrivilege - client.priv) / steepness)),

	// add an Anchor whose strictness spreads around its type's, shifted by the setting, which sets how often it refuses abusive clients and what a fake Endorsement costs, from 0.01 when lax to 100 when strict
	add = (anchors, settings, index, name, weight, site, rng) => {
		const strictness = rng.spreadBeta(clamp(settings.anchors[index].strictness + settings.strictness), settings.strictnessSpread);
		anchors.push({
			id: anchors.length,
			type: index,
			name: name,
			weight: weight,
			site: site,
			vetting: strictness,
			cost: 0.01 * Math.pow(10, 4 * strictness),
			compromised: false
		});
		return anchors.length - 1;
	};

// how many of the issuers each shared type gets, shared evenly in the order of the types
export const issuerCounts = settings => {
	const issuers = Math.max(1, Math.round(settings.issuers)),
		shared = settings.anchors.filter(type => !type.perSite);
	return new Map(shared.map((type, i) => [type.key, Math.floor(issuers / shared.length) + (i < issuers % shared.length ? 1 : 0)]));
};

// create the shared Anchors of each type, weighted towards the largest by the whale setting, where each site's own Anchor is only created when a client relates to it
export const createAnchors = (settings, rng) => {
	const anchors = [],
		counts = issuerCounts(settings),
		types = settings.anchors.map((type, index) => {
			const weights = type.perSite ? [] : zipf(counts.get(type.key), settings.whales),
				ids = weights.map((weight, i) => add(anchors, settings, index, type.name + " " + (i + 1), weight, -1, rng));
			return {ids, cumulative: cumulate(weights)};
		});
	return {anchors, types, own: new Map(), shared: anchors.length};
};

// give each client a relationship with one shared Anchor of each type whose criteria they pass and their cohort does not rule out, and with the own Anchor of each site they visit habitually
export const relate = (clients, cohorts, settings, issuers, rng) => {
	const {anchors, types, own} = issuers;
	clients.forEach(client => {
		const excluded = cohorts[client.cohort].excluded;
		settings.anchors.forEach((type, index) => {
			if (!excluded.includes(type.key)) {
				if (!type.perSite) {
					if (types[index].ids.length && passes(client, type, rng)) {
						client.relations.push(types[index].ids[rng.weighted(types[index].cumulative)]);
					}
				} else {
					client.habitual.forEach(site => {
						if (passes(client, type, rng)) {
							if (!own.has(site)) {
								own.set(site, add(anchors, settings, index, "Site " + (site + 1), 1, site, rng));
							}
							client.relations.push(own.get(site));
						}
					});
				}
			}
		});
	});
};

// each Anchor grants its scarce Endorsements to the clients it trusts (architecture §4), then attackers buy more from the cheapest Anchor any site accepts (§9.1)
export const grant = (clients, anchors, buyable, rng, metrics) => {
	clients.forEach(client => {
		let held = 0;
		client.endorsements = new Map();

		// the client's allowance from each of their relationships, refused in proportion to how abusive the Anchor finds them
		client.relations.forEach(id => {
			const count = rng.whole(client.allowance);
			if (count > 0 && rng.random() >= anchors[id].vetting * client.bad) {
				client.endorsements.set(id, count);
				held += count;
			}
		});

		// Sybil Endorsements bought with the attacker's budget, from one of the cheapest Anchors picked by market share
		if (client.sybil > 0) {
			let cost = Infinity,
				cheapest = [];
			buyable.forEach(id => {
				const price = anchors[id].compromised ? compromisedCost : anchors[id].cost;
				if (price < cost) {
					cost = price;
					cheapest = [id];
				} else if (price === cost) {
					cheapest.push(id);
				}
			});
			if (cheapest.length) {
				const id = cheapest[rng.weighted(cumulate(cheapest.map(item => anchors[item].weight)))],
					count = Math.min(purchaseLimit, Math.floor(client.sybil * client.bad / cost));
				if (count > 0) {
					client.endorsements.set(id, (client.endorsements.get(id) || 0) + count);
					held += count;
					metrics.spend(count * cost);
				}
			}
		}
		metrics.endorsed(client, held);
	});
};

// compromise the largest Anchor of a type, after which it sells Endorsements without limit (architecture §10.1)
export const compromise = (key, settings, anchors) => {
	const index = settings.anchors.findIndex(type => type.key === key),
		largest = anchors.filter(anchor => anchor.type === index).sort((a, b) => b.weight - a.weight)[0];
	if (largest) {
		largest.compromised = true;
	}
};

// redeem one of the client's Endorsements from an Anchor the site accepts, which is every shared Anchor and its own, giving the Anchor or null when none is held
export const redeem = (client, site, anchors) => {
	let found = null;
	for (const [id, count] of client.endorsements) {
		if (found === null && (anchors[id].site === -1 || anchors[id].site === site)) {
			found = anchors[id];
			if (count > 1) {
				client.endorsements.set(id, count - 1);
			} else {
				client.endorsements.delete(id);
			}
		}
	}
	return found;
};
