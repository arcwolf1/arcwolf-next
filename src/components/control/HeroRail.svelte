<script lang="ts">
	/**
	 * 主界面右侧的竖排按钮。
	 * 顶栏在首页被藏起来之后，主题和样式的开关就挪到这里。
	 */
	import {
		DEFAULT_SKIN,
		SKIN_CHANGE_EVENT,
		SKIN_LABELS,
		type Skin,
		getSkin,
		nextSkin,
		setSkin,
	} from "@utils/skin";
	import { DARK_MODE, LIGHT_MODE } from "@constants/constants";
	import { getStoredTheme, setTheme } from "@utils/setting-utils";
	import { onMount } from "svelte";

	let isDark = $state(false);
	let skin = $state<Skin>(DEFAULT_SKIN);

	onMount(() => {
		isDark = getStoredTheme() === DARK_MODE;
		skin = getSkin() ?? DEFAULT_SKIN;

		const onChange = (event: Event) => {
			const detail = (event as CustomEvent<{ skin: Skin }>).detail;
			if (detail?.skin) {
				skin = detail.skin;
			}
		};
		window.addEventListener(SKIN_CHANGE_EVENT, onChange);
		return () => window.removeEventListener(SKIN_CHANGE_EVENT, onChange);
	});

	function toggleTheme() {
		isDark = !isDark;
		setTheme(isDark ? DARK_MODE : LIGHT_MODE);
	}

	function cycleSkin() {
		skin = nextSkin(skin);
		setSkin(skin);
	}

	function toTop() {
		window.scrollTo({ top: 0, behavior: "smooth" });
	}
</script>

<div class="skin-rail" role="group" aria-label="页面设置">
	<button
		type="button"
		class="skin-rail-btn"
		onclick={toggleTheme}
		title={isDark ? "切换到浅色" : "切换到深色"}
		aria-label={isDark ? "切换到浅色" : "切换到深色"}
	>
		{#if isDark}
			<svg viewBox="0 0 24 24" aria-hidden="true"
				><path
					fill="currentColor"
					d="M12 18a6 6 0 1 1 0-12a6 6 0 0 1 0 12m0-2a4 4 0 1 0 0-8a4 4 0 0 0 0 8M11 1h2v3h-2zm0 19h2v3h-2zM3.5 4.9l1.4-1.4l2.1 2.1l-1.4 1.4zm13.5 13.5l1.4-1.4l2.1 2.1l-1.4 1.4zM1 11h3v2H1zm19 0h3v2h-3zM3.5 19.1l2.1-2.1l1.4 1.4l-2.1 2.1zM17 6.9l2.1-2.1l1.4 1.4l-2.1 2.1z"
				/></svg
			>
		{:else}
			<svg viewBox="0 0 24 24" aria-hidden="true"
				><path
					fill="currentColor"
					d="M12.1 22q-2.1 0-3.95-.8t-3.225-2.175T2.75 15.8T1.95 11.9q0-2.125.8-3.962T4.925 4.7T8.15 2.525T12.1 1.7q.75 0 1.475.1t1.375.35q-1.05.9-1.65 2.15t-.6 2.7q0 2.7 1.9 4.6t4.6 1.9q.45 0 .875-.05t.825-.2q-.5 3.5-3.15 5.7T12.1 22"
				/></svg
			>
		{/if}
	</button>

	<button
		type="button"
		class="skin-rail-btn"
		onclick={cycleSkin}
		title="切换界面样式"
		aria-label="切换界面样式"
	>
		<span class="skin-rail-label" aria-hidden="true">{SKIN_LABELS[skin]}</span>
	</button>

	<button
		type="button"
		class="skin-rail-btn"
		onclick={toTop}
		title="回到顶部"
		aria-label="回到顶部"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"
			><path fill="currentColor" d="M12 4l8 8h-5v8h-6v-8H4z" /></svg
		>
	</button>
</div>
