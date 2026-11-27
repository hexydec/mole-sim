// keep a mean inside the range from 0 to 1
export const clamp = value => Math.min(1, Math.max(0, value));

// build the clients from the cohorts, each client's badness, privilege, websites visited and requests on each spread around their cohort's averages, with the Endorsements each issuer allows them per day
export default (settings, rng) => {
	const total = settings.cohorts.reduce((sum, cohort) => sum + Math.max(0, cohort.share), 0) || 1,
		clients = [],
		cohorts = settings.cohorts.map((cohort, index) => {
			const badness = clamp(cohort.badness + settings.badnessShift),
				privilege = clamp(cohort.privilege + settings.privilegeShift),
				count = Math.round(settings.clients * Math.max(0, cohort.share) / total);
			for (let i = 0; i < count; i++) {
				clients.push({
					cohort: index,
					bad: rng.spreadBeta(badness, settings.badnessSpread),
					priv: rng.spreadBeta(privilege, settings.privilegeSpread),
					allowance: rng.spreadGamma(settings.endorsements, settings.endorsementsSpread),
					visits: Math.max(1, rng.whole(rng.spreadGamma(settings.visits * cohort.visits, settings.visitsSpread))),
					habit: rng.spreadBeta(settings.habit, settings.habitSpread),
					depth: rng.spreadGamma(settings.depth * cohort.depth, settings.depthSpread),
					automated: cohort.automated,
					sybil: cohort.sybil,
					habitual: [],
					targets: null,
					relations: [],
					endorsements: new Map(),
					credentials: new Map()
				});
			}
			return {
				name: cohort.name,
				excluded: cohort.excluded,
				abusive: badness >= 0.5,
				count: count
			};
		});
	return {clients, cohorts};
};
