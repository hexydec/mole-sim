// Anchor types, from the ways the drafts say an Anchor may establish trust, each with the privilege its criteria need and how strict it typically is
export const anchorTypes = [
	{
		key: "account",
		name: "Account login",
		note: "Strong authentication such as a login (architecture §1)",
		minPrivilege: 0.2,
		strictness: 0.3
	},
	{
		key: "payment",
		name: "Payment",
		note: "The user has made a payment (architecture §2.1)",
		minPrivilege: 0.45,
		strictness: 0.6
	},
	{
		key: "id",
		name: "ID credential",
		note: "A legacy credential such as an mdoc proved with Longfellow (protocols §4.2)",
		minPrivilege: 0.55,
		strictness: 0.9
	},
	{
		key: "captcha",
		name: "CAPTCHA",
		note: "Weak authentication such as solving a CAPTCHA (architecture §1)",
		minPrivilege: 0,
		strictness: 0.1
	},
	{
		key: "own",
		name: "Site's own trust",
		note: "The Moderator establishes trust itself, endorsement type 0x0001 (protocols §3)",
		perSite: true,
		minPrivilege: 0.1,
		strictness: 0.5
	}
];

// cohorts of the population, where badness is the chance each request is abusive, privilege the access to Anchors, depth a multiple of the requests made on each website visited, and visits a multiple of the websites visited a day
export const cohorts = [
	{key: "adults", name: "Typical adults", share: 55, badness: 0.03, privilege: 0.65, depth: 1, visits: 1, automated: false, sybil: 0, excluded: []},
	{key: "privacy", name: "Privacy-conscious adults", share: 8, badness: 0.02, privilege: 0.7, depth: 1, visits: 1, automated: false, sybil: 0, excluded: ["account"]},
	{key: "children", name: "Children", share: 14, badness: 0.05, privilege: 0.3, depth: 1.25, visits: 1, automated: false, sybil: 0, excluded: ["payment", "id"]},
	{key: "unbanked", name: "Unbanked / digitally excluded", share: 10, badness: 0.03, privilege: 0.15, depth: 0.85, visits: 0.6, automated: false, sybil: 0, excluded: ["payment"]},
	{key: "agents", name: "Delegated agents", share: 4, badness: 0.05, privilege: 0.6, depth: 1, visits: 3, automated: true, sybil: 0, excluded: []},
	{key: "abusers", name: "Abusive humans", share: 6, badness: 0.7, privilege: 0.55, depth: 2, visits: 1, automated: false, sybil: 5, excluded: []},
	{key: "bots", name: "Bot farms", share: 3, badness: 0.95, privilege: 0.4, depth: 15, visits: 1, automated: true, sybil: 50, excluded: []}
];

// the settings of a run, where an epoch is a day and each spread is 0 for everyone at the average, the cohorts and anchors are copied in by defaults()
const base = {
	seed: 1,
	clients: 5000,
	issuers: 15,
	epochs: 30,
	whales: 1,
	strictness: 0,
	strictnessSpread: 0,
	endorsements: 2,
	endorsementsSpread: 0.5,
	compromise: "",
	badnessShift: 0,
	badnessSpread: 0.3,
	privilegeShift: 0,
	privilegeSpread: 0.3,
	targets: 3,
	targetsSpread: 0.5,
	visits: 10,
	visitsSpread: 0.8,
	habit: 0.7,
	habitSpread: 0.2,
	depth: 2,
	depthSpread: 0.5,
	sites: {
		count: 1000000,
		skew: 1,
		credits: 20,
		creditsSpread: 0,
		cost: 1,
		penalty: "zero",
		sternness: 0.3,
		sternnessSpread: 0,
		detection: 0.5,
		falsePositive: 0.01,
		captchaHuman: 0.95,
		captchaBot: 0.3,
		degradedLeak: 0.3,
		contextLimit: 10
	}
};

// a fresh copy of the default settings
export const defaults = () => structuredClone({
	...base,
	cohorts: cohorts,
	anchors: anchorTypes
});
