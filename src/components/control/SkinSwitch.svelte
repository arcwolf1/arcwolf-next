<script lang="ts">
	import {
		DEFAULT_SKIN,
		SKIN_CHANGE_EVENT,
		SKIN_LABELS,
		type Skin,
		getSkin,
		nextSkin,
		setSkin,
		skinLabel,
	} from "@utils/skin";
	import { onMount } from "svelte";

	let current = $state<Skin>(DEFAULT_SKIN);

	onMount(() => {
		current = getSkin() ?? DEFAULT_SKIN;

		// 别处（首次选择框、其它页面的按钮）切换时，这里跟着变
		const onChange = (event: Event) => {
			const detail = (event as CustomEvent<{ skin: Skin }>).detail;
			if (detail?.skin) {
				current = detail.skin;
			}
		};
		window.addEventListener(SKIN_CHANGE_EVENT, onChange);
		return () => window.removeEventListener(SKIN_CHANGE_EVENT, onChange);
	});

	function handleClick() {
		current = nextSkin(current);
		setSkin(current);
	}
</script>

<button
	type="button"
	class="skin-toggle"
	data-skin-toggle
	data-skin-current={current}
	aria-label={`切换界面样式（当前：${skinLabel(current)}）`}
	title={`当前：${skinLabel(current)} · 点击切换`}
	onclick={handleClick}
>
	<span data-skin-label aria-hidden="true">{SKIN_LABELS[current]}</span>
	<span class="skin-toggle-dot" aria-hidden="true"></span>
</button>
