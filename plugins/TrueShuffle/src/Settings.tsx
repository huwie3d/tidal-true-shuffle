import React from "react";

import { ReactiveStore } from "@luna/core";
import { LunaButtonSetting, LunaSetting, LunaSettings } from "@luna/ui";

export const settings = await ReactiveStore.getPluginStorage("TrueShuffle", { resetAt: 80 });

export const PLAYED_PREFIX = "TrueShuffle.played.";

/** Forget the songs heard, for every playlist */
const resetHistory = () => {
	for (const key of Object.keys(localStorage)) if (key.startsWith(PLAYED_PREFIX)) localStorage.removeItem(key);
};

export const Settings = () => {
	const [resetAt, setResetAt] = React.useState(settings.resetAt);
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
