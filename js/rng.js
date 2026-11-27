// a seeded random number generator, so a run with the same seed and settings gives the same result
export default seed => {
	let state = seed >>> 0;

	// mulberry32, returns a float from 0 up to 1
	const random = () => {
			state = (state + 0x6D2B79F5) >>> 0;
			let t = state;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		},

		// a standard normal value by the Box-Muller transform
		normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()),

		// a gamma distributed value by the Marsaglia-Tsang method, boosting shapes under 1
		gamma = shape => {
			let result;
			if (shape < 1) {
				result = gamma(shape + 1) * Math.pow(random(), 1 / shape);
			} else {
				const d = shape - 1 / 3,
					c = 1 / Math.sqrt(9 * d);
				while (result === undefined) {
					const x = normal(),
						v = Math.pow(1 + c * x, 3),
						u = random();
					if (v > 0 && Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) {
						result = d * v;
					}
				}
			}
			return result;
		},

		// a value from 0 to 1 spread around the mean, where a higher concentration keeps it closer
		beta = (mean, concentration) => {
			const a = gamma(mean * concentration),
				b = gamma((1 - mean) * concentration);
			return a / (a + b);
		},

		// an index picked in proportion to the weights, given their running totals
		weighted = cumulative => {
			const target = random() * cumulative[cumulative.length - 1];
			let low = 0,
				high = cumulative.length - 1;
			while (low < high) {
				const mid = (low + high) >> 1;
				if (cumulative[mid] > target) {
					high = mid;
				} else {
					low = mid + 1;
				}
			}
			return low;
		},

		// a value from 0 to 1 averaging the mean, all at the mean when the spread is 0, splitting towards 0 and 1 as it nears 1
		spreadBeta = (mean, spread) => {
			let result = mean;
			if (spread > 0) {
				const centre = Math.min(0.999, Math.max(0.001, mean));
				result = beta(centre, 1 / (spread * spread) - 1);
			}
			return result;
		},

		// a positive value averaging the mean, all at the mean when the spread is 0, where the spread is the coefficient of variation
		spreadGamma = (mean, spread) => {
			let result = mean;
			if (spread > 0 && mean > 0) {
				const shape = 1 / (spread * spread);
				result = gamma(shape) * mean / shape;
			}
			return result;
		},

		// a whole number averaging the value, rounding up by chance in proportion to its fraction
		whole = value => Math.floor(value) + (random() < value - Math.floor(value) ? 1 : 0);

	return {random, beta, weighted, spreadBeta, spreadGamma, whole};
};

// the running totals of a list of weights, for picking from with weighted()
export const cumulate = weights => {
	let total = 0;
	return weights.map(weight => total += weight);
};

// Zipf-like weights, where a higher skew gives more of the total to the first items
export const zipf = (count, skew) => Array.from({length: count}, (item, i) => 1 / Math.pow(i + 1, skew));
