/** Unbiased random integer in [0, max) */
const randomInt = (max: number) => {
	const limit = 2 ** 32 - (2 ** 32 % max);
	const buffer = new Uint32Array(1);
	do crypto.getRandomValues(buffer);
	while (buffer[0] >= limit);
	return buffer[0] % max;
};

/** Fisher-Yates: every order is equally likely */
export const shuffle = <T>(items: readonly T[]) => {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = randomInt(i + 1);
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
};

/**
 * Move items so neighbours share no key (an artist, featurings included), where possible.
 * Each conflicting item is swapped with a random other place where neither item gets a same-key neighbour.
 */
export const spread = <T>(items: readonly T[], keysOf: (item: T) => unknown[]) => {
	const result = [...items];
	const keys = result.map(keysOf);
	const clash = (a: unknown[], b: unknown[]) => a.some((key) => b.includes(key));
	const fits = (own: unknown[], at: number, ignore: number) =>
		[at - 1, at + 1].every((n) => n === ignore || n < 0 || n >= keys.length || !clash(own, keys[n]));

	for (let i = 1; i < result.length; i++) {
		if (!clash(keys[i], keys[i - 1])) continue;
		const start = randomInt(result.length);
		for (let step = 0; step < result.length; step++) {
			const j = (start + step) % result.length;
			// Neighbouring places are skipped, swapping with them cannot separate the pair reliably
			if (Math.abs(i - j) < 2 || clash(keys[j], keys[i]) || !fits(keys[j], i, j) || !fits(keys[i], j, i)) continue;
			[result[i], result[j]] = [result[j], result[i]];
			[keys[i], keys[j]] = [keys[j], keys[i]];
			break;
		}
	}
	return result;
};

/**
 * Whether the queue from the playing song on still follows the shuffled order.
 * At least half of the next steps must match, so a few songs added or removed by hand don't count against it.
 */
export const followsOrder = (upcoming: readonly unknown[], order: readonly unknown[]) => {
	const positions = new Map(order.map((id, i) => [String(id), i]));
	const [playing, ...next] = upcoming.slice(0, 11).map((id) => positions.get(String(id)));
	if (playing === undefined) return false;
	const matches = next.filter((position, i) => {
		const previous = i === 0 ? playing : next[i - 1];
		return previous !== undefined && position === previous + 1;
	}).length;
	return matches * 2 >= next.length;
};
