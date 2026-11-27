import {cumulate, zipf} from "./rng.js";

// how a site treats a request without a token as sternness rises: a CAPTCHA at 0, degraded service at 0.5, blocked at 1
export const policy = sternness => {
	const friction = Math.max(0, 1 - 2 * sternness),
		blocked = Math.max(0, 2 * sternness - 1);
	return {friction, degraded: 1 - friction - blocked, blocked};
};

// create the sites in order of popularity, their visits falling away by rank on a Zipf curve, each with its own sternness and Credential credits spread around the averages, kept in typed arrays so a million sites stay small
export const createSites = (settings, rng) => {
	const config = settings.sites,
		count = Math.max(1, Math.round(config.count)),
		friction = new Float32Array(count),
		degraded = new Float32Array(count),
		credits = new Float32Array(count);
	for (let i = 0; i < count; i++) {
		const treatment = policy(rng.spreadBeta(config.sternness, config.sternnessSpread));
		friction[i] = treatment.friction;
		degraded[i] = treatment.degraded;
		credits[i] = Math.max(1, rng.whole(rng.spreadGamma(config.credits, config.creditsSpread)));
	}
	return {count, cumulative: cumulate(zipf(count, config.skew)), friction, degraded, credits};
};

// add sites picked by popularity until there are the number wanted, giving up after enough tries that the unpopular sites left are too rare to find
const fill = (chosen, count, sites, rng) => {
	const target = Math.min(count, sites.count),
		limit = target * 50;
	let tries = 0;
	while (chosen.size < target && tries < limit) {
		chosen.add(rng.weighted(sites.cumulative));
		tries++;
	}
	return [...chosen];
},

	// pick a number of different sites by popularity
	pick = (count, sites, rng) => fill(new Set(), count, sites, rng);

// give each client the sites they visit every day, and each client of an abusive cohort a few sites to concentrate all their requests on
export const browse = (clients, cohorts, sites, settings, rng) => {
	clients.forEach(client => {
		if (cohorts[client.cohort].abusive) {
			client.targets = pick(Math.max(1, rng.whole(rng.spreadGamma(settings.targets, settings.targetsSpread))), sites, rng);
		} else {
			client.habitual = pick(rng.whole(client.visits * client.habit), sites, rng);
		}
	});
};

// the sites a client visits today: an abuser's targets, or the client's habitual sites topped up with new ones picked by popularity
export const today = (client, sites, rng) => client.targets === null ? fill(new Set(client.habitual), client.visits, sites, rng) : client.targets;
