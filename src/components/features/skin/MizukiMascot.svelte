<script lang="ts">
	/**
	 * 看板娘挂载点。
	 * 具体逻辑（欢迎词、点击、按钮、拖拽、收起）在 src/scripts/mizuki.ts，
	 * 参数来自 config.ts 的 live2dConfig。
	 */
	import { live2dConfig } from "@/config";
	import { initMizuki, type MizukiController } from "@/scripts/mizuki";
	import { SKIN_CHANGE_EVENT, getSkin } from "@utils/skin";
	import { onDestroy, onMount } from "svelte";

	let host = $state<HTMLDivElement>();
	let controller: MizukiController | null = null;

	/** 首帧脚本已经把属性写在 <html> 上了，比 localStorage 更早可用 */
	function isSekai() {
		return (
			document.documentElement.getAttribute("data-skin") === "sekai" ||
			getSkin() === "sekai"
		);
	}

	function boot() {
		if (controller || !host || !isSekai()) {
			return;
		}
		controller = initMizuki(host, live2dConfig);
	}

	onMount(() => {
		boot();
		const onChange = () => boot();
		window.addEventListener(SKIN_CHANGE_EVENT, onChange);
		return () => window.removeEventListener(SKIN_CHANGE_EVENT, onChange);
	});

	onDestroy(() => {
		controller?.destroy();
		controller = null;
	});
</script>

<div
	class="skin-mizuki"
	class:pos-right={live2dConfig.position === "right"}
	class:hidden-mobile={live2dConfig.hiddenOnMobile}
	bind:this={host}
	aria-hidden="true"
></div>
