/**
 * 看板娘（Live2D / moc3）——逻辑照搬站点原来的 Paul_Pio：
 *   欢迎词（按时段或来源）、点击提示、右侧按钮（首页 / 换装 / 关于 / 关闭）、
 *   拖拽、移动端隐藏、关闭后从 localStorage 记住并在角落留一个恢复按钮。
 *
 * 渲染用 oh-my-live2d（自带 Cubism 运行时），因为 Pio 那套 l2d.js 只吃 Cubism 2 的 .moc。
 */
import type { Live2DConfig } from "@/types/config";

type Options = Required<Pick<Live2DConfig, "enable">> & Live2DConfig;

const STORAGE_KEY = "mizukiHidden";

function rand<T>(arr: T[] | T): T {
	return Array.isArray(arr) ? arr[Math.floor(Math.random() * arr.length)] : arr;
}

function isMobile(): boolean {
	const ua = navigator.userAgent.toLowerCase();
	return (
		window.innerWidth < 500 ||
		ua.includes("mobile") ||
		ua.includes("android") ||
		ua.includes("ios")
	);
}

/** 按时段问候，和 Pio 一样的文案逻辑 */
function timeGreeting(): string {
	const hour = new Date().getHours();
	if (hour > 22 || hour <= 5) return "这么晚还不睡？明天的课不上了？";
	if (hour > 5 && hour <= 8) return "早上好。";
	if (hour > 8 && hour <= 11) return "上午好，别一直坐着。";
	if (hour > 11 && hour <= 14) return "中午了，先去吃饭吧。";
	if (hour > 14 && hour <= 17) return "下午容易犯困，起来走两步。";
	if (hour > 17 && hour <= 19) return "傍晚了，外面天色不错。";
	if (hour > 19 && hour <= 21) return "晚上好，今天怎么样？";
	if (hour > 21 && hour <= 23) return "不早了，早点休息。";
	return "你好呀。";
}

export interface MizukiController {
	destroy: () => void;
}

export function initMizuki(
	host: HTMLElement,
	cfg: Options,
): MizukiController | null {
	if (!cfg.enable) {
		return null;
	}

	const models = Array.isArray(cfg.model) ? cfg.model : [cfg.model];
	if (models.length === 0) {
		return null;
	}

	// 手机端直接不出现
	if (cfg.hiddenOnMobile && isMobile()) {
		return null;
	}

	const width = cfg.width ?? 200;
	const height = cfg.height ?? 430;

	/* ---------- DOM ---------- */
	const dialog = document.createElement("div");
	dialog.className = "mizuki-dialog";

	const actions = document.createElement("div");
	actions.className = "mizuki-actions";

	const stage = document.createElement("div");
	stage.className = "mizuki-stage";

	// 动作面板：点"动作"才展开，里面每个按钮对应 model3.json 里的一条 motion
	const motionPanel = document.createElement("div");
	motionPanel.className = "mizuki-motions";

	const restore = document.createElement("button");
	restore.type = "button";
	restore.className = "mizuki-restore";
	restore.textContent = "瑞希";
	restore.title = "叫回看板娘";
	restore.hidden = true;

	host.append(stage, dialog, actions, motionPanel, restore);
	host.style.setProperty("--mizuki-w", `${width}px`);
	host.style.setProperty("--mizuki-h", `${height}px`);

	/* ---------- 说话 ---------- */
	let timer: number | undefined;
	function say(text: string | string[], time = 3200) {
		dialog.textContent = rand(text);
		dialog.classList.add("is-active");
		window.clearTimeout(timer);
		timer = window.setTimeout(() => dialog.classList.remove("is-active"), time);
	}

	/* ---------- 按钮 ---------- */
	let current = 0;
	let viewer: any = null;

	const buttons: { key: string; label: string; title: string; onClick: () => void; onHover?: () => void }[] = [];

	buttons.push({
		key: "home",
		label: "首页",
		title: cfg.dialog?.home ?? "回首页",
		onClick: () => {
			// 已经在首页就滚回顶部，不然点了没反应
			if (location.pathname === "/" || location.pathname === "") {
				window.scrollTo({ top: 0, behavior: "smooth" });
				return;
			}
			const swup = (window as any).swup;
			if (swup?.navigate) {
				try {
					swup.navigate("/");
					return;
				} catch {
					/* 落到下面的兜底 */
				}
			}
			location.href = "/";
		},
		onHover: () => say(cfg.dialog?.home ?? "回首页看看？"),
	});

	if (models.length > 1) {
		buttons.push({
			key: "skin",
			label: "换装",
			title: cfg.dialog?.skin?.[0] ?? "换一套",
			onClick: async () => {
				motionPanel.classList.remove("is-open");
				current = (current + 1) % models.length;
				await viewer?.loadModelByIndex?.(current);
				say(cfg.dialog?.skin?.[1] ?? "这套也不错吧。");
			},
			onHover: () => say(cfg.dialog?.skin?.[0] ?? "想看看另一套？"),
		});
	}

	if (cfg.motion !== false) {
		buttons.push({
			key: "motion",
			label: "动作",
			title: "换个动作",
			onClick: async () => {
				const entries = await loadMotions();
				if (entries.length === 0) {
					say("这个模型没带动作。");
					return;
				}
				// 面板和气泡都挂在舞台上方，别叠在一起
				dialog.classList.remove("is-active");
				renderMotionPanel(entries);
				motionPanel.classList.toggle("is-open");
			},
			onHover: () => say(cfg.dialog?.motion ?? "想看哪个表情？"),
		});
	}

	buttons.push({
		key: "info",
		label: "关于",
		title: "关于",
		onClick: () => window.open(cfg.dialog?.link ?? "/about/", "_blank", "noopener"),
		onHover: () => say("想了解我？"),
	});

	buttons.push({
		key: "close",
		label: "收起",
		title: cfg.dialog?.close ?? "收起看板娘",
		onClick: () => hide(),
		onHover: () => say(cfg.dialog?.close ?? "那我先撤了。"),
	});

	/* ---------- 动作 ---------- */
	interface MotionEntry {
		group: string;
		index: number;
		label: string;
		file: string;
	}

	const motionCache = new Map<string, MotionEntry[]>();

	// 文件名里的 token 认得出就翻成中文，认不出就直接显示原文
	const MOTION_WORDS: Record<string, string> = {
		breath: "呼吸",
		normal: "平常",
		idle: "待机",
		smile: "微笑",
		happy: "开心",
		laugh: "大笑",
		angry: "生气",
		sad: "难过",
		cry: "哭",
		shy: "害羞",
		wink: "眨眼",
		blink: "眨眼",
		surprise: "惊讶",
		tapbody: "轻触",
	};

	function motionLabel(file: string): string {
		const base = (file.split("/").pop() ?? file).replace(
			/\.motion3\.json$/i,
			"",
		);
		const parts = base
			.split(/[_\-.]+/)
			.filter((part) => part && !/^v?\d+$/i.test(part));
		const key = (parts[parts.length - 1] ?? base).toLowerCase();
		return MOTION_WORDS[key] ?? key;
	}

	/** 读当前模型的 model3.json，把 Motions 分组摊平成按钮列表 */
	async function loadMotions(): Promise<MotionEntry[]> {
		const path = models[current];
		if (!path) {
			return [];
		}

		const cached = motionCache.get(path);
		if (cached) {
			return cached;
		}

		try {
			const res = await fetch(path, { cache: "force-cache" });
			if (!res.ok) {
				throw new Error(`HTTP ${res.status}`);
			}
			const data = await res.json();
			const groups: Record<string, { File?: string }[]> =
				data?.FileReferences?.Motions ?? {};

			const entries: MotionEntry[] = [];
			const nameCount = new Map<string, number>();

			for (const [group, list] of Object.entries(groups)) {
				if (!Array.isArray(list)) {
					continue;
				}
				list.forEach((item, index) => {
					const file = String(item?.File ?? "");
					const label = motionLabel(file);
					entries.push({ group, index, label, file });
					nameCount.set(label, (nameCount.get(label) ?? 0) + 1);
				});
			}

			// 同名动作（face_smile_01 / 02）补个序号，不然面板里两个"微笑"
			const used = new Map<string, number>();
			for (const entry of entries) {
				if ((nameCount.get(entry.label) ?? 0) < 2) {
					continue;
				}
				const n = (used.get(entry.label) ?? 0) + 1;
				used.set(entry.label, n);
				entry.label = `${entry.label} ${n}`;
			}

			motionCache.set(path, entries);
			return entries;
		} catch (error) {
			console.warn("[mizuki] 动作列表读取失败", path, error);
			return [];
		}
	}

	function renderMotionPanel(entries: MotionEntry[]) {
		motionPanel.replaceChildren();
		for (const entry of entries) {
			const item = document.createElement("button");
			item.type = "button";
			item.className = "mizuki-motion";
			item.textContent = entry.label;
			item.title = `${entry.group} · ${entry.index + 1}`;
			item.addEventListener("click", (ev) => {
				ev.stopPropagation();
				playMotion(entry);
			});
			motionPanel.appendChild(item);
		}
	}

	function playMotion(entry: MotionEntry) {
		// oh-my-live2d 把 Models 实例挂在私有字段上，类型里看不到，运行时能拿到
		const runtime = (viewer as { models?: { playMotion?: (g: string, i?: number) => void } } | null)?.models;
		if (typeof runtime?.playMotion !== "function") {
			say("动作还没准备好，等等再试。");
			return;
		}
		runtime.playMotion(entry.group, entry.index);
		motionPanel.classList.remove("is-open");
		say(`「${entry.label}」`, 1600);
	}

	for (const b of buttons) {
		const el = document.createElement("button");
		el.type = "button";
		el.className = "mizuki-action";
		el.textContent = b.label;
		el.title = b.title;
		el.addEventListener("click", (ev) => {
			ev.stopPropagation();
			b.onClick();
		});
		el.addEventListener("mouseenter", () => b.onHover?.());
		actions.appendChild(el);
	}

	/* ---------- 收起 / 恢复 ---------- */
	function hide() {
		motionPanel.classList.remove("is-open");
		host.classList.add("is-hidden");
		restore.hidden = false;
		dialog.classList.remove("is-active");
		try {
			localStorage.setItem(STORAGE_KEY, "1");
		} catch {
			/* 隐私模式忽略 */
		}
	}

	function show() {
		host.classList.remove("is-hidden");
		restore.hidden = true;
		// 展开后让渲染器重新量一次画布，避免收起期间尺寸被记成 0
		requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
		try {
			localStorage.setItem(STORAGE_KEY, "0");
		} catch {
			/* 忽略 */
		}
		say(cfg.dialog?.welcome ?? timeGreeting());
	}

	restore.addEventListener("click", (ev) => {
		ev.stopPropagation();
		show();
	});

	try {
		if (localStorage.getItem(STORAGE_KEY) === "1") {
			host.classList.add("is-hidden");
			restore.hidden = false;
		}
	} catch {
		/* 忽略 */
	}

	/* ---------- 拖拽 ---------- */
	let dragging = false;
	let startX = 0;
	let startY = 0;
	let originLeft = 0;
	let originTop = 0;

	// 面板和按钮都不参与拖拽：host 一旦 setPointerCapture，部分浏览器（Firefox）
	// 会把后续的 click 重定向到 host，面板里的按钮就永远点不到
	const NO_DRAG_SELECTOR = ".mizuki-actions, .mizuki-motions, .mizuki-restore";

	function onPointerDown(ev: PointerEvent) {
		if ((ev.target as HTMLElement).closest(NO_DRAG_SELECTOR)) {
			return;
		}
		if (cfg.mode !== "draggable") {
			return;
		}
		const rect = host.getBoundingClientRect();
		dragging = true;
		startX = ev.clientX;
		startY = ev.clientY;
		originLeft = rect.left;
		originTop = rect.top;
		host.classList.add("is-dragging");
		host.setPointerCapture?.(ev.pointerId);
	}

	function onPointerMove(ev: PointerEvent) {
		if (!dragging) {
			return;
		}
		const left = Math.min(
			Math.max(0, originLeft + ev.clientX - startX),
			window.innerWidth - host.offsetWidth,
		);
		const top = Math.min(
			Math.max(0, originTop + ev.clientY - startY),
			window.innerHeight - host.offsetHeight,
		);
		host.style.left = `${left}px`;
		host.style.top = `${top}px`;
		host.style.bottom = "auto";
	}

	function onPointerUp() {
		dragging = false;
		host.classList.remove("is-dragging");
	}

	host.addEventListener("pointerdown", onPointerDown);
	window.addEventListener("pointermove", onPointerMove);
	window.addEventListener("pointerup", onPointerUp);

	/* ---------- 触摸提示 ---------- */
	function onStageClick(ev: MouseEvent) {
		// 按钮/面板自己的点击不要触发说话，也别顺手把面板收掉
		if ((ev.target as HTMLElement).closest(NO_DRAG_SELECTOR)) {
			return;
		}
		// 拖拽结束时也会触发 click，用位移判断一下
		if (Math.abs(ev.clientX - startX) > 6 || Math.abs(ev.clientY - startY) > 6) {
			return;
		}
		motionPanel.classList.remove("is-open");
		say(
			cfg.dialog?.touch ?? [
				"你在干什么？",
				"再戳我就报警了！",
				"HENTAI!",
				"不可以这样欺负我啦！",
			],
		);
	}
	// 拖拽用了 pointer capture，click 会落在 host 上而不是画布，所以监听 host
	host.addEventListener("click", onStageClick);

	/* ---------- 载入模型 ---------- */
	let disposed = false;

	(async () => {
		try {
			const { loadOml2d } = await import("oh-my-live2d");
			if (disposed) {
				return;
			}
			viewer = loadOml2d({
				models: models.map((path, i) => ({
					name: `mizuki-${i}`,
					path,
					scale: cfg.scale ?? 0.12,
					anchor: [0.5, 0.5],
					position: [width / 2, height / 2],
					stageStyle: { width: "100%", height: "100%" },
				})),
				parentElement: stage,
				mobileDisplay: true,
				menus: { disable: true },
				statusBar: { disable: true },
				sayHello: false,
				tips: { style: { display: "none" } },
				primaryColor: "#4ea8e7",
			});

			// 欢迎词：有时段就按时段，配了 welcome 就用配的
			window.setTimeout(() => {
				if (!host.classList.contains("is-hidden")) {
					say(cfg.dialog?.welcome ?? timeGreeting(), 4200);
				}
			}, 900);
		} catch (err) {
			console.warn("[mizuki] 模型加载失败", err);
		}
	})();

	return {
		destroy() {
			disposed = true;
			window.clearTimeout(timer);
			host.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerUp);
			host.removeEventListener("click", onStageClick);
			host.innerHTML = "";
		},
	};
}
