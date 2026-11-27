// the outcomes of a request, in the order they are counted
export const SMOOTH = 0,
	FRICTION = 1,
	DEGRADED = 2,
	BLOCKED = 3;

const outcomeNames = ["Smooth", "Friction", "Degraded", "Blocked"],
	buckets = [[1, "1"], [5, "2–5"], [10, "6–10"], [20, "11–20"], [50, "21–50"], [Infinity, "51+"]],

	// round a value for sending to the charts
	round = (value, places = 2) => Math.round(value * Math.pow(10, places)) / Math.pow(10, places),

	// a share as a percentage, or null when there is nothing to share
	percent = (part, whole) => whole > 0 ? round(100 * part / whole) : null,

	// the popularity band of a site by its rank, the top 10, then each tenfold step down
	band = site => site < 10 ? 0 : Math.floor(Math.log10(site + 1) - 1e-9),

	// the name of each band, by the ranks it covers
	bandName = (index, count) => index === 0 ? "Top 10" : (Math.pow(10, index) + 1).toLocaleString() + "–" + Math.min(count, Math.pow(10, index + 1)).toLocaleString();

// collect what happens in a run, and turn it into chart rows and headline figures
export default (settings, cohorts, clients, anchors, sites) => {
	const legit = cohorts.map((cohort, index) => index).filter(index => !cohorts[index].abusive),
		types = settings.anchors,
		shared = anchors.filter(anchor => anchor.site === -1).length,
		good = cohorts.map(() => [0, 0, 0, 0]),
		deciles = Array.from({length: 10}, () => [0, 0]),
		contexts = buckets.map(() => 0),
		typeRedemptions = types.map(() => 0),
		flows = new Map(),
		series = {exclusion: [], abuse: [], anonymity: [], concentration: []},
		totals = {abusive: 0, admitted: 0, tokenAdmitted: 0, spend: 0, endorsements: 0, abuserEpochs: 0, contexts: 0, overLimit: 0, visits: 0, redemptions: 0, clientDays: 0},
		bandAdmitted = Array.from({length: band(sites.count - 1) + 1}, () => [0, 0]),
		bandRedemptions = bandAdmitted.map(() => new Map()),
		anchorRedemptions = new Map(),
		unvouched = clients.filter(client => !cohorts[client.cohort].abusive && client.relations.length === 0).length,
		legitClients = legit.reduce((sum, index) => sum + cohorts[index].count, 0);
	let epochGood = cohorts.map(() => [0, 0]),
		epochAbuse = [0, 0];

	return {

		// count a request's outcome against its site, then against its cohort and privilege for legitimate requests and against abuse otherwise
		request: (client, site, abusive, outcome, source) => {
			if (outcome !== BLOCKED) {
				bandAdmitted[band(site)][abusive ? 1 : 0]++;
			}
			if (abusive) {
				totals.abusive++;
				if (outcome === BLOCKED) {
					epochAbuse[1]++;
				} else {
					totals.admitted++;
					epochAbuse[0]++;
					if (source !== null) {
						totals.tokenAdmitted++;
					}
				}
			} else {
				const excluded = outcome >= DEGRADED ? 1 : 0,
					decile = deciles[Math.min(9, Math.floor(client.priv * 10))],
					key = cohorts[client.cohort].name + "|" + (source === null ? "No token" : types[source].name) + "|" + outcomeNames[outcome];
				good[client.cohort][outcome]++;
				epochGood[client.cohort][0]++;
				epochGood[client.cohort][1] += excluded;
				if (!cohorts[client.cohort].abusive) {
					decile[0]++;
					decile[1] += excluded;
					flows.set(key, (flows.get(key) || 0) + 1);
				}
			}
		},

		// count an Endorsement redeemed at a site, by Anchor, by Anchor type, by legitimate clients, and pooled by popularity band where every site's own Anchor counts as one, as each site sees only its own
		redemption: (client, site, anchor) => {
			const counts = bandRedemptions[band(site)],
				key = anchor.site === -1 ? anchor.id : "own";
			counts.set(key, (counts.get(key) || 0) + 1);
			anchorRedemptions.set(anchor.id, (anchorRedemptions.get(anchor.id) || 0) + 1);
			typeRedemptions[anchor.type]++;
			if (!cohorts[client.cohort].abusive) {
				totals.redemptions++;
			}
		},

		// count the sites a legitimate client visited today
		visited: (client, count) => {
			if (!cohorts[client.cohort].abusive) {
				totals.visits += count;
				totals.clientDays++;
			}
		},

		// count the presentations made in one client and site context today, against the limit a client should keep to (architecture §11.5)
		context: count => {
			contexts[buckets.findIndex(bucket => count <= bucket[0])]++;
			totals.contexts++;
			if (count > settings.sites.contextLimit) {
				totals.overLimit++;
			}
		},

		// count the Endorsements held by an abusive client in an epoch, giving E in the X × E bound
		endorsed: (client, count) => {
			if (cohorts[client.cohort].abusive) {
				totals.endorsements += count;
				totals.abuserEpochs++;
			}
		},

		// add to what attackers have spent on Sybil Endorsements
		spend: amount => {
			totals.spend += amount;
		},

		// close an epoch, working out its exclusion, abuse, anonymity and concentration from what was counted in it
		endEpoch: epoch => {
			const row = {epoch};
			let entropy = 0,
				nominal = 0,
				redeemed = 0;

			// exclusion of each legitimate cohort, and the abuse admitted and blocked
			legit.forEach((index, i) => {
				row["s" + i] = percent(epochGood[index][1], epochGood[index][0]);
			});
			series.exclusion.push(row);
			series.abuse.push({epoch, admitted: epochAbuse[0], blocked: epochAbuse[1]});

			// the effective anonymity set of each band's redemptions, from the entropy of the Anchors they came from, weighted by redemptions, against an Anchor Set of the shared Anchors and the site's own, pooled so a small sample of users still fills it
			bandRedemptions.forEach(counts => {
				const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
				if (total > 0) {
					let h = 0;
					counts.forEach(count => {
						const p = count / total;
						h -= p * Math.log2(p);
					});
					entropy += Math.pow(2, h) * total;
					nominal += (shared + 1) * total;
					redeemed += total;
				}
			});
			series.anonymity.push({
				epoch,
				effective: redeemed ? round(entropy / redeemed) : null,
				nominal: redeemed ? round(nominal / redeemed) : null
			});

			// the Herfindahl-Hirschman index of redemptions by Anchor, and the share of the three largest
			const shares = [...anchorRedemptions.values()].map(count => 100 * count / redeemed).sort((a, b) => b - a);
			series.concentration.push({
				epoch,
				hhi: redeemed ? Math.round(shares.reduce((sum, share) => sum + share * share, 0)) : null,
				top3: redeemed ? round(shares.slice(0, 3).reduce((sum, share) => sum + share, 0)) : null
			});

			// start the next epoch's counts
			epochGood = cohorts.map(() => [0, 0]);
			epochAbuse = [0, 0];
			bandRedemptions.forEach(counts => counts.clear());
			anchorRedemptions.clear();
		},

		// the chart rows and headline figures so far
		snapshot: () => {
			const goodTotal = legit.reduce((sum, index) => sum + good[index].reduce((a, b) => a + b, 0), 0),
				goodExcluded = legit.reduce((sum, index) => sum + good[index][DEGRADED] + good[index][BLOCKED], 0),
				x = settings.sites.credits / Math.max(settings.sites.cost, 0.0001),
				e = totals.abuserEpochs ? totals.endorsements / totals.abuserEpochs : 0,
				last = series.anonymity[series.anonymity.length - 1];
			return {
				kpis: {
					excluded: percent(goodExcluded, goodTotal),
					unvouched: percent(unvouched, legitClients),
					admitted: percent(totals.admitted, totals.abusive),
					tokenAdmitted: percent(totals.tokenAdmitted, totals.admitted),
					x: round(x, 1),
					e: round(e, 1),
					bound: Math.round(x * e),
					costPerAdmitted: totals.admitted ? round(totals.spend / totals.admitted, 3) : null,
					compromised: anchors.filter(anchor => anchor.compromised).length,
					overLimit: percent(totals.overLimit, totals.contexts),
					anonymity: last ? last.effective : null,
					visits: totals.clientDays ? round(totals.visits / totals.clientDays, 1) : null,
					redemptions: totals.clientDays ? round(totals.redemptions / totals.clientDays, 1) : null
				},
				charts: {
					exclusion: {
						series: legit.map(index => cohorts[index].name),
						rows: series.exclusion
					},
					outcomes: {
						rows: legit.map(index => {
							const total = good[index].reduce((a, b) => a + b, 0);
							return {
								cohort: cohorts[index].name,
								smooth: percent(good[index][SMOOTH], total),
								friction: percent(good[index][FRICTION], total),
								degraded: percent(good[index][DEGRADED], total),
								blocked: percent(good[index][BLOCKED], total)
							};
						})
					},
					deciles: {
						rows: deciles.map((decile, i) => ({decile: (i * 10) + "–" + (i * 10 + 10) + "%", excluded: percent(decile[1], decile[0])}))
					},
					abuse: {rows: series.abuse},
					sites: {
						rows: bandAdmitted.map((counts, i) => ({site: bandName(i, sites.count), abuse: percent(counts[1], counts[0] + counts[1]) ?? 0}))
					},
					anonymity: {rows: series.anonymity},
					contexts: {
						rows: buckets.map((bucket, i) => ({bucket: bucket[1], contexts: percent(contexts[i], totals.contexts)}))
					},
					types: {
						rows: types.map((type, i) => ({type: type.name, redemptions: typeRedemptions[i]})).filter(row => row.redemptions > 0)
					},
					concentration: {rows: series.concentration},
					flows: {
						rows: [...flows].map(([key, requests]) => {
							const [cohort, source, outcome] = key.split("|");
							return {cohort, source, outcome, requests};
						})
					}
				}
			};
		}
	};
};
