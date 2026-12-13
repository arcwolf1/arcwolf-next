/**
 * Umami 浏览量水合。
 *
 * 数据由 oddmisc 注入的浏览器 runtime（window.oddmisc）负责取，它自己处理分享链接
 * 鉴权（x-umami-share-token / x-umami-share-context）和 localStorage 缓存。
 * 这里只做三件事：
 *   1. 等 runtime 就绪（它是 head 里的内联脚本，可能比本模块晚执行）
 *   2. 把占位符填成真实数字
 *   3. Swup 换页只替换 #swup-container，换页后重新扫一遍
 *
 * 约定的标记（容器内 .umami-views-value 是数字落点）：
 *   [data-umami-page-views="/posts/xxx/"]  文章浏览量
 *   [data-umami-site-views]                站点总浏览量
 *   [data-umami-summary]                   个人卡：浏览量 X · 访问次数 Y
 */

type UmamiStats = {
	pageviews?: number | { value?: number };
	visitors?: number | { value?: number };
	visits?: number | { value?: number };
};

type UmamiClient = {
	getStats: (path?: string) => Promise<UmamiStats>;
	getSiteStats: () => Promise<UmamiStats>;
};

const CLIENT_TIMEOUT = 6000;
const CLIENT_POLL = 250;
const DONE_ATTR = "data-umami-done";

let clientPromise: Promise<UmamiClient | null> | null = null;

function getClient(): UmamiClient | null {
	const holder = window as unknown as { oddmisc?: Partial<UmamiClient> };
	if (holder.oddmisc && typeof holder.oddmisc.getStats === "function") {
		return holder.oddmisc as UmamiClient;
	}
	return null;
}

function waitForClient(): Promise<UmamiClient | null> {
	const ready = getClient();
	if (ready) {
		return Promise.resolve(ready);
	}

	if (!clientPromise) {
		clientPromise = new Promise((resolve) => {
			const startedAt = Date.now();
			const poll = () => {
				const client = getClient();
				if (client) {
					resolve(client);
					return;
				}
				if (Date.now() - startedAt > CLIENT_TIMEOUT) {
					clientPromise = null;
					resolve(null);
					return;
				}
				window.setTimeout(poll, CLIENT_POLL);
			};
			poll();
		});
	}

	return clientPromise;
}

/** umami 有的版本给的是数字，有的是 { value } */
function readNumber(value: UmamiStats["pageviews"]): number {
	if (typeof value === "number") {
		return value;
	}
	if (value && typeof value.value === "number") {
		return value.value;
	}
	return 0;
}

function formatNumber(value: number): string {
	const locale = document.documentElement.lang || "zh-CN";
	try {
		return value.toLocaleString(locale);
	} catch {
		return String(value);
	}
}

function valuesTarget(el: HTMLElement): HTMLElement {
	return el.querySelector<HTMLElement>(".umami-views-value") ?? el;
}

function finish(el: HTMLElement, text: string, reveal = true): void {
	valuesTarget(el).textContent = text;
	if (reveal) {
		el.classList.remove("hidden");
	}
	el.setAttribute(DONE_ATTR, "1");
}

async function hydratePageViews(client: UmamiClient): Promise<void> {
	const nodes = Array.from(
		document.querySelectorAll<HTMLElement>(
			`[data-umami-page-views]:not([${DONE_ATTR}])`,
		),
	);

	const byPath = new Map<string, HTMLElement[]>();
	for (const node of nodes) {
		const path = node.dataset.umamiPageViews?.trim();
		if (!path) {
			continue;
		}
		const group = byPath.get(path);
		if (group) {
			group.push(node);
		} else {
			byPath.set(path, [node]);
		}
	}

	await Promise.all(
		Array.from(byPath, async ([path, targets]) => {
			try {
				const stats = await client.getStats(path);
				const views = formatNumber(readNumber(stats.pageviews));
				for (const el of targets) {
					finish(el, views);
				}
			} catch (error) {
				console.warn("[umami] 文章浏览量获取失败:", path, error);
			}
		}),
	);
}

async function hydrateSiteViews(client: UmamiClient): Promise<void> {
	const nodes = Array.from(
		document.querySelectorAll<HTMLElement>(
			`[data-umami-site-views]:not([${DONE_ATTR}])`,
		),
	);
	if (nodes.length === 0) {
		return;
	}

	try {
		const stats = await client.getSiteStats();
		const views = formatNumber(readNumber(stats.pageviews));
		const visits = formatNumber(readNumber(stats.visits));

		for (const el of nodes) {
			if (el.hasAttribute("data-umami-summary")) {
				const viewsLabel = el.dataset.labelViews ?? "浏览量";
				const visitsLabel = el.dataset.labelVisits ?? "访问次数";
				finish(el, `${viewsLabel} ${views} · ${visitsLabel} ${visits}`);
			} else {
				finish(el, views);
			}
		}
	} catch (error) {
		console.warn("[umami] 站点浏览量获取失败:", error);
	}
}

let hydrating = false;

/** 扫一遍页面上所有占位符，已填过的（换页后残留的侧栏）跳过 */
export async function hydrateUmamiViews(): Promise<void> {
	if (hydrating) {
		return;
	}

	const hasPending = document.querySelector(
		`[data-umami-page-views]:not([${DONE_ATTR}]), [data-umami-site-views]:not([${DONE_ATTR}])`,
	);
	if (!hasPending) {
		return;
	}

	hydrating = true;
	try {
		const client = await waitForClient();
		if (!client) {
			// runtime 没注入（例如没配分享链接），把占位符藏起来，别留半截文本
			document
				.querySelectorAll<HTMLElement>(
					`[data-umami-page-views]:not([${DONE_ATTR}])`,
				)
				.forEach((el) => el.classList.add("hidden"));
			return;
		}

		await Promise.all([
			hydratePageViews(client),
			hydrateSiteViews(client),
		]);
	} finally {
		hydrating = false;
	}
}

function schedule(): void {
	void hydrateUmamiViews();
}

if (typeof window !== "undefined") {
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", schedule, { once: true });
	} else {
		schedule();
	}

	// Swup 换页（swup v4 在 document 上派发 swup:page:view），Astro 的 ClientRouter 用 astro:page-load
	document.addEventListener("swup:page:view", schedule);
	document.addEventListener("astro:page-load", schedule);
}
