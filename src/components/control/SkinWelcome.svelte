<script lang="ts">
	import {
		SKIN_OPTIONS,
		type Skin,
		getSkin,
		setSkin,
	} from "@utils/skin";
	import { onMount } from "svelte";

	let dlg = $state<HTMLDialogElement>();

	/** 首次进入才问一次：选过就再也不弹 */
	function shouldAsk(): boolean {
		if (getSkin() !== null) {
			return false;
		}
		// 用 ?skin= 直接预览时，不必再问
		try {
			const param = new URL(window.location.href).searchParams.get("skin");
			if (param === "endfield" || param === "sekai" || param === "classic") {
				return false;
			}
		} catch {
			// 忽略
		}
		return true;
	}

	function choose(skin: Skin) {
		setSkin(skin);
		dlg?.close();
	}

	onMount(() => {
		if (!shouldAsk()) {
			return;
		}
		// 等首屏稳定再问，避免和入场动效抢注意力
		const timer = window.setTimeout(() => {
			if (!dlg?.open) {
				dlg?.showModal();
			}
		}, 450);
		return () => window.clearTimeout(timer);
	});
</script>

<dialog
	bind:this={dlg}
	class="skin-welcome"
	aria-labelledby="skin-welcome-title"
	oncancel={(event) => {
		// 按 Esc 等于"先用原样式"，不反复打扰
		event.preventDefault();
		choose("classic");
	}}
>
	<div class="skin-welcome-card">
		<div class="skin-welcome-head">
			<span class="skin-welcome-eyebrow">// STYLE</span>
			<h2 class="skin-welcome-title" id="skin-welcome-title">选择界面样式</h2>
		</div>

		<p class="skin-welcome-desc">
			三套外观随时可以在顶栏切换，选择只记在这台设备上。
		</p>

		<div class="skin-welcome-options">
			{#each SKIN_OPTIONS as option (option.id)}
				<button
					type="button"
					class="skin-welcome-option"
					onclick={() => choose(option.id)}
				>
					<span
						class="skin-welcome-swatch skin-welcome-swatch--{option.id}"
					></span>
					<span class="skin-welcome-name">
						{option.name}
						<span class="skin-welcome-tag">{option.tag}</span>
					</span>
					<span class="skin-welcome-note">{option.note}</span>
				</button>
			{/each}
		</div>

		<div class="skin-welcome-foot">
			<span>之后随时可以再切</span>
			<button
				type="button"
				class="skin-welcome-skip"
				onclick={() => choose("classic")}
			>
				先用原样式
			</button>
		</div>
	</div>
</dialog>
