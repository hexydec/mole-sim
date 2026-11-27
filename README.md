# MoLE Simulator

A browser simulation of what might happen if MoLE (Moderation of unLinkable Endorsements) is deployed. You set how many users, websites and issuers there are, and the averages and spreads of how users, issuers and websites behave. Then you watch the effect on exclusion, abuse, privacy and concentration over 30 simulated days.

- **[Run the simulation](https://hexydec.github.io/mole-sim/)**
- **[Read the findings](reports/findings.md)**: what the simulation suggests, and whether MoLE will work

It models these drafts, which are individual drafts and not yet the work of a chartered working group:

- [draft-jms-mole-architecture-01](https://datatracker.ietf.org/doc/draft-jms-mole-architecture/)
- [draft-jms-mole-protocols-00](https://datatracker.ietf.org/doc/draft-jms-mole-protocols/)
- [draft-jms-mole-http-transport-00](https://datatracker.ietf.org/doc/draft-jms-mole-http-transport/)

The simulator models only what the drafts describe. Mechanisms the drafts leave open are not modelled: the drafts have no way to report back on Anchor quality (arch. §8) and no refresh period for credits. The drafts give almost no numeric parameters. The page has only the controls listed below, and every other number is a fixed default set in `js/config.js`.

## Running it

The simulator is a static page with no build step and no server code, so it runs from GitHub Pages or any web server. Serve the folder and open `index.html`. Opening the file directly from disk does not work, because browsers will not start a module Web Worker from a `file://` address.

The simulation runs in a Web Worker in the browser. The charts are drawn by [Apache ECharts](https://echarts.apache.org/) 6.1.0, loaded from jsDelivr, and their definitions are in `js/charts.js`. The values of the controls are saved in the page address, so you can share a scenario by its link.

## Controls

Each control that sets an average has a spread beneath it. At a spread of 0, every user, issuer or website gets exactly the average. Wider spreads scatter the values but keep the same average:

- Values between 0 and 1 are drawn from a beta distribution. The spread runs from 0 up to 0.9; near the top, values pile up at 0 and 1.
- Counts are drawn from a gamma distribution, where the spread is the coefficient of variation. Each value is rounded up or down at random in proportion to its fraction, so the average holds.

| Control | Setting | What it changes |
|---|---|---|
| Users (sample) | `clients` | The number of simulated users, shared between the fixed cohorts below. Users only affect each other through issuer market share, so the results are proportions and a sample of 50,000 stands for a population of any size. |
| Websites | `sites.count` | The number of websites, a million by default, modelled in full. Each one is a Moderator, and can vouch for its own regular users. |
| Issuers | `issuers` | The number of Anchors, shared evenly across account login, payment, ID credential and CAPTCHA in that order, so 15 gives 4, 4, 4 and 3. |
| Weighting towards the whales | `whales` | The Zipf skew of market share within each kind of issuer. At 0 the shares are equal. Higher values give more of the users, and more of the attackers' purchases, to the largest issuer. |
| How strict issuers are, and spread | `strictness`, `strictnessSpread` | Shifts every kind's typical strictness, spread across issuers. See Strictness below. |
| Endorsements per user per day, and spread | `endorsements`, `endorsementsSpread` | Each user's allowance from each issuer they have a relationship with, spread across users. This is the scarcity of arch. §4. |
| Compromise an issuer | `compromise` | The largest issuer of the chosen kind is compromised a third of the way through the run (arch. §10.1). |
| How bad users are, and spread | `badnessShift`, `badnessSpread` | Shifts every cohort's badness, spread across users. |
| How privileged users are, and spread | `privilegeShift`, `privilegeSpread` | Shifts every cohort's privilege, spread across users. |
| Websites each user visits per day, and spread | `visits`, `visitsSpread` | The number of different websites a user visits each day, each needing its own Credential. Delegated agents visit three times as many and the unbanked 0.6 times as many. |
| Share that are habitual, and spread | `habit`, `habitSpread` | The share of those websites that are the same every day. The rest are picked afresh each day by popularity. |
| Requests per website visited, and spread | `depth`, `depthSpread` | The page loads a user makes on each website they visit in a day, at least one. A user's daily requests are their websites times their depth, so heavy users are heavy in both. Children browse 1.25 times as deeply and the unbanked 0.85 times. |
| Websites each abuser targets, and spread | `targets`, `targetsSpread` | Users in abusive cohorts send all their requests to this many websites, picked by popularity once at the start. They send what their own browsing would, websites per day times depth, about 40 a day for abusive humans and 300 for bot farms at the defaults, all at their targets, so concentrating changes where abuse lands but not how much is sent. |
| How concentrated traffic is | `sites.skew` | The steepness of the popularity curve. The website at popularity rank r gets visits in proportion to 1/r^skew, a Zipf curve: a few websites take a large share and the rest form a long tail. At 0 every website is equally popular. |
| How sternly the signal is used, and spread | `sites.sternness`, `sites.sternnessSpread` | Each website's sternness, spread across websites. See Sternness below. |
| Credits per Credential, and spread | `sites.credits`, `sites.creditsSpread` | Each website's X, spread across websites. |

## The model

| Simulator | Draft | Assumption |
|---|---|---|
| **Cohorts**: each has a share, a badness and a privilege | not in the drafts | Badness is the chance each request is abusive. Privilege is how easily a client passes an Anchor's criteria. Cohorts whose average badness is 0.5 or more count as abusive. |
| **Anchor types** | arch. §1, §2.1; protocols §3, §4.2 | Account login (arch. §1), payment (§2.1), ID credential via Longfellow (protocols §4.2), CAPTCHA (arch. §1), and the site's own trust, endorsement type 0x0001 (protocols §3). |
| **Market share** | not in the drafts | Within each type, Anchors take clients by Zipf weights set by the whale control. Each client has a relationship with at most one Anchor of each type. |
| **Strictness** | arch. §8: "Moderation quality therefore depends on Anchor quality" | Each kind has a typical strictness: CAPTCHA 0.1, account 0.3, site's own 0.5, payment 0.6, ID 0.9. Each Anchor refuses a client with a probability of strictness × badness. A fake Endorsement costs 0.01 × 10^(4 × strictness), so it runs from 0.01 for the laxest Anchor to 100 for the strictest. |
| **Epoch** | protocols: one nullifier per epoch | An epoch is one day. |
| **Allowance per day** | arch. §4: Endorsements are scarce | Each relationship grants the client their allowance each day. Endorsements expire at the end of the day. |
| **Browsing** | not in the drafts | Each user has a fixed set of habitual websites, picked by popularity, and tops them up with new websites each day. A user makes their depth of requests on each of the day's websites. |
| **Site's own trust** | protocols §3 | A user can have the site's own trust only with the websites they visit habitually, passing its criteria by privilege like any other Anchor. |
| **Sybil budget** | arch. §9.1 | Each day, attackers buy extra Endorsements from the cheapest Anchor that every website accepts. When several are equally cheap, they pick one by market share. |
| **Compromise** | arch. §10.1 | A compromised Anchor sells Endorsements at 0.01 each with no limit. Each attacker buys at most 500 per day, which bounds the run time. |
| **Anchor Set** | arch. §5, protocols §4.1 | Every site accepts every shared Anchor, plus its own. |
| **Credits X and cost** | protocols §5.1 (ACT) | Redeeming an Endorsement gives a Credential with the site's X credits. Each presentation spends one. The drafts define no refresh period, so credits only go down; when they run out, the client redeems another Endorsement. A Credential is kept while the user visits the website every day, and dropped after a day without a visit. |
| **Detection and false positives** | arch. §2.1: "one input among several" | These stand for the site's other signals. A flagged request is refused, and if it carried a Credential, the credits are revoked. |
| **Sternness** | arch. §2.1; http: 401 and 403 | Without a token, a request meets a CAPTCHA at 0, a degraded experience at 0.5, and silent rejection at 1. These are the three kinds of friction arch. §2.1 names. Values in between mix them. |
| **Presentations per context** | arch. §11.5 | Each client-and-site pair is one context per day. Every presentation reveals at least one bit. |

## Reading the results

- **Visits and redemptions**: the average number of websites a legitimate user visited, and Endorsements they redeemed, per day.
- **Exclusion**: legitimate requests from cohorts whose average badness is under 0.5. A request counts as excluded if it was degraded or blocked. The first days are higher because no client holds a Credential yet.
- **Abuse**: abusive requests let through, including those that got past a CAPTCHA or slipped through degraded service. X × E is the bound from arch. §9.1, using the average number of Endorsements held by each abusive client in a day. "Where abuse lands" shows the abusive share of admitted requests for websites in each popularity band: the top 10, then each tenfold step down the ranks.
- **Anonymity**: 2^entropy of the Anchors that redemptions came from, pooled across the websites in each popularity band and weighted by redemptions, shown against the nominal size of the Anchor Set. Each website's own trust counts as one Anchor, since a website only sees its own. Pooling keeps the figure steady when a small sample of users is spread over many websites.
- **Concentration**: the Herfindahl–Hirschman index of each day's redemptions by Anchor across all websites, from 0 to 10,000, and the share of redemptions taken by the three largest Anchors.
