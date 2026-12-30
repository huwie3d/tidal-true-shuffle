import React from "react";

import { ReactiveStore } from "@luna/core";
import { LunaButtonSetting, LunaSetting, LunaSettings } from "@luna/ui";

export const settings = await ReactiveStore.getPluginStorage("TrueShuffle", { resetAt: 80, shortcut: "Ctrl+Alt+T" });

export const PLAYED_PREFIX = "TrueShuffle.played.";

/** Forget the songs heard, for every playlist */
const resetHistory = () => {
	for (const key of Object.keys(localStorage)) if (key.startsWith(PLAYED_PREFIX)) localStorage.removeItem(key);
};

/** "Ctrl+Alt+T" style label for a keydown, or undefined for a modifier alone */
const shortcutOf = (event: React.KeyboardEvent) => {
	if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return undefined;
	const parts = [];
	if (event.ctrlKey) parts.push("Ctrl");
	if (event.altKey) parts.push("Alt");
	if (event.shiftKey) parts.push("Shift");
	if (event.metaKey) parts.push("Meta");
	parts.push(event.code.startsWith("Key") ? event.code.slice(3) : event.code);
	return parts.join("+");
};

export const Settings = () => {
	const [resetAt, setResetAt] = React.useState(settings.resetAt);
	const [shortcut, setShortcut] = React.useState(settings.shortcut ?? "Ctrl+Alt+T");
	const [done, setDone] = React.useState(false);
	return (
		<LunaSettings>
			<LunaSetting title={`Reset at ${resetAt}%`} desc="Share of a playlist to hear before its history starts over. 0% starts over on every click">
				<input
					type="range"
					min={0}
					max={100}
					value={resetAt}
					onChange={(event) => setResetAt((settings.resetAt = Number(event.target.value)))}
					style={{ marginLeft: "auto", width: 200, accentColor: "#e5262c" }}
				/>
			</LunaSetting>
			<LunaSetting title="Shortcut" desc="Click the field and press a key combination to start True Shuffle on the open playlist. Add Shift to also clear its history. Backspace clears it">
				<input
					type="text"
					readOnly
					value={shortcut}
					placeholder="None"
					onKeyDown={(event) => {
						event.preventDefault();
						event.stopPropagation();
						const next = event.key === "Backspace" || event.key === "Delete" ? "" : shortcutOf(event);
						if (next !== undefined) setShortcut((settings.shortcut = next));
					}}
					style={{ marginLeft: "auto", width: 200, textAlign: "center" }}
				/>
			</LunaSetting>
			<LunaButtonSetting
				title="Reset history"
				desc="Forget the songs already heard, in every playlist"
				onClick={() => {
					resetHistory();
					setDone(true);
				}}
			>
				{done ? "Done" : "Reset"}
			</LunaButtonSetting>
		</LunaSettings>
	);
};
