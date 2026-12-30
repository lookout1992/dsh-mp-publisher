/**
 * Client half of @local/mp-publisher — 公众号发布面板.
 *
 * Registers a main panel in the left sidebar: the article list (date
 * descending), one click converts the selected markdown through the Host
 * engine route, the result renders in an iframe srcDoc with editable
 * title/digest/author, and the publish buttons hand the request to the
 * current session agent as a queued user prompt.
 */
window.__ModuleLoader__.load({
	id: "@local/mp-publisher",
	factory: (require) => {
		const React = require("react");
		const jsxRuntime = require("react/jsx-runtime");
		const { useState, useEffect, useCallback, useRef } = React;
		const jsx = jsxRuntime.jsx;
		const jsxs = jsxRuntime.jsxs;

		const ID = "@local/mp-publisher";
		const PANEL_ID = "mp-publisher";
		const NS = "mpPublisher";
		const ROUTE_ARTICLES = "/api/local/mp-publisher/v2/articles";
		const ROUTE_CONVERT = "/api/local/mp-publisher/v2/convert";
		const TRUST_HEADER = "x-mp-publisher";
		const INJECT = ["slots", "locale", "layout", "uiSession", "sessions"];

		// ---- styles (theme tokens only; the green lives in artwork) ----
		const CSS = `
.mpp-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.mpp-panel-head { display: flex; align-items: center; gap: 8px; padding: 10px 14px 6px; color: var(--dsw-alias-label-primary, var(--dsw-alias-fg1)); }
.mpp-panel-title { font-weight: 600; }
.mpp-tool { all: unset; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 4px; cursor: pointer; color: var(--dsw-alias-label-secondary, var(--dsw-alias-fg2)); }
.mpp-tool:hover { background: var(--dsw-alias-hover, var(--dsw-alias-bg-layer-2)); }
.mpp-spacer { flex: 1 1 auto; }
.mpp-notice { padding: 4px 14px; color: var(--dsw-alias-label-secondary, var(--dsw-alias-fg2)); }
.mpp-notice[data-kind="error"] { color: var(--dsw-alias-state-error-primary, var(--dsw-alias-danger, #c0392b)); }
.mpp-notice[data-kind="ok"] { color: var(--dsw-alias-state-success-primary, var(--dsw-alias-fg2)); }
.mpp-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 4px 0 12px; }
.mpp-row { all: unset; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 14px; cursor: pointer; color: var(--dsw-alias-label-primary, var(--dsw-alias-fg1)); }
.mpp-row:hover { background: var(--dsw-alias-hover, var(--dsw-alias-bg-layer-2)); }
.mpp-row:focus-visible { outline: 2px solid var(--dsw-alias-focus-ring, currentColor); outline-offset: -2px; }
.mpp-row[data-selected="true"] { background: var(--dsw-alias-selection, var(--dsw-alias-hover)); }
.mpp-row-date { flex: none; font-size: 12px; color: var(--dsw-alias-label-secondary, var(--dsw-alias-fg3)); font-variant-numeric: tabular-nums; }
.mpp-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.mpp-empty { flex: 1 1 auto; }
.mpp-empty > div { color: var(--dsw-alias-label-secondary, var(--dsw-alias-fg2)); padding: 12px 14px; line-height: 1.6; }
.mpp-detail { flex: 1 1 auto; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 8px; padding: 0 14px 12px; }
.mpp-field { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.mpp-label { font-size: 12px; color: var(--dsw-alias-label-secondary, var(--dsw-alias-fg2)); flex: none; }
.mpp-input, .mpp-textarea { all: unset; box-sizing: border-box; width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1, var(--dsw-alias-hover)); background: var(--dsw-alias-bg-base, transparent); color: var(--dsw-alias-label-primary, var(--dsw-alias-fg1)); font-size: 13px; line-height: 1.5; }
.mpp-textarea { min-height: 44px; max-height: 88px; resize: vertical; }
		.mpp-input:focus-visible, .mpp-textarea:focus-visible { outline: 2px solid var(--dsw-alias-focus-ring, currentColor); outline-offset: -1px; }
		.mpp-select { box-sizing: border-box; width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid var(--dsh-alias-border-l1, var(--dsh-alias-hover)); background: var(--dsh-alias-bg-base, #ffffff); color: var(--dsh-alias-label-primary, var(--dsh-alias-fg1)); font-size: 13px; line-height: 1.5; }
.mpp-meta { font-size: 12px; color: var(--dsw-alias-label-secondary, var(--dsw-alias-fg3)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mpp-preview { flex: 1 1 auto; min-height: 180px; width: 100%; border: 1px solid var(--dsw-alias-border-l1, var(--dsw-alias-hover)); border-radius: 8px; background: #ffffff; }
.mpp-actions { display: flex; align-items: center; gap: 8px; flex: none; }
.mpp-btn { all: unset; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; color: var(--dsw-alias-label-primary, var(--dsw-alias-fg1)); background: var(--dsw-alias-hover, var(--dsw-alias-bg-layer-2)); }
.mpp-btn:hover { background: var(--dsw-alias-active, var(--dsw-alias-hover)); }
.mpp-btn:focus-visible { outline: 2px solid var(--dsw-alias-focus-ring, currentColor); outline-offset: -2px; }
.mpp-btn-primary { background: var(--dsw-alias-brand-primary, var(--dsw-alias-primary)); color: #ffffff; }
.mpp-btn:disabled { opacity: 0.5; cursor: default; }
`;
		const cssTagId = "@local/mp-publisher/styles";
		if (typeof document !== "undefined" && !document.querySelector(`style[data-plugin-css="${cssTagId}"]`)) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@local/mp-publisher";
			tag.dataset.pluginCss = cssTagId;
			tag.textContent = CSS;
			document.head.appendChild(tag);
		}

		// ---- icons ----
		function BubbleGlyph({ size }) {
			return jsxs("svg", {
				viewBox: "0 0 36 36",
				width: size ?? 16,
				height: size ?? 16,
				fill: "none",
				children: [
					jsx("path", {
						d: "M18 5.5c-7.2 0-13 4.4-13 9.9 0 3.1 1.8 5.9 4.7 7.7l-1.2 4.4a.6.6 0 0 0 .9.7l4.9-2.7c1.2.3 2.4.4 3.7.4 7.2 0 13-4.4 13-9.9S25.2 5.5 18 5.5Z",
						fill: "#07C160",
					}),
					jsx("path", {
						d: "M23.7 11.8 15.4 20l-3.3-2",
						stroke: "#fff",
						strokeWidth: 2.4,
						strokeLinecap: "round",
						strokeLinejoin: "round",
					}),
				],
			});
		}

		function RefreshGlyph() {
			return jsxs("svg", {
				viewBox: "0 0 16 16",
				width: 16,
				height: 16,
				fill: "none",
				stroke: "currentColor",
				strokeWidth: 1.25,
				children: [
					jsx("path", { d: "M12.9 8A4.9 4.9 0 1 1 11.4 4.4", strokeLinecap: "round" }),
					jsx("path", { d: "M11.6 2v2.6h-2.6", strokeLinecap: "round", strokeLinejoin: "round" }),
				],
			});
		}

		function BackGlyph() {
			return jsx("svg", {
				viewBox: "0 0 16 16",
				width: 16,
				height: 16,
				fill: "none",
				stroke: "currentColor",
				strokeWidth: 1.5,
				children: jsx("path", { d: "M9.5 3.5 5 8l4.5 4.5", strokeLinecap: "round", strokeLinejoin: "round" }),
			});
		}

		// ---- host calls ----
		async function fetchArticles() {
			const response = await fetch(ROUTE_ARTICLES, { headers: { [TRUST_HEADER]: "1" }, cache: "no-store" });
			const payload = await response.json().catch(() => undefined);
			if (!response.ok) throw new Error(payload?.message || payload?.error || `HTTP ${response.status}`);
			return payload;
		}

		async function fetchConvert(mdPath, theme) {
			const response = await fetch(ROUTE_CONVERT, {
				method: "POST",
				headers: { [TRUST_HEADER]: "1", "content-type": "application/json" },
				body: JSON.stringify(theme ? { mdPath, theme } : { mdPath }),
				cache: "no-store",
			});
			const payload = await response.json().catch(() => undefined);
			if (!response.ok) throw new Error(payload?.message || payload?.error || `HTTP ${response.status}`);
			return payload;
		}

		function currentSessionId(ctx) {
			const binding = ctx.uiSession?.adapter?.current?.getSnapshot?.();
			return binding?.key ?? null;
		}

		const THEME_LABELS = {
			techblue: "A 科技蓝",
			geekblack: "B 极客黑",
			orangeheart: "C 橙心",
			normal: "D 微信绿",
			nightpurple: "E 凝夜紫",
		};

		/** Hand the paste request to the current session agent: one queued user prompt. */
		async function submitPaste(ctx, t, request) {
			const sessionId = currentSessionId(ctx);
			if (sessionId === null) throw new Error(t("error.noSession"));
			const sessions = ctx.get("sessions");
			if (sessions === undefined) throw new Error(t("error.noSessions"));
			const text = [
				`【公众号粘贴请求】`,
				`- 文章 md：${request.mdPath}`,
				`- 转换结果 HTML：${request.htmlPath}`,
				`- 标题：${request.title}`,
				`- 摘要：${request.digest}`,
				`- 作者：${request.author}`,
				`请按 mp-publish 技能的浏览器粘贴流程执行：打开公众号后台 → 新建图文 → 填标题/摘要 → 粘贴正文 → 保存为草稿，到此为止。封面选择与发表由我手动完成，不要代操作。`,
			].join("\n");
			await sessions.using(sessionId, { source: "mpPublisher" }, async (reference) => {
				const result = await reference.binding.session.prompt([{ type: "text", text }], "queue");
				if (!result.ok) {
					throw new Error(`${result.error?.code ?? "error"}: ${result.error?.message ?? ""}`);
				}
			});
		}

		// ---- panel ----
		function createPublisherPanel(ctx, t) {
			return function PublisherPanel() {
				const [listState, setListState] = useState({ status: "loading" });
				const [selected, setSelected] = useState(null);
				const [detail, setDetail] = useState({ status: "idle" });
				const [meta, setMeta] = useState({ title: "", digest: "", author: "" });
				const [publish, setPublish] = useState({ status: "idle", message: "" });
				const [theme, setTheme] = useState("");
				const revision = useRef(0);
				const convertRevision = useRef(0);
				const alive = useRef(true);

				useEffect(() => {
					alive.current = true;
					return () => {
						alive.current = false;
					};
				}, []);

				const load = useCallback(async () => {
					const token = ++revision.current;
					setListState({ status: "loading" });
					try {
						const data = await fetchArticles();
						if (!alive.current || token !== revision.current) return;
						setListState({
							status: "ready",
							articles: data.articles ?? [],
							themes: data.themes ?? [],
							defaultTheme: data.defaultTheme ?? "",
						});
						if (!alive.current) return;
						setTheme((prev) => prev || data.defaultTheme || "");
					} catch (error) {
						if (!alive.current || token !== revision.current) return;
						setListState({ status: "error", error: error instanceof Error ? error.message : String(error) });
					}
				}, []);

				useEffect(() => {
					load();
				}, [load]);

				const pick = useCallback(
					(article, themeValue) => {
						setSelected(article);
						setDetail({ status: "converting" });
						setPublish({ status: "idle", message: "" });
						setMeta({ title: "", digest: "", author: "" });
						const token = ++convertRevision.current;
						fetchConvert(article.mdPath, themeValue)
							.then((payload) => {
								if (!alive.current || token !== convertRevision.current) return;
								setDetail({ status: "ready", payload });
								setMeta({ title: payload.title ?? "", digest: payload.digest ?? "", author: payload.author ?? "" });
							})
							.catch((error) => {
								if (!alive.current || token !== convertRevision.current) return;
								setDetail({ status: "error", error: error instanceof Error ? error.message : String(error) });
							});
					},
					[],
				);

				const onPick = useCallback(
					(article) => {
						pick(article, theme);
					},
					[pick, theme],
				);

				const changeTheme = useCallback(
					(value) => {
						setTheme(value);
						if (selected !== null) pick(selected, value);
					},
					[pick, selected],
				);

				const back = useCallback(() => {
					setSelected(null);
					setDetail({ status: "idle" });
					setPublish({ status: "idle", message: "" });
				}, []);

				const doPaste = useCallback(
					() => {
						if (detail.status !== "ready" || selected === null) return;
						const request = {
							mdPath: selected.mdPath,
							htmlPath: detail.payload.htmlPath,
							title: meta.title,
							digest: meta.digest,
							author: meta.author,
						};
						const message = t("confirm.paste")(request.title || selected.title);
						if (typeof window !== "undefined" && !window.confirm(message)) return;
						setPublish({ status: "sending", message: t("publish.sending") });
						submitPaste(ctx, t, request)
							.then(() => {
								if (!alive.current) return;
								setPublish({ status: "done", message: t("publish.sent") });
								// reveal the conversation so the user can watch the agent run
								if (ctx.layout?.panelInfo?.getSnapshot?.()?.activePanelId != null) {
									ctx.layout.selectPanel(null);
								}
							})
							.catch((error) => {
								if (!alive.current) return;
								setPublish({
									status: "error",
									message: `${t("publish.error")}：${error instanceof Error ? error.message : String(error)}`,
								});
							});
					},
					[detail, selected, meta],
				);

				const head = jsxs("div", {
					className: "mpp-panel-head",
					children: [
						jsx(BubbleGlyph, {}),
						jsx("span", { className: "mpp-panel-title", children: t("panel.title") }),
						jsx("div", { className: "mpp-spacer" }),
						selected === null
							? null
							: jsx("button", {
									className: "mpp-tool",
									type: "button",
									title: t("detail.back"),
									onClick: back,
									children: jsx(BackGlyph, {}),
								}),
						jsx("button", {
							className: "mpp-tool",
							type: "button",
							title: t("action.refresh"),
							onClick: () => (selected === null ? load() : back()),
							children: jsx(RefreshGlyph, {}),
						}),
					],
				});

				let body;
				if (selected !== null) {
					const ready = detail.status === "ready";
					const busy = detail.status === "converting" || publish.status === "sending";
					body = jsxs("div", {
						className: "mpp-detail",
						children: [
							jsxs("div", {
								className: "mpp-meta",
								children: [
									`${selected.date} · `,
									ready ? `${t("detail.words")} ${detail.payload.wordCount} · ${t("detail.htmlPath")} ${detail.payload.htmlPath}` : "",
								],
							}),
							jsxs("div", {
								className: "mpp-field",
								children: [
									jsx("label", { className: "mpp-label", children: t("detail.title") }),
									jsx("input", {
										className: "mpp-input",
										value: meta.title,
										onChange: (event) => setMeta((prev) => ({ ...prev, title: event.target.value })),
									}),
								],
							}),
							jsxs("div", {
								className: "mpp-field",
								children: [
									jsx("label", { className: "mpp-label", children: t("detail.digest") }),
									jsx("textarea", {
										className: "mpp-textarea",
										value: meta.digest,
										onChange: (event) => setMeta((prev) => ({ ...prev, digest: event.target.value })),
									}),
								],
							}),
							jsxs("div", {
								className: "mpp-field",
								children: [
									jsx("label", { className: "mpp-label", children: t("detail.author") }),
									jsx("input", {
										className: "mpp-input",
										value: meta.author,
										onChange: (event) => setMeta((prev) => ({ ...prev, author: event.target.value })),
									}),
								],
							}),
							jsxs("div", {
								className: "mpp-field",
								children: [
									jsx("label", { className: "mpp-label", children: t("detail.theme") }),
									jsx("select", {
										className: "mpp-select",
										value: theme,
										onChange: (event) => changeTheme(event.target.value),
										children: (listState.status === "ready" ? listState.themes : []).map((name) =>
											jsx("option", { key: name, value: name, children: THEME_LABELS[name] ?? name }),
										),
									}),
								],
							}),
							ready
								? jsx("iframe", {
										className: "mpp-preview",
										title: t("preview.title"),
										srcDoc: detail.payload.html,
										sandbox: "",
									})
								: jsx("div", { className: "mpp-empty", children: jsx("div", { children: t("detail.converting") }) }),
							jsxs("div", {
								className: "mpp-actions",
								children: [
									jsx("button", {
										className: "mpp-btn mpp-btn-primary",
										type: "button",
										disabled: !ready || busy,
										onClick: () => doPaste(),
										children: t("action.paste"),
									}),
								],
							}),
							publish.message === "" ? null : jsx("div", { className: "mpp-notice", "data-kind": publish.status === "error" ? "error" : "ok", children: publish.message }),
							detail.status === "error" ? jsx("div", { className: "mpp-notice", "data-kind": "error", children: `${t("detail.convertError")}：${detail.error}` }) : null,
						],
					});
				} else if (listState.status === "loading") {
					body = jsx("div", { className: "mpp-empty", children: jsx("div", { children: t("list.loading") }) });
				} else if (listState.status === "error") {
					body = jsx("div", { className: "mpp-empty", children: jsx("div", { children: `${t("list.error")}：${listState.error}` }) });
				} else if (listState.articles.length === 0) {
					body = jsx("div", { className: "mpp-empty", children: jsx("div", { children: t("list.empty") }) });
				} else {
					body = jsx("div", {
						className: "mpp-list",
						children: listState.articles.map((article) =>
							jsxs("button", {
								key: article.mdPath,
								className: "mpp-row",
								type: "button",
								title: article.mdPath,
								onClick: () => onPick(article),
								children: [
									jsx("span", { className: "mpp-row-date", children: article.date }),
									jsx("span", { className: "mpp-row-title", children: article.title }),
								],
							}),
						),
					});
				}

				return jsxs("div", { className: "mpp-panel", children: [head, body] });
			};
		}

		/** Glyph for the left sidebar panel row; the shell passes { size, active }. */
		function PanelGlyph({ size }) {
			return jsx(BubbleGlyph, { size: size });
		}

		// ---- dictionaries ----
		const ZH = {
			"panel.title": "公众号粘贴",
			"panel.label": "公众号",
			"list.loading": "正在读取文章列表…",
			"list.empty": "文章库为空。请检查插件配置 articlesRoot 是否指向文章目录。",
			"list.error": "读取文章列表失败",
			"detail.back": "返回列表",
			"detail.title": "标题",
			"detail.digest": "摘要",
			"detail.author": "作者",
			"detail.theme": "主题（排版风格）",
			"detail.words": "字数",
			"detail.htmlPath": "转换结果",
			"detail.converting": "转换中…",
			"detail.convertError": "转换失败",
			"action.paste": "粘贴到公众号",
			"action.refresh": "重新读取",
			"confirm.paste": (title) => `确认粘贴《${title}》到公众号编辑器？请求将交给当前会话的 agent：填标题摘要、粘贴正文、保存草稿；封面与发表由你手动。`,
			"publish.sending": "正在提交粘贴请求…",
			"publish.sent": "粘贴请求已交给会话 agent（已排队）",
			"publish.error": "提交失败",
			"preview.title": "公众号预览",
			"error.noSession": "没有可用的会话：请先在左侧新建或选择一个对话，再点粘贴。",
			"error.noSessions": "会话服务不可用，无法提交粘贴请求。",
		};
		const EN = {
			"panel.title": "WeChat paste",
			"panel.label": "WeChat",
			"list.loading": "Loading the article list…",
			"list.empty": "The article library is empty. Check the plugin's articlesRoot config.",
			"list.error": "Failed to load the article list",
			"detail.back": "Back to the list",
			"detail.title": "Title",
			"detail.digest": "Digest",
			"detail.author": "Author",
			"detail.theme": "Theme",
			"detail.words": "Words",
			"detail.htmlPath": "Converted HTML",
			"detail.converting": "Converting…",
			"detail.convertError": "Conversion failed",
			"action.paste": "Paste to WeChat",
			"action.refresh": "Refresh",
			"confirm.paste": (title) => `Paste "${title}" into the WeChat editor? The agent fills title/digest, pastes the body, saves the draft; cover and publishing stay manual.`,
			"publish.sending": "Submitting the paste request…",
			"publish.sent": "Paste request handed to the session agent (queued)",
			"publish.error": "Submission failed",
			"preview.title": "WeChat preview",
			"error.noSession": "No session available: create or select a conversation first, then paste.",
			"error.noSessions": "The sessions service is unavailable; cannot submit.",
		};

		function apply(ctx) {
			const t = ctx.locale.bind(NS);
			const PublisherPanel = createPublisherPanel(ctx, t);
			ctx.effect(
				() => ctx.locale.register(NS, { zh: ZH, en: EN }),
				"@local/mp-publisher: dictionaries",
			);
			ctx.effect(
				() =>
					ctx.slots.inject("main", () =>
						ctx.slots.register({ name: "main", key: PANEL_ID, locale: NS }, PublisherPanel),
					),
				"@local/mp-publisher: main panel",
			);
			ctx.effect(
				() =>
					ctx.slots.inject("sidebar.panellist", () =>
						ctx.slots.register(
							{ name: "sidebar.panellist", id: PANEL_ID, order: 40, label: () => t("panel.label"), locale: NS },
							PanelGlyph,
						),
					),
				"@local/mp-publisher: panel row",
			);
		}

		return { inject: INJECT, apply };
	},
});
