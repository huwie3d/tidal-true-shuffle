import React from "react";

import { ReactiveStore } from "@luna/core";
import { LunaButtonSetting, LunaSetting, LunaSettings, LunaSwitchSetting } from "@luna/ui";

export const settings = await ReactiveStore.getPluginStorage("TrueShuffle", { resetAt: 80, pureShuffle: false, shortcut: "Ctrl+Alt+T" });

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
	const [pureShuffle, setPureShuffle] = React.useState(settings.pureShuffle);
	const [done, setDone] = React.useState(false);
	return (
		<LunaSettings>
			<LunaSwitchSetting
				title="Pure Fisher-Yates"
				desc="Fully random. The same artist can play twice in a row."
				tooltip="Pure Fisher-Yates"
				checked={pureShuffle}
				onChange={(_: unknown, checked: boolean) => setPureShuffle((settings.pureShuffle = checked))}
			/>
			<LunaSetting title={`Repeat after ${resetAt}%`} desc="Heard songs come back after this much is played.">
				<input
					type="range"
					min={0}
					max={100}
					value={resetAt}
					onChange={(event) => setResetAt((settings.resetAt = Number(event.target.value)))}
					style={{ marginLeft: "auto", width: 200, accentColor: "#e5262c" }}
				/>
			</LunaSetting>
			<LunaSetting title="Shortcut" desc="Click, then press your keys. Shift also clears history.">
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
				title="Clear history"
				desc="Songs you've heard can play again."
				onClick={() => {
					resetHistory();
					setDone(true);
				}}
			>
				{done ? "Cleared" : "Clear"}
			</LunaButtonSetting>
		</LunaSettings>
	);
};
