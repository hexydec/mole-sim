# MoLE Simulator: findings

What the MoLE Simulator suggests about deploying MoLE (Moderation of unLinkable Endorsements), as described in draft-jms-mole-architecture-01, draft-jms-mole-protocols-00 and draft-jms-mole-http-transport-00.

## Method

63 scenarios were run, changing one control at a time from the defaults, then in combinations. The defaults are:

- 5,000 users, a million websites and 15 issuers, over 30 simulated days.
- Website popularity follows a Zipf curve: the top 10 websites get 20% of visits, and the top 1% get 68%.
- A typical user visits 10 websites a day (median 8, heaviest 10% 21 or more). 70% of those websites are habitual, the same every day; the rest are picked afresh each day by popularity.
- A user makes about 2 requests on each website they visit.
- Each issuer gives a user 2 Endorsements a day, and each Credential allows 20 requests.
- Websites' own abuse detection catches half of abusive requests.

The model and every default are described in the [README](../README.md).

Measures used below:

- **Exclusion** is the share of legitimate requests that were degraded or blocked, averaged over the last 10 days so the first days (when nobody holds a Credential yet) are left out.
- **Abuse admitted** is the share of abusive requests let through, averaged over the same days.
- **Effective anonymity set** is how many issuers a redemption could equally well have come from (2 to the power of the entropy of the issuers redemptions came from).
- **HHI** is the Herfindahl–Hirschman index of redemptions by issuer, from 0 (spread evenly) to 10,000 (one issuer).
- **X × E** is the bound from architecture §9.1: credits per Credential multiplied by the Endorsements an abuser holds in a day. It is a theoretical maximum, not the abuse that actually got through.

**How precise the figures are:** rerunning the defaults with other random seeds moves typical adults' figures by about 0.2 points, but the smaller user groups by up to 2 points. So differences of a couple of points for children, the unbanked or delegated agents are noise. 5,000 and 50,000 users give the same results, as do 100, 10,000 and a million websites, so the users act as a sample of any population.

These are results from a model, not predictions. The direction of each effect is fairly robust. The exact numbers depend on assumptions the drafts don't fix, mainly attacker budgets, the cost of fake Endorsements, and how well websites detect abuse by other means.

## 1. In most settings MoLE doesn't reduce abuse; abusers just carry tokens

Across most settings, abuse admitted stays at about **48%**, close to the rate websites' own detection lets through. Meanwhile **98% of admitted abuse carried a valid token.** Abusers can buy fake Endorsements from the laxest issuer for about 0.1 per admitted request, so they always hold tokens, and the token stops meaning "probably legitimate".

Sternness, how hard websites lean on the signal, makes **no difference to abuse** in that state. It only adds exclusion:

| Sternness | Typical adults excluded | Children | Unbanked | Delegated agents | Abuse admitted |
|---|---|---|---|---|---|
| 0 (CAPTCHA fallback) | 1.4% | 2.0% | 2.0% | 16.1% | 48.2% |
| 0.5 (degraded) | 9.5% | 21.9% | 23.5% | 22.6% | 47.9% |
| 1 (blocked) | 9.5% | 22.1% | 23.2% | 22.6% | 47.0% |

Delegated agents are excluded even at sternness 0. They are automated, so they fail the CAPTCHA that websites fall back on without a token. The gentlest fallback is still hostile to legitimate automation.

## 2. Issuer strictness only works if every issuer is strict

Strictness does nothing until fake Endorsements cost more than attackers will pay, and then the effect builds quickly:

| Strictness | Abuse admitted | X × E | Attacker cost per admitted request |
|---|---|---|---|
| −0.5 | 48.0% | 8,121 | 0.07 |
| Default | 48.1% | 5,274 | 0.11 |
| +0.25 | 40.7% | 1,505 | 0.36 |
| +0.4 | 28.0% | 403 | 0.51 |
| +0.5 | 23.1% | 178 | 0.59 |

Raise the *average* strictness to +0.5 but let issuers vary (spread 0.5), and the result depends on luck. Across five random seeds, abuse admitted was 41.8%, 24.2%, 21.3%, 38.4% and 29.0%. The difference is whether one of the 15 issuers happens to be drawn lax enough for attackers to buy from cheaply. It is a weakest-link system, which is the risk architecture §8 raises: "Moderation quality therefore depends on Anchor quality". Because redemption hides which issuer an Endorsement came from, the average quality of issuers doesn't decide the outcome; the worst one does.

A **compromised issuer** has the same effect. With strict issuers, compromising the largest issuer of any kind returns abuse to 47.8%, and it makes **no difference which kind**. A compromised ID issuer, the strictest kind, does exactly as much damage as a compromised CAPTCHA issuer, because attackers go to whichever one is compromised.

## 3. When MoLE does cut abuse, vulnerable groups pay

With strict issuers, sternness finally starts to work, which shows the real trade-off:

| Strict issuers (+0.5) | Abuse admitted | Typical adults excluded | Children | Unbanked | Delegated agents |
|---|---|---|---|---|---|
| Sternness 0 | 25.6% | 1.4% | 2.0% | 2.1% | 16.2% |
| Sternness 1 | 9.1% | 9.8% | 22.6% | 23.6% | 22.8% |

Strict issuers alone cut abuse by about half at little cost to legitimate users. Leaning hard on the signal cuts it by nearly two thirds again, but multiplies exclusion seven to elevenfold. Children and the unbanked lose more than a fifth of their requests. Even typical adults lose nearly a tenth, because heavy browsers run out of Endorsements on new websites.

## 4. How people browse drives exclusion, not how many websites use MoLE

Each website needs its own Credential. A habitual website's Credential carries over from day to day, so its credits last; every new website needs a fresh Endorsement. Exclusion therefore depends on how many different websites a person visits, and how many of them are new:

| Browsing | Typical adults excluded | Children | Delegated agents | Endorsements redeemed per user per day |
|---|---|---|---|---|
| 10 websites a day, 70% habitual (default) | 6.3% | 14.0% | 20.0% | 3.1 |
| 5 websites a day | 3.1% | 9.3% | 13.2% | 1.8 |
| 30 websites a day | 13.8% | 21.1% | 25.9% | 5.9 |
| 10 a day, 30% habitual | 18.3% | 31.5% | 48.9% | 3.9 |
| 10 a day, 95% habitual | 1.9% | 5.7% | 4.1% | 1.9 |
| 30 a day, 30% habitual | **33.2%** | **40.8%** | **59.0%** | 5.5 |
| 30 a day, 95% habitual | 3.2% | 8.9% | 5.6% | 5.1 |

How *deeply* people browse matters too. At 6 requests per website instead of 2, typical adults' exclusion rises from 6.3% to 11.1%. Uneven browsing also costs: at the same averages, a wider spread of websites per day (1.5) raises typical adults to 9.6%, and a wider spread of requests per website to 9.0%. Heavy users browse both widely and deeply, so they make the most requests and are also the users who run out of Endorsements.

Doubling Endorsements to 4 a day only partly offsets heavy browsing. At 30 websites a day, it brings typical adults down from 13.8% to 8.7%.

The number of websites using MoLE makes almost no difference: typical adults' exclusion is 5.7% with 100 websites, 6.2% with 10,000 and 6.3% with a million. What counts is the number of different websites each person uses.

In effect, MoLE favours websites people already visit habitually. Someone exploring the web, or a new website trying to attract visitors, meets the most friction. That bears on competition: established websites keep their returning users, and newcomers face users who have run out of Endorsements for the day.

## 5. Privilege, and how unequal it is, decides who is hit hardest

| | Typical adults | Children | Unbanked |
|---|---|---|---|
| Default | 6.3% | 14.0% | 14.6% |
| Privilege −0.3 | 10.7% | 36.8% | 28.2% |
| Privilege −0.3, sternness 1 | 16.6% | **58.9%** | **46.0%** |
| Privilege +0.3 | 5.9% | 11.7% | 5.7% |
| Same average, privilege spread 0 | 5.9% | 13.2% | 11.5% |
| Same average, privilege spread 0.8 | 10.2% | 23.5% | 23.3% |

Keeping the average privilege the same but making it more unequal nearly doubles exclusion for children and the unbanked. An average can look fine while a tail of users is shut out.

Few users have no issuer at all: 0.5% at the defaults, and 4.2% with privilege 0.3 lower. Exclusion comes mostly from users having **too few Endorsements for the websites they use**. Users with low privilege have relationships with fewer issuers, so they get fewer Endorsements and run out first.

## 6. Scarcity is a blunt tool

| Endorsements per issuer per day | Typical adults excluded | Children | Delegated agents | Abuse admitted |
|---|---|---|---|---|
| 0.5 | 18.6% | 26.6% | 34.4% | 47.8% |
| 1 | 11.7% | 19.9% | 26.1% | 47.9% |
| 2 (default) | 6.3% | 14.0% | 20.0% | 48.1% |
| 4 | 2.9% | 8.3% | 12.8% | 48.1% |
| 8 | 1.5% | 4.1% | 6.3% | 48.4% |

Cutting Endorsements makes no difference to abuse, because attackers buy their tokens. Scarcity only bites legitimate users. Uneven allowances do the same harm: a spread of 1.5 at the same average gives 19.4% exclusion for typical adults.

Credits per Credential (X) behave the same way. At X = 5 instead of 20, typical adults' exclusion rises to 11.5% while abuse is unchanged. Letting X vary between websites (spread 1) costs as much, because websites with a very low X shut people out.

## 7. Privacy depends on many similar-sized issuers, and any compromise destroys it

| | Effective anonymity set | HHI | Top 3 issuers' share |
|---|---|---|---|
| 4 issuers | 2.5 | 5,336 | 95% |
| 15 issuers (default) | 7.0 | 2,208 | 71% |
| 40 issuers | 16.7 | 1,054 | 44% |
| 40 issuers, whale weighting 3 | 5.1 | 3,472 | 79% |
| 15 issuers, whale weighting 0 | 7.9 | 1,810 | 71% |
| Any issuer compromised | about 4 | about 4,400–5,100 | 77–79% |

Issuer count and whale weighting affect **only** privacy and concentration, not abuse or exclusion. So the privacy benefit of hiding the issuer depends on a market of many similar-sized issuers. Forty issuers dominated by a few whales protect privacy less well than fifteen of even size.

A compromised issuer also hurts every honest user's privacy, not just security: the attackers' flood of redemptions from one issuer collapses the anonymity set.

## 8. Abusers concentrating on targets changes where abuse lands, not how much

Admitted abuse is 47.9% whether abusers target 1 website or 20. Abusers in the model pick their targets by popularity, so across popularity bands each band's admitted traffic is about 16–25% abusive, roughly in proportion to traffic. Because MoLE hides which presentations come from the same user, a website being targeted can't tell that much of its traffic comes from a few abusers.

## Conclusions: will MoLE work?

On the model's evidence, MoLE works at reducing friction, does not work at stopping abuse as drafted, and its biggest risk is websites using it as a gate.

### Reducing friction for ordinary users: yes

This is MoLE's stated primary goal (architecture §2.1): users with no history should not face repeated CAPTCHAs. Used softly, where a missing token only means a CAPTCHA, typical adults, children and the unbanked lose just 1.4–2% of their requests, and users holding a token skip the CAPTCHA altogether. The exception is delegated agents, which still lose 16% of their requests because they cannot pass the CAPTCHA fallback.

### Stopping abuse: not as drafted

Abuse got through at about 48% in almost every scenario, close to what websites' own detection achieves alone, and 98% of the abuse that got through carried a valid token. The reasons are structural, not a matter of tuning:

- **It is a weakest-link system.** Redemption hides which issuer an Endorsement came from, so a website cannot tell good issuers from bad. Attackers buy from the cheapest issuer a website accepts, so one lax or compromised issuer undoes all the strict ones, whatever kind it is.
- **The drafts leave this open.** Architecture §8 says "Moderation quality therefore depends on Anchor quality", but offers no way to measure issuer quality or to drop a bad issuer.
- **Scarcity does not help.** Fewer Endorsements or fewer credits per Credential hurt legitimate users and made no difference to abuse, because attackers buy their tokens.

MoLE cut abuse substantially, from 48% to 9%, only when every issuer was strict, none was compromised and websites leaned on the signal hard. The ecosystem cannot guarantee that combination, and a website cannot verify it.

### Using it as a gate: harm without the benefit

Without strict issuers, leaning on the signal makes no difference to abuse; it only excludes people. Children and the unbanked lose more than a fifth of their requests, and heavy or exploratory browsers run out of Endorsements on new websites. The drafts describe the signal as "one input among several", but nothing in the protocol stops a website requiring it, and the HTTP transport draft allows a 401 for a missing token.

Exclusion depends less on how many websites adopt MoLE than on how people use the web. Habitual browsing is cheap and exploring is expensive, which tilts the web towards websites people already use.

### Privacy: only with many similar-sized issuers

Hiding the issuer protects users only when there are many issuers of similar size. A market dominated by a few large issuers, which is the usual pattern, shrinks the effective anonymity set to a handful, and a single compromise collapses it for everyone. Issuer pluralism matters for privacy but does nothing for abuse.

### Verdict

MoLE looks workable as a **friction reducer**: a privacy-preserving "this user is probably fine, skip the CAPTCHA". It does not work as an **anti-abuse control** unless the issuer-quality problem is solved, and it would be harmful as an **access gate**.

### What would change the verdict

1. **A way to judge or drop issuers without breaking anonymity.** This is the open issue in architecture §8, and the decisive one, because it is the only remedy for the weakest link.
2. **Normative text against hard gating**, such as a requirement that a missing token must not cause outright denial, so that the low-quality signal stays one.
3. **Allowances that match how people browse**, since each new website costs an Endorsement and exploratory browsing is penalised.
4. **A separate route for delegated agents**, as architecture §2.2 suggests, because the CAPTCHA fallback shuts them out.

## Caveats

- The roughly 48% abuse ceiling comes straight from the detection rate assumed for websites' own checks.
- Attackers are assumed to have enough budget to buy fake Endorsements at default costs.
- An abuser's daily volume is tied to the browsing settings: they send what their own browsing would, websites per day × requests per website. So heavier browsing settings also mean more abuse than attackers' budgets can cover with tokens. That is why abuse admitted falls to about 40% at 30 websites a day or 6 requests per website; it is a side effect of the model, not a benefit of MoLE.
- Delegated agents are modelled as automated, so they fail CAPTCHAs as bots do.
- The user groups are fixed in the model; only their averages and spreads can be shifted.
- An epoch is taken to be a day, and a Credential is dropped after a day without a visit.
- The model only covers what the drafts define, so a future mechanism for judging issuer quality (architecture §8) could change finding 2.
