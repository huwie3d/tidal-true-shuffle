import { Tracer, type LunaUnload } from "@luna/core";
import { MediaItem, Playlist, PlayState, redux, TidalApi } from "@luna/lib";

import { PLAYED_PREFIX, settings } from "./Settings";
import { followsOrder, shuffle, spread } from "./shuffle";

export { Settings } from "./Settings";

export const { trace, errSignal } = Tracer("[TrueShuffle]");
export const unloads = new Set<LunaUnload>();

const LABEL = "True Shuffle";
// TIDAL's own shuffle button, in the languages the text fallback knows
const SHUFFLE_TEXT = /^(shuffle|aléatoire|aleatorio|aleatório|zufall|zufallswiedergabe|casuale|shuffle all)$/i;

let unloaded = false;
unloads.add(() => void (unloaded = true));

async function loadEntries(uuid: redux.ItemId): Promise<any[]> {
	// limit=-1 is the whole playlist. The unique parameter avoids an outdated cached copy
	const url = `https://desktop.tidal.com/v1/playlists/${uuid}/items?${TidalApi.queryArgs()}&limit=-1&_=${Date.now()}`;
	const response = await fetch(url, { headers: await TidalApi.getAuthHeaders() });
	if (!response.ok) throw new Error(`TIDAL answered ${response.status} ${response.statusText}`);
	return (await response.json()).items ?? [];
}

// #region Queue
// TIDAL's queue list lags with thousands of rows, so it gets the shuffled order one batch at a time
const BATCH = 50;
const REFILL_BELOW = 20;
const STORAGE_KEY = "TrueShuffle.order";

type Song = [id: redux.ItemId, type: redux.ContentType];
type Order = { uuid: redux.ItemId; pending: Song[]; queued: redux.ItemId[] };

// Saved, so the order carries on after TIDAL restarts
let order: Order | undefined;
try {
	order = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") ?? undefined;
} catch {}
const save = () => {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
	} catch (err) {
		trace.warn("Couldn't save the shuffle order", err);
	}
};

const takeBatch = (current: Order) => {
	const songs = current.pending.splice(0, BATCH);
	current.queued.push(...songs.map(([id]) => id));
	save();
	return songs;
};

// Make sure the queue list has titles and covers for these songs
async function loadDetails(songs: Song[]) {
	for (const [id, type] of songs) {
		if (unloaded) return;
		const stored = (<any>redux.store.getState()).content?.mediaItems?.[id];
		if (stored === undefined) await MediaItem.fromId(id, type).catch(trace.warn.withContext("Loading song details"));
	}
}

// Songs already heard, per playlist, so a new click doesn't bring them back
// Once the share of the playlist set in the settings has been heard, the next click starts over
const playedKey = (uuid: redux.ItemId) => `${PLAYED_PREFIX}${uuid}`;
const loadPlayed = (uuid: redux.ItemId): Set<string> => {
	try {
		return new Set(JSON.parse(localStorage.getItem(playedKey(uuid)) ?? "[]"));
	} catch {
		return new Set();
	}
};
const savePlayed = (uuid: redux.ItemId, played: Set<string>) => {
	try {
		localStorage.setItem(playedKey(uuid), JSON.stringify([...played]));
	} catch (err) {
		trace.warn("Couldn't save the played songs", err);
	}
};
// False once the user plays something else, or the same playlist the normal way
function isActive() {
	if (order === undefined) return false;
	const { elements, currentIndex } = PlayState.playQueue;
	const upcoming = elements.slice(currentIndex, currentIndex + 11).map((el: redux.PlayQueueElement) => el.mediaItemId);
	return followsOrder(upcoming, order.queued);
}

function markPlayed() {
	const playing = redux.store.getState().playbackControls.playbackContext?.actualProductId;
	if (order === undefined || playing === undefined || !isActive()) return;
	// Only songs this shuffle put in the queue
	if (!order.queued.some((id) => String(id) === String(playing))) return;
	const played = loadPlayed(order.uuid);
	played.add(String(playing));
	savePlayed(order.uuid, played);
}

function refill() {
	if (order === undefined || order.pending.length === 0 || !isActive()) return;
	const { elements, currentIndex } = PlayState.playQueue;
	if (elements.length - currentIndex - 1 >= REFILL_BELOW) return;
	const context = { type: "playlist" as const, id: order.uuid };
	const songs = takeBatch(order);
	redux.actions["playQueue/ADD_LAST"]({ context, mediaItemIds: songs.map(([id]) => id) });
	loadDetails(songs);
}
redux.intercept("playbackControls/MEDIA_PRODUCT_TRANSITION", unloads, () =>
	void setTimeout(() => {
		markPlayed();
		refill();
	}),
);
// #endregion

// Start the first song. PLAY can be lost while TIDAL is still loading it, so ask again until it plays
async function startPlayback() {
	PlayState.moveTo(0);
	for (let attempt = 0; attempt < 6 && !unloaded; attempt++) {
		PlayState.play();
		await new Promise((resolve) => setTimeout(resolve, 500));
		const state = redux.store.getState().playbackControls;
		if (state.playbackState === "PLAYING" || state.desiredPlaybackState !== "PLAYING") return;
	}
	trace.msg.err("True Shuffle: the queue is ready but playback didn't start");
}

async function trueShuffle(uuid: redux.ItemId) {
	const entries = await loadEntries(uuid);
	if (unloaded) return;

	// One of each song, without the ones TIDAL can no longer stream
	const unique = new Map<redux.ItemId, any>();
	for (const entry of entries) {
		if (entry.item?.id !== undefined && entry.item.streamReady !== false && entry.item.allowStreaming !== false) unique.set(entry.item.id, entry);
	}
	if (unique.size === 0) throw new Error("Nothing playable in this playlist");

	// Leave out what has been heard, until the reset share of the playlist has been
	let played = loadPlayed(uuid);
	let remaining = [...unique].filter(([id]) => !played.has(String(id)));
	// Counted on the songs still in the playlist, so removed ones don't weigh in
	if (unique.size - remaining.length >= (unique.size * settings.resetAt) / 100) {
		played = new Set();
		savePlayed(uuid, played);
		remaining = [...unique];
	}

	const artistsOf = (entry: any): unknown[] => (entry.item.artists ?? [entry.item.artist]).flatMap((artist: any) => artist?.id ?? []);
	// Fisher-Yates, then artists spaced out unless the pure setting is on
	const shuffled = shuffle(remaining.map(([, entry]) => entry));
	const songs = (settings.pureShuffle ? shuffled : spread(shuffled, artistsOf)).map((entry): Song => [entry.item.id, entry.type]);
	order = { uuid, pending: songs, queued: [] };
	const first = takeBatch(order);

	// Only this batch's details go into TIDAL's memory. Thousands of them would stay there until it restarts
	redux.actions["content/LAZY_LOAD_MEDIA_ITEMS_SUCCESS"]({ items: Object.fromEntries(first.map(([id]) => [id, unique.get(id)])) });
	await loadDetails(first.slice(0, 1));
	if (unloaded) return;

	// TIDAL's own shuffle must be off, or it reorders the queue
	PlayState.setShuffle(false);
	redux.actions["playQueue/ADD_NOW"]({
		context: { type: "playlist", id: uuid },
		mediaItemIds: first.map(([id]) => id),
		fromIndex: 0,
		overwritePlayQueue: true,
	});
	await startPlayback();
	trace.msg.log(`True Shuffle: ${songs.length} songs left to hear, out of ${unique.size}`);
	loadDetails(first);
}

// #region Button
let busy = false;
let button: HTMLElement | undefined;
// The TIDAL button ours was copied from
let source: HTMLElement | undefined;

const findShuffleButton = () => {
	const page = document.querySelector(`[data-test="playlist-page"]`);
	if (page === null) return undefined;
	const byId = page.querySelector<HTMLElement>(`button[data-test="shuffle-all"]`);
	if (byId !== null) return byId;
	return [...page.querySelectorAll<HTMLElement>("button")].find((el) => el !== button && SHUFFLE_TEXT.test(el.textContent?.trim() ?? ""));
};

const textNodeOf = (element: Node) => {
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) return walker.currentNode;
};

const setLabel = (text: string) => {
	const node = button && textNodeOf(button);
	if (node && node.textContent !== text) node.textContent = text;
};

async function run(uuid: redux.ItemId, forget: boolean) {
	if (busy) return;
	busy = true;
	if (forget) savePlayed(uuid, new Set());
	setLabel("Loading...");
	try {
		await trueShuffle(uuid);
	} catch (err) {
		trace.msg.err.withContext("True Shuffle failed")(err);
	} finally {
		busy = false;
		setLabel(LABEL);
	}
}

function onClick(event: Event) {
	event.preventDefault();
	event.stopPropagation();
	const uuid = Playlist.currentUUID;
	// Shift+click forgets what has been heard
	if (uuid !== undefined) void run(uuid, (<MouseEvent>event).shiftKey);
}

// Configurable shortcut (Settings, default Ctrl+Alt+T), so external tools
// (e.g. a Stream Deck key that focuses TIDAL and sends the keys) can start
// True Shuffle without clicking the red button. Adding Shift also clears
// the playlist history, like Shift+click.
const onShortcut = (event: KeyboardEvent) => {
	const shortcut = settings.shortcut?.trim();
	if (!shortcut || event.repeat) return;
	const parts = shortcut.split("+").map((part) => part.trim().toLowerCase());
	const key = parts[parts.length - 1];
	const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
	if (event.code.toLowerCase() !== code.toLowerCase()) return;
	if (event.ctrlKey !== parts.includes("ctrl") || event.altKey !== parts.includes("alt") || event.metaKey !== parts.includes("meta")) return;
	// Shift is the reset variant, unless the shortcut itself includes it
	const reset = event.shiftKey && !parts.includes("shift");
	if (event.shiftKey !== parts.includes("shift") && !reset) return;
	const target = event.target as HTMLElement | null;
	if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
	event.preventDefault();
	event.stopPropagation();
	// The open playlist, or from any other page the last one shuffled
	const uuid = Playlist.currentUUID ?? order?.uuid;
	if (uuid === undefined) trace.msg.err("True Shuffle: open a playlist first");
	else void run(uuid, reset);
};
window.addEventListener("keydown", onShortcut, true);
unloads.add(() => window.removeEventListener("keydown", onShortcut, true));

const RED = "#e5262c";
const paint = (element: HTMLElement | SVGElement, styles: Record<string, string>, on: boolean) => {
	for (const [property, value] of Object.entries(styles)) {
		if (on) element.style.setProperty(property, value, "important");
		else element.style.removeProperty(property);
	}
};

// The shuffle icon in the player bar
const findPlayerShuffle = () =>
	document.querySelector<HTMLElement>(`button[data-test="shuffle"]`) ??
	// Otherwise it is the button left of "previous"
	document.querySelector(`button[data-test="previous"]`)?.previousElementSibling;

let paintedPlayer: HTMLElement | undefined;
const paintPlayer = (on: boolean) => {
	const found = <HTMLElement | undefined>(findPlayerShuffle() ?? undefined);
	const paintIcon = (element: HTMLElement, red: boolean) => {
		paint(element, { color: RED }, red);
		for (const icon of element.querySelectorAll("svg")) paint(icon, { color: RED }, red);
	};
	if (paintedPlayer && paintedPlayer !== found) paintIcon(paintedPlayer, false);
	paintedPlayer = found;
	if (found) paintIcon(found, on);
};

// Keep a copy of TIDAL's shuffle button right after it, also when TIDAL redraws the page
function update() {
	const active = isActive();
	paintPlayer(active);
	const shuffleButton = findShuffleButton();
	if (shuffleButton === undefined) {
		button?.remove();
		return;
	}
	if (button === undefined || source !== shuffleButton) {
		button?.remove();
		source = shuffleButton;
		// A copy has the same classes and icon, but none of TIDAL's click handling
		button = <HTMLElement>shuffleButton.cloneNode(true);
		button.removeAttribute("data-test");
		button.removeAttribute("id");
		button.removeAttribute("aria-label");
		button.addEventListener("click", onClick);
		setLabel(busy ? "Loading..." : LABEL);
	}
	if (shuffleButton.nextElementSibling !== button) shuffleButton.after(button);

	// Red with white text while this playlist is playing through True Shuffle
	paint(button, { "background-color": RED, color: "#fff" }, active && String(order?.uuid) === String(Playlist.currentUUID));
}

const timer = setInterval(update, 500);
unloads.add(() => {
	clearInterval(timer);
	button?.remove();
	paintPlayer(false);
});
update();
// #endregion
