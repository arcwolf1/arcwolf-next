/**
 * 界面样式（皮肤）切换的共享逻辑。
 *
 * 两套外观，都通过 <html data-skin="..."> 开关：
 *   endfield —— 终末地风格（src/styles/endfield-skin.css）
 *   sekai    —— SEKAI 风格（src/styles/sekai-skin.css）
 *
 * 原来的「原始样式（classic）」已经下线：它其实就是没被皮肤覆盖的基础 CSS，
 * 留着会让 data-skin 缺省时的页面既不算这套也不算那套。现在 <html> 上永远带
 * data-skin，缺省值由 DEFAULT_SKIN 决定；base 层 CSS 继续做皮肤的地基。
 */

export const SKIN_STORAGE_KEY = "skin";
/** 旧版只存过这一个键，读到就顺手迁移过来 */
const LEGACY_STORAGE_KEY = "efSkin";
export const SKIN_ATTR = "data-skin";
export const SKIN_CHANGE_EVENT = "skinchange";

export const SKINS = ["endfield", "sekai"] as const;
export type Skin = (typeof SKINS)[number];

/** 没选过（或存的是已下线的 classic）时用的样式 */
export const DEFAULT_SKIN: Skin = "endfield";

/** 每个样式在切换按钮上显示的短标签 */
export const SKIN_LABELS: Record<Skin, string> = {
	endfield: "EF",
	sekai: "SK",
};

/** 每个样式在首次选择框里的说明 */
export const SKIN_OPTIONS: {
	id: Skin;
	name: string;
	tag: string;
	note: string;
}[] = [
	{
		id: "endfield",
		name: "终末地风格",
		tag: "Endfield",
		note: "纸面与墨线、切角按钮、单一黄色强调。",
	},
	{
		id: "sekai",
		name: "SEKAI 风格",
		tag: "Sekai",
		note: "白色舞台、圆角与柔光、五彩的单元色。",
	},
];

function isSkin(value: unknown): value is Skin {
	return (
		typeof value === "string" && (SKINS as readonly string[]).includes(value)
	);
}

/** 兼容旧值：classic 收敛到默认皮肤 */
function normalize(raw: string | null): Skin | null {
	if (isSkin(raw)) {
		return raw;
	}
	if (raw === "classic") {
		return DEFAULT_SKIN;
	}
	return null;
}

/** 读取用户的选择；没选过返回 null（用来判断要不要弹首次选择框） */
export function getSkin(): Skin | null {
	if (typeof localStorage === "undefined") {
		return null;
	}
	try {
		const stored = normalize(localStorage.getItem(SKIN_STORAGE_KEY));
		if (stored) {
			return stored;
		}
		const legacy = normalize(localStorage.getItem(LEGACY_STORAGE_KEY));
		if (legacy) {
			// 迁移旧键，顺手把 classic 归一成默认皮肤
			localStorage.setItem(SKIN_STORAGE_KEY, legacy);
			localStorage.removeItem(LEGACY_STORAGE_KEY);
			return legacy;
		}
	} catch {
		// 隐私模式下 localStorage 可能不可用，按未选择处理
	}
	return null;
}

/** 把样式应用到 <html>，并同步所有切换按钮的状态 */
export function applySkin(skin: Skin): void {
	if (typeof document === "undefined") {
		return;
	}
	document.documentElement.setAttribute(SKIN_ATTR, skin);
	syncToggles(skin);
	window.dispatchEvent(new CustomEvent(SKIN_CHANGE_EVENT, { detail: { skin } }));
}

/** 记住选择并立即生效 */
export function setSkin(skin: Skin): void {
	try {
		localStorage.setItem(SKIN_STORAGE_KEY, skin);
	} catch {
		// 存不进去也要能切换，只是下次打开会再问一次
	}
	applySkin(skin);
}

/** 按 endfield → sekai → endfield 的顺序轮换 */
export function nextSkin(current: Skin | null): Skin {
	const index = current ? SKINS.indexOf(current) : -1;
	return SKINS[(index + 1) % SKINS.length];
}

/** 刷新页面上所有切换按钮的按下状态与标签 */
export function syncToggles(skin: Skin): void {
	if (typeof document === "undefined") {
		return;
	}
	document.querySelectorAll<HTMLElement>("[data-skin-toggle]").forEach((el) => {
		el.setAttribute("data-skin-current", skin);
		el.setAttribute("aria-label", `切换界面样式（当前：${skinLabel(skin)}）`);
		const label = el.querySelector<HTMLElement>("[data-skin-label]");
		if (label) {
			label.textContent = SKIN_LABELS[skin];
		}
	});
}

/** 中文名，给无障碍标签用 */
export function skinLabel(skin: Skin): string {
	return SKIN_OPTIONS.find((o) => o.id === skin)?.name ?? "终末地风格";
}

/**
 * 页面初始化：处理 ?skin= 参数、恢复已保存的选择、监听 swup 换页。
 * 只在浏览器里调用，重复调用是安全的。
 */
export function initSkin(): void {
	if (typeof window === "undefined") {
		return;
	}

	// 允许用 ?skin=endfield / ?skin=sekai 直接预览
	try {
		const param = new URL(window.location.href).searchParams.get("skin");
		if (isSkin(param)) {
			setSkin(param);
		}
	} catch {
		// 忽略非法 URL
	}

	applySkin(getSkin() ?? DEFAULT_SKIN);

	// swup 换页后导航栏是新的 DOM，重新同步一次按钮状态
	// 这个站用的是 swup 3，事件名是 contentReplaced；4 的 page:view 一并听着
	const resync = () => syncToggles(getSkin() ?? DEFAULT_SKIN);
	document.addEventListener("swup:contentReplaced", resync);
	document.addEventListener("swup:page:view", resync);
}
