/**
 * 看板娘的自举模块。
 *
 * 为什么不用 Svelte 岛：站点用 swup 无刷新换页，换页后容器里的节点是新的，
 * 但 Astro 不会重新水合这些岛——结果就是"首页有模型，点进别的页面就没了"。
 * 所以这里不依赖水合，改成在 document 上监听换页事件，节点没了就重新挂。
 */
import { live2dConfig } from "@/config";
import { getSkin } from "@utils/skin";

import { initMizuki, type MizukiController } from "./mizuki";

let controller: MizukiController | null = null;

function isSekai(): boolean {
	return (
		document.documentElement.getAttribute("data-skin") === "sekai" ||
		getSkin() === "sekai"
	);
}

function boot(): void {
	const host = document.getElementById("mizuki-root");
	if (!host) {
		return;
	}
	// 同一个节点已经挂过就不再重复挂（否则会叠出第二块画布）
	if (host.dataset.mizukiBooted === "1" && controller) {
		return;
	}
	if (!isSekai()) {
		return;
	}

	controller?.destroy();
	controller = initMizuki(host, live2dConfig);
	host.dataset.mizukiBooted = controller ? "1" : "0";
}

/** 启动：首屏挂一次，之后每次换页/切样式都重新对一遍 */
export function startMizuki(): void {
	if (typeof window === "undefined") {
		return;
	}
	boot();

	// swup 3 用 contentReplaced，4 用 page:view；两个都听，重复触发由上面的守卫拦掉
	document.addEventListener("swup:contentReplaced", boot);
	document.addEventListener("swup:page:view", boot);
	window.addEventListener("skinchange", boot);
}
