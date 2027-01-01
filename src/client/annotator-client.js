// Chat Annotator Browser Runtime v2.0.0
// Zero-DOM-mutation Highlighter + Quick-Mark Default + Multi-Pane Split View
// + Bilingual i18n (zh/en) + Cross-Platform macOS/Windows Shortcuts + Auto-Update.
(function (root) {
  'use strict';
  const G = root || (typeof window !== 'undefined' ? window : globalThis);
  const doc = G.document;
  const win = G.window || G;
  if (!doc || !doc.body) return;

  const Anchor = G.__agChatAnnotatorAnchor;
  if (!Anchor) return;

  const BOOT = G.__agChatAnnotatorBoot || {};
  const STYLE_ID = 'ag-chat-annotator-css';
  const PORTAL_ID = 'ag-chat-annotator-portal';
  const MARGIN_LAYER_ID = 'ag-chat-annotator-margin-layer';
  const PAINT_LAYER_ID = 'ag-chat-annotator-paint-layer';
  const OWN_UI_SEL = `#${PORTAL_ID}, #${MARGIN_LAYER_ID}, #${PAINT_LAYER_ID}`;
  const BINDING_NAME = BOOT.bindingName || '__agChatAnnotatorRpc';

  function isInsideOwnUi(rawNode) {
    if (!rawNode) return false;
    const node = rawNode.nodeType === 1 ? rawNode : rawNode.parentElement;
    if (!node) return false;
    if (node.id === PORTAL_ID || node.id === MARGIN_LAYER_ID || node.id === PAINT_LAYER_ID) return true;
    return Boolean(node.closest?.(OWN_UI_SEL));
  }

  const IS_MAC = /mac|iphone|ipad|ipod/i.test(
    String(win.navigator?.userAgentData?.platform || win.navigator?.platform || win.navigator?.userAgent || '')
  );
  const K_MOD = IS_MAC ? '⌘' : 'Ctrl+';
  const K_SMOD = IS_MAC ? '⇧⌘' : 'Shift+Ctrl+';
  const K_ALT = IS_MAC ? '⌥' : 'Alt+';
  const K_ALTS = IS_MAC ? '⌥⇧' : 'Alt+Shift+';
  const K_QUOTE = IS_MAC ? '⌘L' : 'Ctrl+L';

  const COLORS = [
    { id: 'amber', key: '1' },
    { id: 'sage', key: '2' },
    { id: 'cobalt', key: '3' },
    { id: 'coral', key: '4' },
    { id: 'violet', key: '5' },
    { id: 'orange', key: '6' },
    { id: 'lime', key: '7' },
    { id: 'slate', key: '8' },
  ];
  const BRUSH_STYLES = [{ id: 'marker' }, { id: 'watercolor' }, { id: 'underline' }, { id: 'wavy' }];

  const I18N = {
    zh: {
      colors: { amber: '重点', sage: '确认', cobalt: '待查', coral: '问题', violet: '灵感', orange: '待办', lime: '思路', slate: '备注' },
      brushes: { marker: '背景色', watercolor: '水彩笔', underline: '下划线', wavy: '波浪线' },
      sampleText: '示例文字',
      fabLabel: '标记',
      fabTitle: `悬停或点击展开抽屉 · 移开自动收起 · 按住拖动吸靠左/右/顶边 (${K_ALTS}M)`,
      quickMarkAria: (c, b) => `一键高亮（${c} · ${b}）`,
      quickMarkTitle: (c, b) => `一键高亮（${c} · ${b}）｜1~8 选色 · C 评论`,
      quickPinAria: '钉在桌面',
      quickPinTitle: '钉在桌面（P · 矢量聚焦置顶）',
      pinToDesktop: '钉在桌面（矢量聚焦置顶）',
      pinModeFocus: '聚焦',
      pinModeClear: '原图',
      pinCopy: '复制',
      pinCopied: '已复制',
      toastPinned: '已钉在桌面（滚轮可矢量缩放，右键复制图片）',
      toastPinnedInPage: '已置顶悬浮卡片（可拖拽，悬停可切原图）',
      toastPinFail: (e) => `置顶失败：${e}`,
      quickDelAria: '删除标记',
      quickDelTitle: `删除标记（${K_ALT}D / D / Backspace）`,
      hoverHead: (c, n) => `${c} · ${n} 条评论`,
      hoverHint: `点击编辑 · ${K_ALT}D / D 速删`,
      badgeTitle: (n) => `${n} 条评论 · 点击查看`,
      undo: '撤销',
      agentPrefix: 'Agent：',
      // Popover & Brush dropdown
      popNewAria: '添加评论',
      popEditAria: '标记与评论',
      popNewPh: '写下评论或修改意见…',
      popReplyPh: '补充一条评论…',
      popAddFirstPh: '给这条高亮加评论…',
      popHintNew: `${K_MOD}↵ 保存 · ${K_SMOD}↵ 引用`,
      popHintReply: `${K_MOD}↵ 添加`,
      btnSave: '保存',
      btnSaveQuote: '保存并引用',
      btnSaveQuoteTitle: '保存并用官方 Quote 胶囊填入输入框',
      btnAdd: '添加',
      btnEdit: '编辑',
      btnDelete: '删除',
      btnCancel: '取消',
      colorTip: (c) => `切换颜色：${c}`,
      brushTip: '切换当前或默认笔刷',
      brushSecCurrent: '当前标记',
      brushSecDefault: '默认笔刷',
      brushInstantToggle: '划过即高亮',
      markDone: '标为已完成（不再待办）',
      reopen: '取消完成',
      doneTag: '已完成',
      quoteToAgent: '用 Quote 胶囊发给 Agent',
      quoteToCurrent: '用 Quote 引用到当前输入框',
      copyText: '复制原文',
      deleteUndoable: '删除标记（可撤销）',
      close: '关闭',
      closeEsc: '关闭 (Esc)',
      // Drawer
      drawerAria: '对话标记抽屉',
      drawerBack: '返回标记列表',
      drawerSettingsTitle: '设置',
      drawerTitleSettings: '标记设置',
      drawerExpandTitle: `宽屏总览 (${K_ALTS}O)`,
      drawerTitleConv: (n) => `本会话标记 (${n})`,
      drawerTitleProject: (n) => `本项目标记 (${n})`,
      drawerTitleAll: (n) => `全部标记 (${n})`,
      scopeAria: '查看范围',
      scopeConv: '本会话',
      scopeProject: '本项目',
      scopeAll: '全部',
      scopeProjectTip: (name) => `当前项目：${name}`,
      projFilterAria: '筛选项目',
      convFilterAria: '筛选会话',
      allProjectsOpt: (n) => `全部项目 (${n})`,
      allConvsOpt: (n) => `全部会话 (${n})`,
      subbarClick: (b) => `点标 · ${b}`,
      subbarInstant: (b) => `划过 · ${b}`,
      penPillTitle: '打开设置调整划词方式、颜色与笔刷',
      clearDoneBtn: (n) => `清空已完成 (${n})`,
      clearDoneTitle: '清空本会话已完成标记（可撤销）',
      clearMenuBtn: '清空',
      clearMenuTitle: '一键清空当前范围的高亮或评论（可撤销）',
      clearScopeConv: '清空范围 · 本会话',
      clearScopeProject: '清空范围 · 本项目（活跃会话）',
      clearScopeAll: '清空范围 · 全部活跃会话',
      clearScopeFilteredProj: '清空范围 · 当前筛选项目',
      clearScopeFilteredConv: '清空范围 · 当前筛选会话',
      clearHighlightsTitle: '一键清空高亮',
      clearHighlightsDesc: '仅清空纯高亮，保留评论',
      clearCommentsTitle: '一键清空评论',
      clearCommentsDesc: '清空带评论的标记，保留纯高亮',
      toastClearedHighlights: (scopeLabel, n, convs) =>
        convs > 1 ? `已清空${scopeLabel} ${n} 条高亮（涉及 ${convs} 个会话）` : `已清空${scopeLabel} ${n} 条高亮`,
      toastClearedComments: (scopeLabel, n, convs) =>
        convs > 1 ? `已清空${scopeLabel} ${n} 条评论（涉及 ${convs} 个会话）` : `已清空${scopeLabel} ${n} 条评论`,
      scopeNameConv: '本会话',
      scopeNameProject: '本项目',
      scopeNameAll: '全部活跃会话',
      scopeNameFilteredProj: '当前项目',
      scopeNameFilteredConv: '当前会话',
      tabAll: '全部',
      tabComments: '有评论',
      tabHighlights: '仅高亮',
      tabOpen: '未完成',
      tabOpenN: (n) => `未完成 ${n}`,
      chipAll: '全部',
      chipAllShort: '全部色',
      searchConvPh: '搜本会话高亮或评论…',
      searchGlobalPh: '搜索高亮原文或评论…',
      emptyScoped: '当前筛选下暂无标记。',
      emptySearch: '没有匹配的标记。',
      emptyClickMode: (b) => `划选文字后点右上角标记钮，即可用「${b}」高亮（1~8 选色，C 评论）。\n日常双击与复制不受打扰。`,
      emptyInstantMode: (b) => `拖选正文松手即用「${b}」自动高亮。\n点击高亮可改色、换笔刷或写评论。`,
      btnQuoteBatch: (n) => `引用给 Agent (${n})`,
      batchBtnTitle: '用官方原生 Quote 胶囊将列表标记与评论填入输入框',
      btnCopyMd: '复制 MD',
      btnExportMd: '导出 MD',
      btnExportMdN: (n) => `导出 MD (${n})`,
      jumpToText: '定位原文',
      commentBtn: '写评论',
      jumpToSource: '跳去原会话',
      groupNow: '当前 · ',
      groupCount: (n) => `${n} 条`,
      unassignedProject: '未归属项目',
      // Archive & Deleted Conversation Lifecycle
      archiveConv: '归档此会话',
      unarchiveConv: '还原此会话',
      archiveCurBtn: '归档',
      unarchiveCurBtn: '已归档 · 还原',
      archiveCurTitle: '将本会话全部高亮与评论收拢至「已归档」',
      unarchiveCurTitle: '将本会话从「已归档」还原到活跃列表',
      deleteConv: '删除整组标注（可撤销）',
      archiveDrawerTitle: (c, n) => `已归档 · ${c} 个会话 · ${n} 条`,
      archiveNavTitle: (c) => `已归档 (${c})`,
      badgeArchived: '已归档',
      badgeDeleted: '原会话已删',
      clearDeletedBtn: (n) => `清空已删残留 (${n})`,
      clearDeletedTitle: '清空全部原会话已删的残留标注（可撤销）',
      toastArchived: '已将该会话全部标记与评论收拢至「已归档」',
      toastUnarchived: '已还原该会话标记',
      toastDeletedConv: (n) => `已删除该会话全部 ${n} 条标记`,
      toastPurgedDeleted: (c, n) => `已清空 ${c} 个已删会话的 ${n} 条残留标记`,
      toastConvDeleted: '原会话已删除，可直接复制或引用其标记',
      toastConvArchived: (title) => `「${title}」已归档，可先在「已归档」中还原后再打开`,
      // Settings
      setModeLabel: '划词方式',
      setModeDescClick: '点标高亮：划选或双击只显示右上角标记钮，复制零干扰。',
      setModeDescInstant: '划过即高亮：拖选松手直接高亮（双击选词仍防误标）。',
      modeClick: '点标高亮',
      modeInstant: '划过即高亮',
      setColorLabel: '默认颜色',
      setBrushLabel: '默认笔刷',
      applyAllBtn: (b) => `本会话全部设为「${b}」`,
      setQuoteLabel: `原生 Quote ${K_QUOTE} 留痕`,
      setQuoteDesc: `点官方 Quote ${K_QUOTE} 时同步高亮原文，默认关闭`,
      setLangLabel: '界面语言',
      langAuto: '自动',
      langZh: '中文',
      langEn: 'EN',
      setUpdLabel: '版本与自动更新',
      updDescDefault: '默认自动更新；标注与设置独立持久化，升级不丢数据。',
      updDescAvailable: (v) => `发现新版 v${v}（SHA-512 校验），升级不丢数据。`,
      updAuto: '自动更新',
      updNotify: '提醒',
      updOff: '关闭',
      updCheck: '检查更新',
      updNow: (v) => `立即更新至 v${v}`,
      updBusy: '处理中…',
      updUpToDate: (v) => `已是最新版 (v${v})`,
      updFound: (v) => `发现新版本 v${v}`,
      updApplied: (v) => `已更新至 v${v}，即将自动重载`,
      updNoAction: '暂无需更新',
      updUnpublished: '本地开发版（发布至 npm 后启用在线更新）',
      updPreviewMode: '本地预览模式不支持在线更新',
      updFailed: (e) => `更新失败：${e}`,
      // Hub
      hubTitle: '标记总览',
      hubNavAria: '项目与会话筛选',
      hubStats: (a, c, u) => `${a} 标记 · ${c} 评论 · ${u} 未完成`,
      hubAll: '全部标记',
      hubNowTag: '当前',
      hubCurrentConv: '当前会话',
      hubProjectsSec: '项目与会话',
      // Toasts
      toastMarked: (b, c) => `${b}已标记（${c}）· 点 × 或按 ${K_ALT}D 速删`,
      toastMarkedCmt: (c) => `已添加高亮与评论（${c}）`,
      toastMarkedSimple: (c) => `已高亮（${c}）`,
      toastSaveFail: (e) => `保存失败：${e}`,
      toastDeleted: '已删除标记',
      toastRestored: '已恢复标记',
      toastCleared: (n) => `已清空 ${n} 条已完成标记`,
      toastRestoredN: (n) => `已恢复 ${n} 条标记`,
      toastNoSwitch: '当前会话暂无可切换的标记',
      toastAppliedAll: (b) => `已将本会话全部标记设为「${b}」`,
      toastBrushDefault: (b) => `默认笔刷已设为「${b}」`,
      toastModeInstant: '已切为「划过即高亮」模式',
      toastModeClick: '已切为「点标高亮」模式',
      toastCopiedQuote: '已复制高亮原文',
      toastCopiedMd: '已复制 Markdown 笔记',
      toastCopiedClip: '未找到输入框，已复制到剪贴板',
      toastNothingSend: '当前没有可引用的标记',
      toastNothingExport: '当前没有可导出的标记',
      toastQuoteSaved: '已保存并插入官方 Quote 胶囊',
      toastQuoteInserted: '已插入官方 Quote 胶囊',
      toastPlainSaved: '已保存并填入输入框',
      toastPlainInserted: '已填入输入框，按 Enter 发送',
      toastQuoteBatch: (n) => `已插入 ${n} 条 Quote 胶囊与评论`,
      toastPlainBatch: '已打包填入输入框',
      toastNotVisible: '该原文当前未展开或不在视口中',
      toastLoadingHistory: (shown, total) =>
        shown && total ? `正在加载更早历史并定位原文 (${shown}/${total})…` : '正在加载更早历史并定位原文…',
      toastNotFoundHistory: '未在历史记录中找到原文（可能已被压缩或回滚）',
      toastJumpCancelled: '已取消定位',
      cancelBtn: '取消',
      turnTag: (n) => `#${n}`,
      turnTip: (n) => `第 ${n} 轮`,
      toastOpenSidebar: (title) => `请从左侧栏打开「${title}」，打开后将自动定位`,
    },
    en: {
      colors: { amber: 'Key', sage: 'OK', cobalt: 'Check', coral: 'Issue', violet: 'Idea', orange: 'Todo', lime: 'Draft', slate: 'Note' },
      brushes: { marker: 'Marker', watercolor: 'Watercolor', underline: 'Underline', wavy: 'Wavy' },
      sampleText: 'Sample',
      fabLabel: 'Notes',
      fabTitle: `Hover or click to expand · Auto-collapses on leave · Drag to dock (${K_ALTS}M)`,
      quickMarkAria: (c, b) => `Highlight (${c} · ${b})`,
      quickMarkTitle: (c, b) => `Highlight (${c} · ${b}) · 1-8 color · C comment`,
      quickPinAria: 'Pin to desktop',
      quickPinTitle: 'Pin to desktop (P · vector spotlight card)',
      pinToDesktop: 'Pin to desktop',
      pinModeFocus: 'Focus',
      pinModeClear: 'Original',
      pinCopy: 'Copy',
      pinCopied: 'Copied',
      toastPinned: 'Pinned to desktop (scroll to zoom, right-click to copy image)',
      toastPinnedInPage: 'Pinned floating note (drag to move, hover for controls)',
      toastPinFail: (e) => `Pin failed: ${e}`,
      quickDelAria: 'Delete highlight',
      quickDelTitle: `Delete highlight (${K_ALT}D / D / Backspace)`,
      hoverHead: (c, n) => `${c} · ${n} ${n === 1 ? 'note' : 'notes'}`,
      hoverHint: `Click edit · ${K_ALT}D / D delete`,
      badgeTitle: (n) => `${n} ${n === 1 ? 'note' : 'notes'} · Click to view`,
      undo: 'Undo',
      agentPrefix: 'Agent: ',
      popNewAria: 'Add comment',
      popEditAria: 'Highlight & comments',
      popNewPh: 'Add a note or feedback…',
      popReplyPh: 'Add a reply…',
      popAddFirstPh: 'Add a note to this highlight…',
      popHintNew: `${K_MOD}↵ Save · ${K_SMOD}↵ Quote`,
      popHintReply: `${K_MOD}↵ Add`,
      btnSave: 'Save',
      btnSaveQuote: 'Save & Quote',
      btnSaveQuoteTitle: 'Save and insert native Quote pill into composer',
      btnAdd: 'Add',
      btnEdit: 'Edit',
      btnDelete: 'Delete',
      btnCancel: 'Cancel',
      colorTip: (c) => `Color: ${c}`,
      brushTip: 'Switch current or default brush',
      brushSecCurrent: 'This highlight',
      brushSecDefault: 'Default brush',
      brushInstantToggle: 'Instant highlight',
      markDone: 'Mark as done',
      reopen: 'Reopen',
      doneTag: 'Done',
      quoteToAgent: 'Quote to Agent',
      quoteToCurrent: 'Quote into current input',
      copyText: 'Copy text',
      deleteUndoable: 'Delete (undoable)',
      close: 'Close',
      closeEsc: 'Close (Esc)',
      drawerAria: 'Chat annotations drawer',
      drawerBack: 'Back to list',
      drawerSettingsTitle: 'Settings',
      drawerTitleSettings: 'Settings',
      drawerExpandTitle: `Wide overview (${K_ALTS}O)`,
      drawerTitleConv: (n) => `This Chat (${n})`,
      drawerTitleProject: (n) => `This Project (${n})`,
      drawerTitleAll: (n) => `All Notes (${n})`,
      scopeAria: 'Scope',
      scopeConv: 'Chat',
      scopeProject: 'Project',
      scopeAll: 'All',
      scopeProjectTip: (name) => `Project: ${name}`,
      projFilterAria: 'Filter by project',
      convFilterAria: 'Filter by chat',
      allProjectsOpt: (n) => `All projects (${n})`,
      allConvsOpt: (n) => `All chats (${n})`,
      subbarClick: (b) => `Click · ${b}`,
      subbarInstant: (b) => `Instant · ${b}`,
      penPillTitle: 'Open settings for mode, color & brush',
      clearDoneBtn: (n) => `Clear done (${n})`,
      clearDoneTitle: 'Clear completed highlights in this chat (undoable)',
      clearMenuBtn: 'Clear',
      clearMenuTitle: 'Quick-clear highlights or comments in this scope (undoable)',
      clearScopeConv: 'Scope · This chat',
      clearScopeProject: 'Scope · This project (active)',
      clearScopeAll: 'Scope · All active chats',
      clearScopeFilteredProj: 'Scope · Filtered project',
      clearScopeFilteredConv: 'Scope · Filtered chat',
      clearHighlightsTitle: 'Clear highlights',
      clearHighlightsDesc: 'Highlight-only marks; keeps comments',
      clearCommentsTitle: 'Clear comments',
      clearCommentsDesc: 'Marks with comments; keeps highlights',
      toastClearedHighlights: (scopeLabel, n, convs) =>
        convs > 1
          ? `Cleared ${n} highlights in ${scopeLabel} (${convs} chats)`
          : `Cleared ${n} ${n === 1 ? 'highlight' : 'highlights'} in ${scopeLabel}`,
      toastClearedComments: (scopeLabel, n, convs) =>
        convs > 1
          ? `Cleared ${n} commented notes in ${scopeLabel} (${convs} chats)`
          : `Cleared ${n} commented ${n === 1 ? 'note' : 'notes'} in ${scopeLabel}`,
      scopeNameConv: 'this chat',
      scopeNameProject: 'this project',
      scopeNameAll: 'all active chats',
      scopeNameFilteredProj: 'selected project',
      scopeNameFilteredConv: 'selected chat',
      tabAll: 'All',
      tabComments: 'Notes',
      tabHighlights: 'Marks',
      tabOpen: 'Open',
      tabOpenN: (n) => `Open ${n}`,
      chipAll: 'All',
      chipAllShort: 'All',
      searchConvPh: 'Filter this chat…',
      searchGlobalPh: 'Search highlights or notes…',
      emptyScoped: 'No highlights in this view.',
      emptySearch: 'No matching highlights.',
      emptyClickMode: (b) => `Select text and click the top-right badge to mark with ${b} (1-8 color, C note).\nCopying and double-clicking stay untouched.`,
      emptyInstantMode: (b) => `Drag across text to highlight immediately with ${b}.\nClick any highlight to edit or comment.`,
      btnQuoteBatch: (n) => `Quote (${n})`,
      batchBtnTitle: 'Insert visible highlights & notes as native Quote pills',
      btnCopyMd: 'Copy MD',
      btnExportMd: 'Export MD',
      btnExportMdN: (n) => `Export MD (${n})`,
      jumpToText: 'Jump to text',
      commentBtn: 'Comment',
      jumpToSource: 'Jump to source chat',
      groupNow: 'Now · ',
      groupCount: (n) => `${n}`,
      unassignedProject: 'Unassigned',
      // Archive & Deleted Conversation Lifecycle
      archiveConv: 'Archive chat',
      unarchiveConv: 'Restore chat',
      archiveCurBtn: 'Archive',
      unarchiveCurBtn: 'Archived · Restore',
      archiveCurTitle: 'Move all highlights & notes in this chat into Archived',
      unarchiveCurTitle: 'Restore this chat from Archived',
      deleteConv: 'Delete all notes in chat (undoable)',
      archiveDrawerTitle: (c, n) => `Archived · ${c} ${c === 1 ? 'chat' : 'chats'} · ${n}`,
      archiveNavTitle: (c) => `Archived (${c})`,
      badgeArchived: 'Archived',
      badgeDeleted: 'Deleted',
      clearDeletedBtn: (n) => `Clear deleted (${n})`,
      clearDeletedTitle: 'Remove annotations from deleted chats (undoable)',
      toastArchived: 'Moved chat highlights & notes to Archived',
      toastUnarchived: 'Restored chat annotations',
      toastDeletedConv: (n) => `Deleted all ${n} annotations in chat`,
      toastPurgedDeleted: (c, n) => `Cleared ${n} notes across ${c} deleted chats`,
      toastConvDeleted: 'Original chat was deleted — copy or quote its notes directly',
      toastConvArchived: (title) => `"${title}" is archived — restore it first or open from archive`,
      setModeLabel: 'Selection Mode',
      setModeDescClick: 'Click Badge: shows a top-right mark button; copying never triggers highlights.',
      setModeDescInstant: 'Instant: dragging highlights immediately (double-click stays safe).',
      modeClick: 'Click Badge',
      modeInstant: 'Instant',
      setColorLabel: 'Default Color',
      setBrushLabel: 'Default Brush',
      applyAllBtn: (b) => `Apply ${b} to all in this chat`,
      setQuoteLabel: `Sync Native Quote ${K_QUOTE}`,
      setQuoteDesc: `Also highlight text when using Quote ${K_QUOTE} (off by default)`,
      setLangLabel: 'Language',
      langAuto: 'Auto',
      langZh: '中文',
      langEn: 'EN',
      setUpdLabel: 'Version & Auto-Update',
      updDescDefault: 'Auto-updates by default; data stays isolated outside the plugin folder.',
      updDescAvailable: (v) => `Update v${v} ready (SHA-512 verified); data stays intact.`,
      updAuto: 'Auto',
      updNotify: 'Notify',
      updOff: 'Off',
      updCheck: 'Check for updates',
      updNow: (v) => `Update to v${v}`,
      updBusy: 'Working…',
      updUpToDate: (v) => `Up to date (v${v})`,
      updFound: (v) => `Update v${v} available`,
      updApplied: (v) => `Updated to v${v}; reloading automatically`,
      updNoAction: 'Already up to date',
      updUnpublished: 'Local dev build (online updates activate after npm publish)',
      updPreviewMode: 'Online updates are unavailable in local preview mode',
      updFailed: (e) => `Update failed: ${e}`,
      hubTitle: 'Annotations Hub',
      hubNavAria: 'Filter by project and chat',
      hubStats: (a, c, u) => `${a} marks · ${c} notes · ${u} open`,
      hubAll: 'All Notes',
      hubNowTag: 'Now',
      hubCurrentConv: 'Current Chat',
      hubProjectsSec: 'Projects & Chats',
      toastMarked: (b, c) => `Marked (${c} · ${b}) — click × or press ${K_ALT}D to undo`,
      toastMarkedCmt: (c) => `Added highlight & note (${c})`,
      toastMarkedSimple: (c) => `Highlighted (${c})`,
      toastSaveFail: (e) => `Save failed: ${e}`,
      toastDeleted: 'Highlight deleted',
      toastRestored: 'Highlight restored',
      toastCleared: (n) => `Cleared ${n} completed highlights`,
      toastRestoredN: (n) => `Restored ${n} highlights`,
      toastNoSwitch: 'No highlights to update in this chat',
      toastAppliedAll: (b) => `Updated all highlights in this chat to ${b}`,
      toastBrushDefault: (b) => `Default brush set to ${b}`,
      toastModeInstant: 'Switched to Instant Highlight mode',
      toastModeClick: 'Switched to Click Badge mode',
      toastCopiedQuote: 'Copied highlighted text',
      toastCopiedMd: 'Copied Markdown notes',
      toastCopiedClip: 'Composer not found; copied to clipboard',
      toastNothingSend: 'No highlights to quote',
      toastNothingExport: 'No highlights to export',
      toastQuoteSaved: 'Saved & inserted native Quote pill',
      toastQuoteInserted: 'Inserted native Quote pill',
      toastPlainSaved: 'Saved & pasted into composer',
      toastPlainInserted: 'Pasted into composer — press Enter to send',
      toastQuoteBatch: (n) => `Inserted ${n} Quote pills`,
      toastPlainBatch: 'Pasted batch feedback into composer',
      toastNotVisible: 'Source text is not currently visible in view',
      toastLoadingHistory: (shown, total) =>
        shown && total ? `Loading earlier messages to locate quote (${shown}/${total})…` : 'Loading earlier messages to locate quote…',
      toastNotFoundHistory: 'Quote not found in loaded history (may have been compacted or reverted)',
      toastJumpCancelled: 'Navigation cancelled',
      cancelBtn: 'Cancel',
      turnTag: (n) => `#${n}`,
      turnTip: (n) => `Turn ${n}`,
      toastOpenSidebar: (title) => `Open "${title}" from the sidebar to jump there`,
    },
  };

  function resolveLang(pref) {
    if (pref === 'zh' || pref === 'en') return pref;
    const docLang = String(doc.documentElement?.lang || '').trim();
    if (/^zh\b/i.test(docLang)) return 'zh';
    // Antigravity Electron keeps <html lang="en"> even on zh-CN systems, so prioritize navigator.language next
    const navLang = String(win.navigator?.language || '').trim();
    if (/^zh\b/i.test(navLang)) return 'zh';
    if (/^en\b/i.test(navLang)) return 'en';
    if (/^en\b/i.test(docLang)) return 'en';
    return 'en';
  }

  const COLOR_LABEL = I18N.zh.colors;
  const BRUSH_LABEL = I18N.zh.brushes;

  // Textbook Watercolor Highlighter ink (paired with same-hue foreground text via Custom Highlight API)
  const WATERCOLOR_INK = {
    light: {
      amber: { edge: 'rgba(253, 230, 138, 0.78)', mid: 'rgba(253, 230, 138, 0.72)', core: 'rgba(253, 230, 138, 0.68)' },
      sage: { edge: 'rgba(167, 243, 208, 0.74)', mid: 'rgba(167, 243, 208, 0.68)', core: 'rgba(167, 243, 208, 0.64)' },
      cobalt: { edge: 'rgba(186, 230, 253, 0.78)', mid: 'rgba(186, 230, 253, 0.72)', core: 'rgba(186, 230, 253, 0.68)' },
      coral: { edge: 'rgba(254, 205, 211, 0.80)', mid: 'rgba(254, 205, 211, 0.74)', core: 'rgba(254, 205, 211, 0.70)' },
      violet: { edge: 'rgba(221, 214, 254, 0.78)', mid: 'rgba(221, 214, 254, 0.72)', core: 'rgba(221, 214, 254, 0.68)' },
      orange: { edge: 'rgba(254, 215, 170, 0.78)', mid: 'rgba(254, 215, 170, 0.72)', core: 'rgba(254, 215, 170, 0.68)' },
      lime: { edge: 'rgba(217, 249, 157, 0.74)', mid: 'rgba(217, 249, 157, 0.68)', core: 'rgba(217, 249, 157, 0.64)' },
      slate: { edge: 'rgba(226, 232, 240, 0.82)', mid: 'rgba(226, 232, 240, 0.76)', core: 'rgba(226, 232, 240, 0.72)' },
    },
    dark: {
      amber: { edge: 'rgba(245, 180, 48, 0.30)', mid: 'rgba(245, 180, 48, 0.26)', core: 'rgba(245, 180, 48, 0.24)' },
      sage: { edge: 'rgba(16, 185, 129, 0.30)', mid: 'rgba(16, 185, 129, 0.26)', core: 'rgba(16, 185, 129, 0.24)' },
      cobalt: { edge: 'rgba(56, 189, 248, 0.30)', mid: 'rgba(56, 189, 248, 0.26)', core: 'rgba(56, 189, 248, 0.24)' },
      coral: { edge: 'rgba(244, 63, 94, 0.31)', mid: 'rgba(244, 63, 94, 0.27)', core: 'rgba(244, 63, 94, 0.25)' },
      violet: { edge: 'rgba(139, 92, 246, 0.32)', mid: 'rgba(139, 92, 246, 0.28)', core: 'rgba(139, 92, 246, 0.26)' },
      orange: { edge: 'rgba(249, 115, 22, 0.31)', mid: 'rgba(249, 115, 22, 0.27)', core: 'rgba(249, 115, 22, 0.25)' },
      lime: { edge: 'rgba(132, 204, 22, 0.29)', mid: 'rgba(132, 204, 22, 0.25)', core: 'rgba(132, 204, 22, 0.23)' },
      slate: { edge: 'rgba(148, 163, 184, 0.30)', mid: 'rgba(148, 163, 184, 0.26)', core: 'rgba(148, 163, 184, 0.24)' },
    },
  };

  const HL_PREFIX = 'ag-ann-hl-';
  const SETTINGS_STORAGE_KEY = 'ag_chat_annotator_settings_v1';
  const STYLE_CACHE_STORAGE_KEY = 'ag_chat_annotator_style_cache_v1';
  const LEGACY_QUOTE_SYNC_KEY = 'ag_chat_annotator_quote_sync_v1';

  const EDITABLE_SEL = '[contenteditable="true"], textarea, input, [data-testid="agent-input-box"], [data-testid="composer-editor"]';
  const SIDE_PANEL_SEL = '[data-side-panel-focus-scope="true"], [data-testid="side-question-panel"]';
  const QUOTE_PILL_SEL = '[data-testid="quote-scope-pill"], [data-testid="side-question-quote-pill"]';
  const INTERACTIVE_SKIP_SEL = `a, button, input, textarea, select, [contenteditable="true"], summary, [role="button"], [data-lexical-decorator="true"], ${QUOTE_PILL_SEL}`;
  const COMPOSER_TARGETS = [
    '[data-testid="agent-input-box"] [data-lexical-editor="true"]',
    '[data-testid="composer-editor"] [data-lexical-editor="true"]',
    '[data-testid="agent-input-box"] [contenteditable="true"]',
    '[data-testid="composer-editor"] [contenteditable="true"]',
    '[data-testid="agent-input-box"] textarea',
    '[data-testid="composer-editor"] textarea',
    '.agy-composer [contenteditable="true"]',
    '.ProseMirror[contenteditable="true"]',
  ];
  const NATIVE_QUOTE_BTN_SEL =
    '[data-testid="selection-quote-button"], .selection-quote-popup button[data-testid*="quote"], .agy-selection-pill button[data-testid*="quote"]';
  const NATIVE_SIDE_BTN_SEL =
    '[data-testid="selection-btw-button"], [data-testid="selection-side-question-button"], .selection-quote-popup button[data-testid*="btw"], .selection-quote-popup button[data-testid*="side"], .agy-selection-pill button[data-testid*="btw"], .agy-selection-pill button[data-testid*="side"]';

  function normalizeActionText(raw) {
    return String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[\s+·•]+/g, '')
      .toLowerCase();
  }

  function detectNativeSelectionAction(evOrTarget) {
    const pathNodes =
      typeof evOrTarget?.composedPath === 'function'
        ? evOrTarget.composedPath()
        : [evOrTarget?.target || evOrTarget].filter(Boolean);

    for (const rawNode of pathNodes) {
      if (!rawNode || rawNode === win || rawNode === doc) continue;
      const node = rawNode.nodeType === 1 ? rawNode : rawNode.parentElement;
      if (!node || typeof node.closest !== 'function') continue;
      if (isInsideOwnUi(node)) return '';

      if (node.matches?.(NATIVE_QUOTE_BTN_SEL) || node.closest(NATIVE_QUOTE_BTN_SEL)) return 'quote';
      if (node.matches?.(NATIVE_SIDE_BTN_SEL) || node.closest(NATIVE_SIDE_BTN_SEL)) return 'side';

      const tid = String(node.getAttribute?.('data-testid') || '').toLowerCase();
      if (tid) {
        if ((tid.includes('quote') && !tid.includes('pill')) || tid === 'selection-quote-button') return 'quote';
        if (tid.includes('btw') || (tid.includes('side-question') && tid.includes('button'))) return 'side';
      }

      // Skip large containers or composer inputs
      if (node.closest?.('[data-testid="agent-input-box"], [data-testid="composer-editor"]')) continue;
      const aria = normalizeActionText(node.getAttribute?.('aria-label') || node.getAttribute?.('title') || '');
      if (aria && aria.length <= 40) {
        if (/^(?:quote|引用)(?:[⌘⌃ctrl]*l)?$/.test(aria)) return 'quote';
        if (/^(?:sidequestion|侧边追问|btw|askbtw)(?:[⌘⌃ctrl]*e)?$/.test(aria)) return 'side';
      }

      const compact = normalizeActionText(node.textContent || '');
      if (compact.length >= 2 && compact.length <= 28) {
        if (/^(?:quote|引用)(?:[⌘⌃altshiftctrl]*l)?$/.test(compact)) return 'quote';
        if (/^(?:sidequestion|侧边追问)(?:[⌘⌃altshiftctrl]*e)?$/.test(compact)) return 'side';
      }
    }
    return '';
  }

  const ICONS = {
    comment:
      'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
    bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
    check: 'M20 6L9 17l-5-5',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
    trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
    close: 'M18 6L6 18M6 6l12 12',
    jump: 'M12 19V5m0 0l-6 6m6-6l6 6',
    copy: 'M9 9h11v11H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
    folder: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
    external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3',
    settings:
      'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    caretDown: 'M6 9l6 6 6-6',
    back: 'M15 18l-6-6 6-6',
    highlighter: 'M15.2 4.8l4 4L9.4 18.6 4.5 20l1.4-4.9L15.2 4.8z M12.8 7.2l4 4',
    archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
    unarchive: 'M21 8v13H3V8M1 3h22v5H1zM12 17v-6m-3 3l3-3 3 3',
    session: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    pin: 'M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1h.5V3h-9v2H8a1 1 0 0 1 1 1z',
    grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  };

  function el(tag, attrs, text) {
    const node = doc.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svgIcon(name, size = 14) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[name] || ICONS.bookmark);
    svg.appendChild(path);
    return svg;
  }

  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function hashSeed(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function normalizeFabDock(raw, fallback = { edge: 'right', ratio: 0 }) {
    const valid = fallback && (fallback.edge === 'right' || fallback.edge === 'left' || fallback.edge === 'top')
      ? { edge: fallback.edge, ratio: Number.isFinite(Number(fallback.ratio)) ? Math.max(0, Math.min(1, Number(fallback.ratio))) : 0 }
      : { edge: 'right', ratio: 0 };
    if (!raw || typeof raw !== 'object') return valid;
    const edge = String(raw.edge || '').trim().toLowerCase();
    if (edge !== 'right' && edge !== 'left' && edge !== 'top') return valid;
    const n = Number(raw.ratio);
    const ratio = Number.isFinite(n) ? Math.round(Math.max(0, Math.min(1, n)) * 10000) / 10000 : valid.ratio;
    return { edge, ratio };
  }

  function loadSettings() {
    const defaults = {
      language: 'auto',
      autoHighlight: false,
      autoModeUserPicked: false,
      defaultColor: 'amber',
      defaultStyle: 'marker',
      styleUserPicked: false,
      syncNativeQuote: false,
      quoteSyncUserPicked: false,
      updateMode: 'auto',
      updateModeUserPicked: false,
      fabDock: { edge: 'right', ratio: 0 },
    };
    try {
      const raw = win.localStorage?.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.language === 'auto' || parsed.language === 'zh' || parsed.language === 'en') {
            defaults.language = parsed.language;
          }
          // Migrate unpicked v1.6–v1.8 autoHighlight=true default cleanly to non-intrusive Quick-Mark mode (false);
          // preserve explicit user mode toggles (autoModeUserPicked=true)!
          if (parsed.autoModeUserPicked === true && typeof parsed.autoHighlight === 'boolean') {
            defaults.autoHighlight = parsed.autoHighlight;
            defaults.autoModeUserPicked = true;
          } else if (parsed.autoHighlight === false) {
            defaults.autoHighlight = false;
          }
          if (COLOR_LABEL[parsed.defaultColor]) defaults.defaultColor = parsed.defaultColor;
          // Migrate unpicked v1.6.0 watercolor default smoothly to calm 'marker'; preserve explicit user picks!
          if (parsed.styleUserPicked === true && BRUSH_LABEL[parsed.defaultStyle]) {
            defaults.defaultStyle = parsed.defaultStyle;
            defaults.styleUserPicked = true;
          } else if (parsed.defaultStyle && parsed.defaultStyle !== 'watercolor' && BRUSH_LABEL[parsed.defaultStyle]) {
            defaults.defaultStyle = parsed.defaultStyle;
            defaults.styleUserPicked = true;
          }
          // Default syncNativeQuote is now OFF so native Quote/Side Question won't leave unwanted highlights; preserve explicit opt-in!
          if (parsed.quoteSyncUserPicked === true && typeof parsed.syncNativeQuote === 'boolean') {
            defaults.syncNativeQuote = parsed.syncNativeQuote;
            defaults.quoteSyncUserPicked = true;
          }
          // Migrate unpicked legacy 'notify' smoothly to default 'auto'; preserve explicit user picks!
          if (parsed.updateModeUserPicked === true && (parsed.updateMode === 'off' || parsed.updateMode === 'notify' || parsed.updateMode === 'auto')) {
            defaults.updateMode = parsed.updateMode;
            defaults.updateModeUserPicked = true;
          } else if (parsed.updateMode === 'off' || parsed.updateMode === 'auto') {
            defaults.updateMode = parsed.updateMode;
          }
          if (parsed.fabDock && typeof parsed.fabDock === 'object') {
            defaults.fabDock = normalizeFabDock(parsed.fabDock, defaults.fabDock);
          }
        }
      }
    } catch {}
    return defaults;
  }

  function saveSettings(settings) {
    try {
      win.localStorage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      win.localStorage?.setItem(LEGACY_QUOTE_SYNC_KEY, settings.syncNativeQuote ? '1' : '0');
    } catch {}
  }

  function loadStyleCache() {
    try {
      const parsed = JSON.parse(win.localStorage?.getItem(STYLE_CACHE_STORAGE_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveStyleCache(map) {
    try {
      const entries = Object.entries(map || {});
      const trimmed = entries.length > 1500 ? Object.fromEntries(entries.slice(-1200)) : map;
      win.localStorage?.setItem(STYLE_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {}
  }

  function isEditableTarget(node) {
    if (!node) return false;
    const elem = node.nodeType === 1 ? node : node.parentElement;
    if (!elem) return false;
    if (/^(INPUT|TEXTAREA|SELECT)$/i.test(elem.tagName) || elem.isContentEditable) return true;
    return Boolean(elem.closest?.(EDITABLE_SEL));
  }

  function detectDarkTheme() {
    try {
      const html = doc.documentElement;
      const body = doc.body;
      const explicitAttrs = [
        html?.getAttribute('data-theme'),
        body?.getAttribute('data-theme'),
        html?.getAttribute('data-color-scheme'),
        html?.getAttribute('data-ag-cs-mode'),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (/\bdark\b/.test(explicitAttrs)) return true;
      if (/\blight\b/.test(explicitAttrs)) return false;

      const cls = `${html?.className || ''} ${body?.className || ''}`.toLowerCase();
      if (/\bdark\b|theme-dark|obsidian-dark/.test(cls)) return true;
      if (/\blight\b|theme-light|daylight/.test(cls)) return false;

      const targets = [
        doc.querySelector('[data-testid="conversation-view"]'),
        doc.querySelector('.agy-shell'),
        body,
        html,
      ].filter(Boolean);
      for (const node of targets) {
        const bg = win.getComputedStyle?.(node)?.backgroundColor || '';
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
        if (!m) continue;
        const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
        if (alpha < 0.05) continue;
        const lum = 0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3];
        return lum < 128;
      }
      return Boolean(win.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
    } catch {
      return false;
    }
  }

  function getVisibleConversationRoots() {
    let nodes = Array.from(doc.querySelectorAll('[data-testid="conversation-view"]'));
    if (nodes.length === 0) {
      nodes = Array.from(doc.querySelectorAll('.agy-conversation'));
    }
    const connected = nodes.filter((n) => n && n.isConnected !== false);
    if (connected.length <= 1) return connected;
    const withBox = connected.map((elNode) => {
      let r = null;
      try {
        r = elNode.getBoundingClientRect();
      } catch {}
      return { el: elNode, visible: Boolean(r && r.width >= 80 && r.height >= 60) };
    });
    const visibleOnly = withBox.filter((x) => x.visible).map((x) => x.el);
    return visibleOnly.length > 0 ? visibleOnly : connected;
  }

  function getPaneContainer(convEl) {
    if (!convEl) return null;
    return convEl.closest?.('[data-tiling-pane], [data-pane-id]') || convEl.parentElement || null;
  }

  function getConversationRoot(preferredEl = null) {
    const roots = getVisibleConversationRoots();
    if (preferredEl && roots.includes(preferredEl)) return preferredEl;
    const focused = doc.querySelector('[data-tiling-pane][data-focused="true"] [data-testid="conversation-view"]');
    if (focused && roots.includes(focused)) return focused;
    const pathMatch = String(win.location?.pathname || '').match(/\/c\/([^/?#]+)/);
    if (pathMatch?.[1]) {
      let urlCid = pathMatch[1];
      try {
        urlCid = decodeURIComponent(urlCid);
      } catch {}
      const byUrl = roots.find((r) => getConversationIdForRoot(r, roots.length) === urlCid);
      if (byUrl) return byUrl;
    }
    return roots[0] || null;
  }

  function isLargeScrollContainer(node, minW = 240, minH = 200) {
    if (!node || node.nodeType !== 1) return false;
    if (/^(PRE|CODE|TEXTAREA)$/i.test(node.tagName)) return false;
    try {
      const cs = win.getComputedStyle?.(node);
      if (!cs) return false;
      const oy = cs.overflowY || '';
      if (!/(auto|scroll|overlay)/.test(oy)) return false;
      const r = node.getBoundingClientRect();
      return r.width >= minW && r.height >= minH;
    } catch {
      return false;
    }
  }

  function getScrollViewport(convEl = null) {
    const conv = convEl || getConversationRoot();
    if (!conv) return null;
    const explicit =
      conv.querySelector('[data-testid="autoscroll-viewport"]') ||
      conv.querySelector('.agy-scroll-viewport') ||
      conv.querySelector('[data-radix-scroll-area-viewport]');
    if (explicit && isLargeScrollContainer(explicit, 160, 120)) return explicit;

    const convRect = conv.getBoundingClientRect();
    const minW = Math.max(160, convRect.width * 0.55);
    const minH = Math.max(120, convRect.height * 0.45);
    if (isLargeScrollContainer(conv, minW, minH) && conv.scrollHeight > conv.clientHeight + 4) return conv;

    // Check large scrollable descendants (ignoring tiny code/tool overflow boxes!)
    const candidates = conv.querySelectorAll('div, section, main');
    let best = null;
    let bestArea = 0;
    for (let i = 0; i < candidates.length && i < 160; i++) {
      const c = candidates[i];
      if (!isLargeScrollContainer(c, minW, minH)) continue;
      const r = c.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) {
        bestArea = area;
        best = c;
      }
    }
    if (best) return best;

    // Check scrollable ancestors within this pane only (stop before split root!)
    const stopAt = conv.closest?.('[data-split-root]') || doc.body;
    for (let p = conv.parentElement; p && p !== stopAt && p !== doc.body; p = p.parentElement) {
      if (isLargeScrollContainer(p, minW, minH)) return p;
    }
    return conv;
  }

  function collectScrollSnapshot(convEl = null) {
    const snaps = [];
    const seen = new Set();
    const add = (node) => {
      if (!node || seen.has(node)) return;
      seen.add(node);
      snaps.push({ node, top: node.scrollTop ?? 0 });
    };
    const conv = convEl || getConversationRoot();
    const vp = getScrollViewport(conv);
    if (vp) add(vp);
    if (conv) {
      add(conv);
      for (let p = conv.parentElement; p && p !== doc.documentElement; p = p.parentElement) {
        if (p.scrollHeight > p.clientHeight + 8) add(p);
      }
    }
    if (doc.scrollingElement) add(doc.scrollingElement);
    return snaps;
  }

  function getConversationIdForRoot(conv, totalRoots = 1) {
    if (conv) {
      const direct =
        conv.getAttribute?.('data-cascade-id') ||
        conv.getAttribute?.('data-quotable-pane-cascade-id') ||
        conv.getAttribute?.('data-chat-drop-id');
      if (direct && direct.trim()) return direct.trim();

      // Check enclosing pane wrapper without escaping past [data-split-root]
      const splitRoot = conv.closest?.('[data-split-root]');
      for (let cur = conv.parentElement; cur && cur !== splitRoot && cur !== doc.body; cur = cur.parentElement) {
        const up =
          cur.getAttribute?.('data-cascade-id') ||
          cur.getAttribute?.('data-quotable-pane-cascade-id') ||
          cur.getAttribute?.('data-chat-drop-id');
        if (up && up.trim()) return up.trim();
        if (cur.hasAttribute?.('data-tiling-pane')) break;
      }

      const inner = conv.querySelector?.('[data-cascade-id], [data-quotable-pane-cascade-id]');
      const innerId = inner?.getAttribute?.('data-cascade-id') || inner?.getAttribute?.('data-quotable-pane-cascade-id');
      if (innerId && innerId.trim()) return innerId.trim();
    }

    if (totalRoots <= 1) {
      const pathMatch = String(win.location?.pathname || '').match(/\/c\/([^/?#]+)/);
      if (pathMatch?.[1]) {
        try {
          return decodeURIComponent(pathMatch[1]);
        } catch {
          return pathMatch[1];
        }
      }
      const selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"][data-cascade-id]');
      const rowId = selRow?.getAttribute?.('data-cascade-id');
      if (rowId && rowId.trim()) return rowId.trim();
      return conv ? '__active_view__' : '';
    }
    const paneId = conv?.closest?.('[data-pane-id]')?.getAttribute?.('data-pane-id');
    return paneId ? `__pane_${paneId}__` : '__active_view__';
  }

  function getConversationId(convEl = null) {
    const roots = getVisibleConversationRoots();
    const conv = convEl || getConversationRoot();
    return getConversationIdForRoot(conv, roots.length || 1);
  }

  function isUuidLike(str) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(str || '').trim());
  }

  function cleanSidebarTitle(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const firstLine = s.split(/\r?\n/)[0].trim();
    return firstLine
      .replace(/(?:\s+(?:[⌘⌃⌥⇧]+[0-9A-Za-z]|Ctrl\+\d+|\d+\s*(?:s|m|h|d|w|mo|y)(?:\s+ago)?|just now|刚刚|\d+\s*(?:秒|分钟|小时|天)前))+$/i, '')
      .trim()
      .slice(0, 120);
  }

  function readBreadcrumbMeta(convEl = null) {
    const pane = getPaneContainer(convEl);
    const scopes = [pane, doc].filter(Boolean);
    for (const sc of scopes) {
      const segs = Array.from(sc.querySelectorAll?.('[data-testid="breadcrumb-segment"]') || [])
        .map((n) => String(n.textContent || '').trim())
        .filter(Boolean);
      if (segs.length >= 2) {
        return { projectName: segs[0].slice(0, 120), sessionName: segs[segs.length - 1].slice(0, 120) };
      }
    }
    return { projectName: '', sessionName: '' };
  }

  function getConversationTitleForRoot(convEl = null, cid = '') {
    if (cid) {
      const escaped = String(cid).replace(/"/g, '\\"');
      const exactRow = doc.querySelector(`[data-testid="conversation-row-sidebar"][data-cascade-id="${escaped}"]`);
      const exactTitle = cleanSidebarTitle(exactRow?.innerText || exactRow?.textContent);
      if (exactTitle) return exactTitle;
    }
    const pane = getPaneContainer(convEl);
    const paneHeader = pane?.querySelector?.('[data-testid*="conversation-title"], [data-testid*="pane-title"]');
    const paneTitle = cleanSidebarTitle(paneHeader?.textContent);
    if (paneTitle) return paneTitle;
    const bc = readBreadcrumbMeta(convEl);
    if (bc.sessionName && (!cid || getVisibleConversationRoots().length <= 1 || pane)) {
      return bc.sessionName;
    }
    const selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
    const rowTitle = cleanSidebarTitle(selRow?.innerText || selRow?.textContent);
    if (rowTitle && (!cid || selRow?.getAttribute?.('data-cascade-id') === cid)) return rowTitle;
    const title = String(doc.title || '')
      .replace(/\s*[-—|]\s*Antigravity.*$/i, '')
      .trim();
    const parts = title.split(/\s+[-—]\s+/);
    return (parts[0] || title).trim().slice(0, 120);
  }

  function getConversationTitle() {
    return getConversationTitleForRoot(getConversationRoot(), getConversationId());
  }

  function getProjectMetaForRoot(convEl = null) {
    const conv = convEl || getConversationRoot();
    const pane = getPaneContainer(conv);
    const selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
    let projectId = '';
    let projectName = '';

    const probeAttrs = ['data-project-id', 'data-workspace-id'];
    const roots = [conv, pane, selRow, doc.querySelector('[data-tiling-pane][data-focused="true"]'), doc.body];
    for (const r of roots) {
      if (!r || projectId) continue;
      for (const attr of probeAttrs) {
        const hit = r.getAttribute?.(attr) || r.closest?.(`[${attr}]`)?.getAttribute?.(attr);
        if (hit && hit.trim()) {
          projectId = hit.trim();
          const nameHolder = r.closest?.(`[${attr}]`) || r;
          const explicitName = nameHolder.getAttribute?.('data-project-name') || nameHolder.getAttribute?.('data-workspace-name');
          if (explicitName && explicitName.trim()) projectName = explicitName.trim();
          break;
        }
      }
    }
    if (!projectId) {
      for (const attr of probeAttrs) {
        const elWithAttr = doc.querySelector(`[${attr}]`);
        const val = elWithAttr?.getAttribute?.(attr);
        if (val && val.trim()) {
          projectId = val.trim();
          const explicitName = elWithAttr.getAttribute?.('data-project-name') || elWithAttr.getAttribute?.('data-workspace-name');
          if (explicitName && explicitName.trim()) projectName = explicitName.trim();
          break;
        }
      }
    }
    if (!projectId) {
      try {
        const sp = new URLSearchParams(win.location?.search || '');
        projectId = (sp.get('project') || sp.get('workspace') || sp.get('folder') || '').trim();
      } catch {}
    }
    // Prefer friendly project name from top breadcrumb or sidebar project-header over raw UUID!
    if (!projectName || isUuidLike(projectName)) {
      const bc = readBreadcrumbMeta(conv);
      if (bc.projectName && !isUuidLike(bc.projectName)) {
        projectName = bc.projectName;
      }
    }
    if ((!projectName || isUuidLike(projectName)) && selRow) {
      let cur = selRow.parentElement;
      for (let depth = 0; depth < 6 && cur; depth++) {
        const ph = cur.querySelector?.('[data-testid="project-header"]');
        if (ph) {
          const lbl = (ph.getAttribute?.('data-project-label') || ph.textContent || '').trim();
          if (lbl && lbl.length <= 80 && !isUuidLike(lbl)) {
            projectName = lbl;
            break;
          }
        }
        cur = cur.parentElement;
      }
      if (!projectName || isUuidLike(projectName)) {
        const group = selRow.closest?.('[data-project-id], [data-workspace-id], [data-testid*="project-group"], section');
        const header = group?.querySelector?.('[data-testid*="project-name"], [data-testid*="project-title"], h2, h3, summary');
        const hTxt = header?.textContent?.trim();
        if (hTxt && hTxt.length <= 80 && !isUuidLike(hTxt)) projectName = hTxt;
      }
    }
    if (!projectName && projectId) {
      const cleaned = projectId.replace(/^file:\/\//i, '').replace(/\/+$/, '');
      projectName = cleaned.split(/[\\/]/).filter(Boolean).pop() || projectId;
    }
    return { projectId: projectId.slice(0, 160), projectName: projectName.slice(0, 120) };
  }

  function getProjectMeta() {
    return getProjectMetaForRoot(getConversationRoot());
  }

  function findMainComposerEditor(scopeConvEl = null) {
    const paneScope = getPaneContainer(scopeConvEl);
    const searchRoots = [scopeConvEl, paneScope, doc].filter(Boolean);
    const seen = new Set();
    for (const rootEl of searchRoots) {
      if (seen.has(rootEl)) continue;
      seen.add(rootEl);
      for (const sel of COMPOSER_TARGETS) {
        const nodes = rootEl.querySelectorAll(sel);
        for (const n of nodes) {
          if (!n.closest?.(SIDE_PANEL_SEL)) return n;
        }
      }
    }
    return null;
  }

  function getLexNodeClass(lex, name) {
    const entry = lex && lex._nodes && typeof lex._nodes.get === 'function' ? lex._nodes.get(name) : null;
    return typeof entry === 'function' ? entry : entry && entry.klass;
  }

  function getLexRootNode(lex) {
    const st = lex?._pendingEditorState || (typeof lex?.getEditorState === 'function' ? lex.getEditorState() : null);
    const rootNode = st && st._nodeMap && typeof st._nodeMap.get === 'function' ? st._nodeMap.get('root') : null;
    return rootNode && typeof rootNode.getWritable === 'function' ? rootNode.getWritable() : rootNode;
  }

  function countNativeQuotePills(scopeEl) {
    try {
      return (scopeEl || doc).querySelectorAll('[data-testid="quote-scope-pill"]').length;
    } catch {
      return 0;
    }
  }

  function countSideQuestionPills(scopeEl) {
    try {
      return (scopeEl || doc).querySelectorAll(
        '[data-testid="side-question-quote-pill"], [data-testid="side-question-panel"] [data-testid="quote-scope-pill"], [data-side-panel-focus-scope="true"] [data-testid="quote-scope-pill"]'
      ).length;
    } catch {
      return 0;
    }
  }

  function isSideQuestionOpen(scopeEl) {
    try {
      const root = scopeEl || doc;
      const panel = root.querySelector(
        '[data-testid="side-question-panel"], [data-testid="side-question-tab-composer"], [data-testid="side-question-tab-conversation"]'
      );
      if (!panel) return false;
      const r = panel.getBoundingClientRect?.();
      return Boolean(r && r.width > 40 && r.height > 40);
    } catch {
      return false;
    }
  }

  function extractQuotePillContentFromFiber(elNode) {
    if (!elNode) return '';
    try {
      for (let cur = elNode, depth = 0; cur && depth < 6; cur = cur.parentElement, depth++) {
        for (const k of Object.keys(cur)) {
          if (!k.startsWith('__reactFiber$') && !k.startsWith('__reactProps$')) continue;
          const v = cur[k];
          const inspect = (obj, d = 0) => {
            if (!obj || typeof obj !== 'object' || d > 4) return '';
            if (typeof obj.textBlock?.content === 'string' && obj.textBlock.content.trim()) return obj.textBlock.content.trim();
            if (typeof obj.content === 'string' && obj.content.trim() && obj.label === 'Quote') return obj.content.trim();
            if (typeof obj.data === 'string' && obj.data.includes('textBlock')) {
              try {
                const p = JSON.parse(obj.data);
                if (typeof p?.textBlock?.content === 'string') return p.textBlock.content.trim();
              } catch {}
            }
            for (const key of ['memoizedProps', 'pendingProps', 'item', 'scopeItem', 'data', 'node']) {
              if (obj[key] && typeof obj[key] === 'object') {
                const hit = inspect(obj[key], d + 1);
                if (hit) return hit;
              }
            }
            return '';
          };
          const found = inspect(v);
          if (found) return found;
        }
      }
    } catch {}
    return '';
  }

  function findClickedQuotePill(target) {
    if (!target?.closest) return null;
    if (target.closest(NATIVE_QUOTE_BTN_SEL)) return null;
    const direct = target.closest(QUOTE_PILL_SEL);
    if (direct) return direct;
    const loose = target.closest('[data-testid*="quote"], [data-testid*="scope-item"], [data-lexical-decorator="true"]');
    if (loose && !loose.closest(NATIVE_QUOTE_BTN_SEL)) return loose;
    let cur = target;
    for (let d = 0; cur && d < 4; cur = cur.parentElement, d++) {
      const txt = String(cur.textContent || '').trim();
      if (txt && txt.length <= 160 && /\bQuote\b/.test(txt) && cur.offsetWidth > 0 && cur.offsetWidth < 360) {
        if (extractQuotePillContentFromFiber(cur)) return cur;
      }
    }
    return null;
  }

  // Extract pure textBlock.content from a clicked quote pill (inspecting React Fiber props or DOM attribute/text)
  function extractQuotePillContent(pillEl) {
    if (!pillEl) return '';
    try {
      const dataAttr = pillEl.getAttribute?.('data-quote-content') || pillEl.getAttribute?.('title');
      if (dataAttr && dataAttr.trim().length >= 2) return dataAttr.trim();
      const fromFiber = extractQuotePillContentFromFiber(pillEl);
      if (fromFiber) return fromFiber;
    } catch {}
    // Fallback: strip leading "Quote" label & ellipsis from pill visible text
    const rawTxt = String(pillEl.textContent || '')
      .replace(/^[\s❝"'@\[\]]*Quote[\s·:：\]-]*/i, '')
      .replace(/[…\.]{1,3}$/, '')
      .trim();
    return rawTxt;
  }

  /**
   * Reuse Antigravity's native Lexical Quote pill (`contextScopeItemMention`).
   * CRITICAL: Keep `textBlock.content` 100% pure raw quoted text (NEVER prepend `[重点]\n`),
   * so Antigravity's native Quote jump and our fallback jump always locate the exact text!
   */
  function insertQuoteItemsIntoComposer(items, fallbackMarkdown = '', targetConvEl = null) {
    const valid = (Array.isArray(items) ? items : []).filter((it) => it && String(it.quote || '').trim());
    if (valid.length === 0) return { ok: false, mode: 'none' };
    const editor = findMainComposerEditor(targetConvEl);
    if (!editor) return { ok: false, mode: 'none' };

    try {
      editor.focus?.();
      const lex = editor.__lexicalEditor;
      const MentionCls = getLexNodeClass(lex, 'contextScopeItemMention');
      const TextCls = getLexNodeClass(lex, 'text');
      const ParaCls = getLexNodeClass(lex, 'paragraph');

      if (lex && typeof lex.update === 'function' && MentionCls && typeof MentionCls.importJSON === 'function' && TextCls && ParaCls) {
        const scope = editor.closest?.('[data-testid="agent-input-box"], .surface-composer-card') || editor;
        const beforeCount = countNativeQuotePills(scope);
        const insertedKeys = [];

        lex.update(() => {
          const rootNode = getLexRootNode(lex);
          if (!rootNode) return;
          const existing = typeof rootNode.getChildren === 'function' ? rootNode.getChildren() : [];
          const lastPara = existing.length > 0 ? existing[existing.length - 1] : null;
          const lastParaEmpty =
            lastPara &&
            typeof lastPara.append === 'function' &&
            typeof lastPara.getChildren === 'function' &&
            lastPara.getChildren().length === 0;

          let tailTextNode = null;
          valid.forEach((item, idx) => {
            // Pure raw quote inside textBlock.content so Quote jump finds exact DOM text!
            const pureQuote = String(item.rawQuote || item.quote || '').trim();
            const payload = { textBlock: { content: pureQuote, label: 'Quote' } };

            let para;
            if (idx === 0 && lastParaEmpty) {
              para = typeof lastPara.getWritable === 'function' ? lastPara.getWritable() : lastPara;
            } else {
              para = new ParaCls();
              if (typeof rootNode.append === 'function') rootNode.append(para);
            }

            const mentionNode = MentionCls.importJSON({
              trigger: '@',
              value: 'contextScopeItemMention',
              data: { data: JSON.stringify(payload) },
              type: 'contextScopeItemMention',
              version: 1,
            });

            const comment = String(item.comment || '').trim();
            const sourceNote = item.fromConvTitle ? `[${item.fromConvTitle}] ` : '';
            const afterText = comment || sourceNote ? ` ${sourceNote}${comment}` : ' ';
            const textNode = new TextCls(afterText);
            para.append(mentionNode, textNode);
            tailTextNode = textNode;
            const key = typeof mentionNode.getKey === 'function' ? mentionNode.getKey() : mentionNode.__key || '';
            if (key) insertedKeys.push(key);
          });

          if (tailTextNode && typeof tailTextNode.selectEnd === 'function') {
            tailTextNode.selectEnd();
          }
        }, { discrete: true });

        const curMap = (typeof lex.getEditorState === 'function' && lex.getEditorState()?._nodeMap) || lex._editorState?._nodeMap;
        const verifiedByMap =
          insertedKeys.length > 0 && curMap && typeof curMap.has === 'function' && insertedKeys.some((k) => curMap.has(k));
        if (verifiedByMap || countNativeQuotePills(scope) > beforeCount) {
          return { ok: true, mode: 'native-quote' };
        }
      }
    } catch {}

    const text =
      fallbackMarkdown ||
      valid
        .map((it, idx) => {
          const prefix = valid.length > 1 ? `${idx + 1}. ` : '';
          const tagPart = it.tag ? `**[${it.tag}]** ` : '';
          const quotePart = it.isCode ? `\n${it.quote}` : `「${String(it.quote).replace(/\n+/g, ' ').trim()}」`;
          const cmtPart = it.comment ? `\n   - 评论：${it.comment}` : '';
          return `${prefix}${tagPart}${it.isCode ? '代码片段：' : '原文：'}${quotePart}${cmtPart}`;
        })
        .join('\n');
    return insertPlainTextIntoComposer(editor, text) ? { ok: true, mode: 'plain-text' } : { ok: false, mode: 'none' };
  }

  function insertPlainTextIntoComposer(editor, text) {
    if (!editor || !text) return false;
    try {
      editor.focus();
      if (/^(TEXTAREA|INPUT)$/i.test(editor.tagName)) {
        const cur = String(editor.value || '');
        const prefix = cur && !cur.endsWith('\n') ? '\n\n' : '';
        const nextVal = cur + prefix + text;
        const proto = editor.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement?.prototype : win.HTMLInputElement?.prototype;
        const setter = proto && Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(editor, nextVal);
        else editor.value = nextVal;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      const sel = win.getSelection?.();
      if (sel) {
        const range = doc.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      const curText = String(editor.textContent || '').replace(/\u200B/g, '').trim();
      const payload = (curText ? '\n\n' : '') + text;
      if (typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, payload)) {
        return true;
      }
      editor.textContent = (editor.textContent || '') + payload;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  async function copyToClipboard(text) {
    if (!text) return false;
    try {
      if (win.navigator?.clipboard?.writeText) {
        await win.navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = el('textarea', { readonly: 'true' });
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:-9999px';
      doc.body.appendChild(ta);
      ta.select();
      const ok = doc.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function createRpcClient() {
    let seq = 1;
    const pending = new Map();
    const hasBinding = () => typeof G[BINDING_NAME] === 'function' || typeof win[BINDING_NAME] === 'function';

    function onResponse(resp) {
      if (!resp || !resp.id) return;
      const p = pending.get(resp.id);
      if (!p) return;
      pending.delete(resp.id);
      clearTimeout(p.timer);
      if (resp.ok) p.resolve(resp.data);
      else p.reject(new Error(resp.error || 'RPC error'));
    }

    const fallbackStore = createBrowserFallbackStore();

    function call(action, params = {}) {
      if (!hasBinding()) return Promise.resolve(fallbackStore.handle(action, params));
      const id = `r_${Date.now().toString(36)}_${seq++}`;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`RPC timeout: ${action}`));
        }, 5000);
        pending.set(id, { resolve, reject, timer });
        try {
          const fn = G[BINDING_NAME] || win[BINDING_NAME];
          fn(JSON.stringify({ id, action, params }));
        } catch (err) {
          clearTimeout(timer);
          pending.delete(id);
          reject(err);
        }
      });
    }

    function dispose() {
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        try {
          p.reject(new Error('RPC client disposed'));
        } catch {}
      }
      pending.clear();
    }

    return { call, onResponse, dispose };
  }

  function createBrowserFallbackStore() {
    const STORAGE_KEY = 'ag_chat_annotator_fallback_v1';
    const MAX_FB_CONVS = 50;
    const MAX_FB_PER_CONV = 500;
    const isRecArchived = (c) => Boolean(c && (c.archived || c.hostStatus === 'archived' || c.hostStatus === 'deleted'));
    const loadAll = () => {
      try {
        return JSON.parse(win.localStorage?.getItem(STORAGE_KEY) || '{}') || {};
      } catch {
        return {};
      }
    };
    const saveAll = (db) => {
      try {
        const keys = Object.keys(db);
        if (keys.length > MAX_FB_CONVS) {
          keys
            .sort((a, b) => String(db[a]?.updatedAt || '').localeCompare(String(db[b]?.updatedAt || '')))
            .slice(0, keys.length - MAX_FB_CONVS)
            .forEach((k) => delete db[k]);
        }
        win.localStorage?.setItem(STORAGE_KEY, JSON.stringify(db));
      } catch {}
    };
    const ensureConv = (db, cid, title, pid, pname) => {
      if (!db[cid]) {
        db[cid] = {
          conversationId: cid,
          conversationTitle: title || '',
          projectId: pid || '',
          projectName: pname || '',
          archived: false,
          hostStatus: 'active',
          updatedAt: null,
          annotations: [],
        };
      }
      if (title) db[cid].conversationTitle = title;
      if (pid) db[cid].projectId = pid;
      if (pname) db[cid].projectName = pname;
      return db[cid];
    };
    const uid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    function matches(a, params = {}) {
      if (params.color && a.color !== params.color) return false;
      const cmts = a.comments?.length || 0;
      const kind = params.kind || 'all';
      if (kind === 'comments' && cmts === 0) return false;
      if (kind === 'highlights' && cmts > 0) return false;
      if (params.onlyUnresolved && a.resolved) return false;
      const q = String(params.query || '').trim().toLowerCase();
      if (q) {
        const eHit = String(a.anchor?.exact || '').toLowerCase().includes(q);
        const cHit = (a.comments || []).some((x) => String(x.body || '').toLowerCase().includes(q));
        if (!eHit && !cHit) return false;
      }
      return true;
    }

    return {
      handle(action, params = {}) {
        const db = loadAll();
        const now = new Date().toISOString();
        if (action === 'getSettings') {
          return { ...loadSettings(), _persisted: false };
        }
        if (action === 'saveSettings') {
          const merged = { ...loadSettings(), ...(params || {}) };
          saveSettings(merged);
          return { ...merged, _persisted: true };
        }
        if (action === 'getUpdateStatus' || action === 'checkUpdate') {
          return { ok: true, status: 'unpublished', currentVersion: BOOT.version || '2.7.4', latestVersion: BOOT.version || '2.7.4', updateAvailable: false };
        }
        if (action === 'applyUpdate') {
          return { ok: true, updated: false, status: 'preview', currentVersion: BOOT.version || '2.7.4' };
        }
        if (action === 'pinToDesktop') {
          return {
            ok: true,
            mode: 'inpage-fallback',
            pinId: uid('pin'),
            width: params.width || 460,
            height: params.height || 150,
            payload: {
              width: params.width || 460,
              height: params.height || 150,
              blocks: Array.isArray(params.blocks) ? params.blocks : [],
              text: params.text || '',
              comment: params.comment || '',
              color: params.color || 'amber',
              theme: params.theme || 'light',
            },
          };
        }
        if (action === 'syncHostStatuses') {
          return { ok: true, skipped: true, updatedCount: 0 };
        }
        if (action === 'list') {
          const c = db[params.conversationId] || {
            conversationId: params.conversationId,
            conversationTitle: '',
            projectId: '',
            projectName: '',
            archived: false,
            hostStatus: 'active',
            annotations: [],
          };
          return { ...c, archived: Boolean(c.archived), hostStatus: c.hostStatus || 'active', convArchived: isRecArchived(c), total: c.annotations.length };
        }
        if (action === 'syncMeta') {
          const c = db[params.conversationId];
          if (!c || !c.annotations?.length) return { updated: false };
          if (params.conversationTitle) c.conversationTitle = params.conversationTitle;
          if (params.projectId) c.projectId = params.projectId;
          if (params.projectName) c.projectName = params.projectName;
          saveAll(db);
          return { updated: true, state: c };
        }
        if (action === 'create') {
          const c = ensureConv(db, params.conversationId, params.conversationTitle, params.projectId, params.projectName);
          if (c.annotations.length >= MAX_FB_PER_CONV) {
            throw new Error(`Annotation limit (${MAX_FB_PER_CONV}) reached`);
          }
          const ann = {
            id: uid('ann'),
            color: params.color || 'amber',
            ...(params.style && BRUSH_LABEL[params.style] ? { style: params.style } : {}),
            anchor: params.anchor,
            comments: params.comment
              ? [{ id: uid('cmt'), body: String(params.comment).trim(), author: 'user', createdAt: now, updatedAt: now }]
              : [],
            resolved: false,
            ...(params.source === 'quote' ? { source: 'quote' } : {}),
            createdAt: now,
            updatedAt: now,
          };
          c.annotations.push(ann);
          c.updatedAt = now;
          saveAll(db);
          return { annotation: ann, state: c };
        }
        if (action === 'restore') {
          const c = ensureConv(db, params.conversationId, params.conversationTitle, params.projectId, params.projectName);
          if (typeof params.archived === 'boolean') c.archived = params.archived;
          if (params.hostStatus) c.hostStatus = params.hostStatus;
          const ids = new Set(c.annotations.map((a) => a.id));
          const restored = [];
          for (const raw of params.annotations || []) {
            if (!raw || ids.has(raw.id) || c.annotations.length >= MAX_FB_PER_CONV) continue;
            c.annotations.push(raw);
            ids.add(raw.id);
            restored.push(raw);
          }
          c.annotations.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
          c.updatedAt = now;
          saveAll(db);
          return { restored, state: c };
        }
        if (action === 'archiveConversation') {
          const c = db[params.conversationId];
          if (!c || !c.annotations?.length) return { updated: false };
          c.archived = Boolean(params.archived);
          if (!c.archived && c.hostStatus === 'archived') c.hostStatus = 'active';
          c.updatedAt = now;
          saveAll(db);
          return { updated: true, archived: c.archived, hostStatus: c.hostStatus || 'active', convArchived: isRecArchived(c), state: c };
        }
        if (action === 'deleteConversation') {
          const c = db[params.conversationId];
          if (!c || !c.annotations?.length) return { deletedCount: 0, deleted: [], meta: null, state: { conversationId: params.conversationId, annotations: [] } };
          const deleted = c.annotations.slice();
          const meta = {
            conversationId: c.conversationId,
            conversationTitle: c.conversationTitle || '',
            projectId: c.projectId || '',
            projectName: c.projectName || '',
            archived: Boolean(c.archived),
            hostStatus: c.hostStatus || 'active',
          };
          delete db[params.conversationId];
          saveAll(db);
          return { deletedCount: deleted.length, deleted, meta, state: { ...meta, annotations: [] } };
        }
        if (action === 'purgeDeletedConversations') {
          const snapshots = [];
          let purgedAnnotations = 0;
          for (const [cid, c] of Object.entries(db)) {
            if (c?.hostStatus === 'deleted' && c.annotations?.length) {
              snapshots.push({
                conversationId: cid,
                conversationTitle: c.conversationTitle || '',
                projectId: c.projectId || '',
                projectName: c.projectName || '',
                archived: Boolean(c.archived),
                hostStatus: 'deleted',
                annotations: c.annotations.slice(),
              });
              purgedAnnotations += c.annotations.length;
              delete db[cid];
            }
          }
          saveAll(db);
          return { purgedConversations: snapshots.length, purgedAnnotations, snapshots };
        }
        if (action === 'update') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          if (!ann) throw new Error('Annotation not found');
          if (params.color !== undefined) ann.color = params.color;
          if (params.style !== undefined) {
            if (params.style && BRUSH_LABEL[params.style]) ann.style = params.style;
            else delete ann.style;
          }
          if (params.resolved !== undefined) ann.resolved = Boolean(params.resolved);
          if (params.anchorPatch && typeof params.anchorPatch === 'object' && ann.anchor) {
            for (const k of ['turnIndex', 'stepIndex', 'turnTotal', 'sectionTitle', 'insideCollapsible']) {
              if (params.anchorPatch[k] !== undefined) ann.anchor[k] = params.anchorPatch[k];
            }
          }
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { annotation: ann, state: c };
        }
        if (action === 'applyStyleAll') {
          const c = ensureConv(db, params.conversationId);
          for (const ann of c.annotations) {
            ann.style = params.style;
            ann.updatedAt = now;
          }
          c.updatedAt = now;
          saveAll(db);
          return { updatedCount: c.annotations.length, style: params.style, state: c };
        }
        if (action === 'delete') {
          const c = ensureConv(db, params.conversationId);
          const deleted = c.annotations.find((a) => a.id === params.annotationId) || null;
          c.annotations = c.annotations.filter((a) => a.id !== params.annotationId);
          c.updatedAt = now;
          saveAll(db);
          return { deletedId: params.annotationId, deleted, state: c };
        }
        if (action === 'clearResolved') {
          const c = ensureConv(db, params.conversationId);
          const deleted = c.annotations.filter((a) => a.resolved);
          c.annotations = c.annotations.filter((a) => !a.resolved);
          c.updatedAt = now;
          saveAll(db);
          return { clearedCount: deleted.length, deleted, state: c };
        }
        if (action === 'clearByScope') {
          const cleanScope = params.scope === 'project' || params.scope === 'all' ? params.scope : 'conv';
          const cleanKind = params.kind === 'comments' ? 'comments' : 'highlights';
          const explicitCid = String(params.conversationId || '').trim();
          const targetPid = String(params.projectId || '').trim();
          const targetCids = [];
          if (cleanScope === 'conv' || explicitCid) {
            if (explicitCid && db[explicitCid]) targetCids.push(explicitCid);
          } else {
            for (const [cid, c] of Object.entries(db)) {
              if (!c?.annotations?.length) continue;
              if (!params.includeArchived && isRecArchived(c)) continue;
              const cPid = c.projectId || '__unassigned__';
              if (cleanScope === 'project') {
                if (cPid !== (targetPid || '__unassigned__')) continue;
              } else if (targetPid && cPid !== targetPid) {
                continue;
              }
              targetCids.push(cid);
            }
          }
          const snapshots = [];
          const updatedStates = [];
          let clearedCount = 0;
          let clearedCommentCount = 0;
          for (const cid of targetCids) {
            const c = db[cid];
            if (!c?.annotations?.length) continue;
            const removed = [];
            const kept = [];
            for (const a of c.annotations) {
              const hasCmt = (a.comments?.length || 0) > 0;
              if (cleanKind === 'comments' ? hasCmt : !hasCmt) removed.push(a);
              else kept.push(a);
            }
            if (removed.length === 0) continue;
            snapshots.push({
              conversationId: cid,
              conversationTitle: c.conversationTitle || '',
              projectId: c.projectId || '',
              projectName: c.projectName || '',
              archived: Boolean(c.archived),
              hostStatus: c.hostStatus || 'active',
              annotations: removed,
            });
            clearedCount += removed.length;
            for (const a of removed) clearedCommentCount += a.comments?.length || 0;
            c.annotations = kept;
            c.updatedAt = now;
            if (kept.length === 0) delete db[cid];
            updatedStates.push({ ...c, annotations: kept });
          }
          saveAll(db);
          return {
            ok: true,
            scope: cleanScope,
            kind: cleanKind,
            clearedCount,
            clearedCommentCount,
            affectedConversations: snapshots.length,
            snapshots,
            updatedStates,
          };
        }
        if (action === 'restoreBatch') {
          const updatedStates = [];
          let restoredCount = 0;
          for (const snap of Array.isArray(params.snapshots) ? params.snapshots : []) {
            if (!snap?.conversationId || !Array.isArray(snap.annotations) || snap.annotations.length === 0) continue;
            const c = ensureConv(db, snap.conversationId, snap.conversationTitle, snap.projectId, snap.projectName);
            if (typeof snap.archived === 'boolean') c.archived = snap.archived;
            if (snap.hostStatus) c.hostStatus = snap.hostStatus;
            const ids = new Set(c.annotations.map((a) => a.id));
            let added = 0;
            for (const raw of snap.annotations) {
              if (!raw || ids.has(raw.id) || c.annotations.length >= MAX_FB_PER_CONV) continue;
              c.annotations.push(raw);
              ids.add(raw.id);
              added += 1;
            }
            if (added > 0) {
              c.annotations.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
              c.updatedAt = now;
              restoredCount += added;
              updatedStates.push(c);
            }
          }
          saveAll(db);
          return { ok: true, restoredCount, affectedConversations: updatedStates.length, updatedStates };
        }
        if (action === 'addComment') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          if (!ann) throw new Error('Annotation not found');
          const cmt = { id: uid('cmt'), body: String(params.body || '').trim(), author: 'user', createdAt: now, updatedAt: now };
          ann.comments.push(cmt);
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { comment: cmt, annotation: ann, state: c };
        }
        if (action === 'updateComment') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          const cmt = ann?.comments?.find((x) => x.id === params.commentId);
          if (!cmt) throw new Error('Comment not found');
          cmt.body = String(params.body || '').trim();
          cmt.updatedAt = now;
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { comment: cmt, annotation: ann, state: c };
        }
        if (action === 'deleteComment') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          if (!ann) throw new Error('Annotation not found');
          ann.comments = ann.comments.filter((x) => x.id !== params.commentId);
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { deletedCommentId: params.commentId, annotation: ann, state: c };
        }
        if (action === 'listProjects') {
          const map = new Map();
          const totals = {
            annotationCount: 0,
            commentCount: 0,
            unresolvedCount: 0,
            conversationCount: 0,
            archivedConvCount: 0,
            archivedAnnotationCount: 0,
            deletedHostConvCount: 0,
          };
          for (const c of Object.values(db)) {
            if (!c.annotations?.length) continue;
            const pid = c.projectId || '__unassigned__';
            const pname = c.projectName || (c.projectId ? c.projectId : '未归属项目');
            const convArchived = isRecArchived(c);
            const hostStatus = c.hostStatus || 'active';
            if (!map.has(pid)) {
              map.set(pid, {
                projectId: pid,
                projectName: pname,
                annotationCount: 0,
                commentCount: 0,
                unresolvedCount: 0,
                conversationCount: 0,
                activeAnnotationCount: 0,
                archivedConversationCount: 0,
                updatedAt: c.updatedAt || '',
                conversations: [],
              });
            }
            const p = map.get(pid);
            const aCnt = c.annotations.length;
            const cCnt = c.annotations.reduce((s, a) => s + (a.comments?.length || 0), 0);
            const cmtAnnCnt = c.annotations.filter((a) => (a.comments?.length || 0) > 0).length;
            const hlOnlyCnt = aCnt - cmtAnnCnt;
            const uCnt = c.annotations.filter((a) => !a.resolved).length;
            p.annotationCount += aCnt;
            p.commentCount += cCnt;
            p.unresolvedCount += uCnt;
            p.conversationCount += 1;
            if (convArchived) {
              p.archivedConversationCount += 1;
              totals.archivedConvCount += 1;
              totals.archivedAnnotationCount += aCnt;
            } else {
              p.activeAnnotationCount += aCnt;
            }
            if (hostStatus === 'deleted') totals.deletedHostConvCount += 1;
            p.conversations.push({
              conversationId: c.conversationId,
              conversationTitle: c.conversationTitle || `会话 ${c.conversationId.slice(0, 8)}`,
              archived: Boolean(c.archived),
              hostStatus,
              convArchived,
              annotationCount: aCnt,
              commentCount: cCnt,
              commentedAnnotationCount: cmtAnnCnt,
              highlightOnlyCount: hlOnlyCnt,
              unresolvedCount: uCnt,
              updatedAt: c.updatedAt || '',
            });
            totals.annotationCount += aCnt;
            totals.commentCount += cCnt;
            totals.unresolvedCount += uCnt;
            totals.conversationCount += 1;
          }
          return { projects: Array.from(map.values()), totals };
        }
        if (action === 'query' || action === 'search') {
          const hits = [];
          for (const c of Object.values(db)) {
            if (params.conversationId && c.conversationId !== params.conversationId) continue;
            const cPid = c.projectId || '__unassigned__';
            if (params.projectId && cPid !== params.projectId) continue;
            const convArchived = isRecArchived(c);
            const hostStatus = c.hostStatus || 'active';
            if (params.archived === 'active' && convArchived) continue;
            if (params.archived === 'archived' && !convArchived) continue;
            for (const a of c.annotations || []) {
              if (!matches(a, params)) continue;
              hits.push({
                conversationId: c.conversationId,
                conversationTitle: c.conversationTitle || `会话 ${c.conversationId.slice(0, 8)}`,
                projectId: cPid,
                projectName: c.projectName || (c.projectId ? c.projectId : '未归属项目'),
                archived: Boolean(c.archived),
                hostStatus,
                convArchived,
                ...a,
              });
            }
          }
          return { count: hits.length, hits };
        }
        if (action === 'exportMarkdown' || action === 'exportScopedMarkdown') {
          const target = this.handle('query', params).hits;
          if (!target.length) return { markdown: '' };
          return {
            markdown: target
              .map((a, i) => {
                const body =
                  a.anchor?.contextType === 'code'
                    ? `\`\`\`${a.anchor.codeLang || ''}\n${a.anchor.exact}\n\`\`\``
                    : `> ${a.anchor.exact}`;
                return `## ${i + 1}. [${COLOR_LABEL[a.color] || '重点'}] (${a.conversationTitle})\n\n${body}\n\n${(a.comments || []).map((cm) => `- ${cm.body}`).join('\n')}`;
              })
              .join('\n\n'),
          };
        }
        return {};
      },
    };
  }

  function createAnnotatorRuntime() {
    const rpc = createRpcClient();
    const settings = loadSettings();
    const styleCache = loadStyleCache();

    let destroyed = false;
    let isDarkMode = false;
    let currentConvId = '';
    let currentProjectId = '';
    let currentProjectName = '';
    let annotations = [];
    let resolvedEntries = [];

    // Multi-pane split-view state (bounded LRU cache prevents long-session browser RAM growth)
    const MAX_CACHED_CONVS = 32;
    const MAX_COLLAPSED_GROUPS = 200;
    const MAX_WATERCOLOR_PATHS = 240;
    const convAnnotationsById = new Map(); // conversationId -> Annotation[]
    const convMetaById = new Map(); // conversationId -> { archived, hostStatus, convArchived }
    let visiblePanes = []; // [{ convEl, paneEl, conversationId, title, projectId, projectName, resolvedEntries }]
    let allResolvedEntries = []; // Flattened across ALL visible panes
    let activePaneEl = null;
    let activeHoverEntry = null; // { annotation, range, conversationId, convEl }
    const paneObservers = new Map(); // convEl -> MutationObserver
    let paneResizeObserver = null;
    let splitRootObserver = null;
    let observedSplitRoot = null;
    let splitSyncTimer = null;
    let lastFocusedConvEl = null;
    let lastLayoutSig = '';
    let syncSeq = 0;

    // Drawer / Hub unified filter state (P0 default: scope = 'conv')
    let activeScope = 'conv'; // conv | project | all
    let selectedProjectId = '';
    let selectedConversationId = '';
    let activeKind = 'all'; // all | comments | highlights | unresolved
    let activeColorFilter = '';
    let searchQuery = '';
    let drawerSettingsOpen = false;
    let clearMenuOpen = false;
    let archiveFoldOpen = false;
    let hubNavArchiveOpen = false;
    let projectsTree = { projects: [], totals: { annotationCount: 0, commentCount: 0, unresolvedCount: 0, conversationCount: 0 } };
    let scopedHits = [];
    let scopedReqSeq = 0;
    const collapsedGroups = new Set();

    let drawerOpen = false;
    let drawerHoverMode = false;
    let drawerHoverOpenedAt = 0;
    let pointerInFab = false;
    let pointerInDrawer = false;
    let suppressHoverOpenUntil = 0;
    let drawerHoverOpenTimer = null;
    let drawerHoverCloseTimer = null;
    let drawerSettleTimer = null;
    let fabDragBridgeActive = false;
    let fabHoverOriginX = 0;
    let fabHoverOriginY = 0;
    let fabDragState = null;
    let fabGlideTimer = null;
    let fabDodgeTimers = [];
    let suppressFabClickUntil = 0;
    let fabDodging = false;
    let activeObstructionEl = null;
    let obstructionResizeObserver = null;
    let dockPreviewEl = null;
    let lastFabBox = null;
    const FAB_BRIDGE_UNLOCK_PX = 16;
    const FAB_DRAG_START_PX = 4;
    let hubOpen = false;
    let pendingSelection = null;
    let pendingJump = null;
    let crossConvSyncTimers = [];
    let activeJumpToken = 0;
    let jumpInFlight = false;
    const pendingMirrorKeys = new Set();
    const backfilledAnchorIds = new Set();

    function clearPendingJump() {
      if (pendingJump?.fallbackTimer) {
        clearTimeout(pendingJump.fallbackTimer);
      }
      pendingJump = null;
    }

    function clearCrossConvSyncTimers() {
      while (crossConvSyncTimers.length) {
        clearTimeout(crossConvSyncTimers.pop());
      }
    }

    let styleEl = null;
    let portalEl = null;
    let paintLayerEl = null;
    let marginLayerEl = null;
    let fabEl = null;
    let fabSlots = null;
    let toolbarEl = null;
    let popoverEl = null;
    let hoverTipEl = null;
    let quickDelEl = null;
    let toastEl = null;

    // Persistent shells for ZERO-JITTER updates!
    let drawerEl = null;
    let drawerSlots = null;
    let hubBackdropEl = null;
    let hubSlots = null;

    let themeObserver = null;
    let autoCancelObserver = null;
    let autoCancelWatchTimer = null;
    let autoCancelCheckTimer = null;
    let convPollTimer = null;
    let reanchorTimer = null;
    let selectionTimer = null;
    let selectionCloseTimer = null;
    let hoverTimer = null;
    let hoverMoveTimer = null;
    let hoverLeaveTimer = null;
    let quickDelAutoTimer = null;
    let hoverTargetId = '';
    let activeHoverId = '';
    let pointerOnQuickDel = false;
    let pointerOnToolbar = false;
    let quickActionGuardUntil = 0;
    let quickDelGuardUntil = 0;
    let quickPinAction = null;
    let quickMarkAction = null;
    let quickDelAction = null;
    let popPinAction = null;
    let lastPinDebug = null;
    let paintLayerVisible = false;
    let marginLayerHasBadges = false;
    let lastFabPosKey = '';
    let lastAppliedHighlightSig = '';
    let lastMouseX = 0;
    let lastMouseY = 0;
    let flashTimer = null;
    let toastTimer = null;
    let rafOverlayId = null;
    let rafIncludeFab = false;
    let lastMutationTs = 0;
    let lastAutoHighlightTs = 0;
    let lastAutoCreated = null; // { id, conversationId, exact, ts, baseQuotePills, baseSidePills, baseSideOpen }
    let suppressNativeQuoteObserverUntil = 0;
    let lastCancelReason = '';
    let cancelInFlightAuto = false;
    let reanchorRuns = 0;

    let updateStatus = {
      currentVersion: BOOT.version || '2.7.4',
      latestVersion: BOOT.version || '2.7.4',
      status: 'idle',
      updateAvailable: false,
      message: '',
    };
    let updateBusy = false;
    const inPagePins = []; // Fallback floating cards (capped at 8)

    const cleanups = [];

    function listen(target, event, handler, opts) {
      if (!target?.addEventListener) return;
      target.addEventListener(event, handler, opts);
      cleanups.push(() => target.removeEventListener(event, handler, opts));
    }

    function getAnnotationsForConv(cid) {
      if (!cid) return [];
      return convAnnotationsById.get(cid) || [];
    }

    function setAnnotationsForConv(cid, list, meta = null) {
      if (!cid) return;
      const arr = Array.isArray(list) ? list : [];
      // Refresh LRU insertion order
      if (convAnnotationsById.has(cid)) convAnnotationsById.delete(cid);
      convAnnotationsById.set(cid, arr);
      if (meta && typeof meta === 'object') {
        const prevMeta = convMetaById.get(cid);
        if (convMetaById.has(cid)) convMetaById.delete(cid);
        convMetaById.set(cid, {
          archived: Boolean(meta.archived),
          hostStatus: meta.hostStatus || 'active',
          convArchived: Boolean(meta.convArchived ?? (meta.archived || meta.hostStatus === 'archived' || meta.hostStatus === 'deleted')),
          conversationTitle: meta.conversationTitle || prevMeta?.conversationTitle || '',
          projectName: meta.projectName || prevMeta?.projectName || '',
        });
      }
      // Evict oldest unmounted conversation caches beyond MAX_CACHED_CONVS
      if (convAnnotationsById.size > MAX_CACHED_CONVS) {
        const pinned = new Set(visiblePanes.map((p) => p.conversationId));
        if (currentConvId) pinned.add(currentConvId);
        for (const oldCid of convAnnotationsById.keys()) {
          if (convAnnotationsById.size <= MAX_CACHED_CONVS) break;
          if (!pinned.has(oldCid)) {
            convAnnotationsById.delete(oldCid);
            convMetaById.delete(oldCid);
          }
        }
      }
      if (cid === currentConvId) {
        annotations = arr;
      }
    }

    function getConvMeta(cid) {
      return convMetaById.get(cid) || { archived: false, hostStatus: 'active', convArchived: false, conversationTitle: '', projectName: '' };
    }

    function getSessionNameForAnnotation(ann, targetCid = '', convEl = null) {
      const cid = targetCid || ann?.conversationId || currentConvId;
      const explicit = cleanSidebarTitle(ann?.conversationTitle);
      if (explicit) return explicit;
      const metaTitle = cleanSidebarTitle(getConvMeta(cid)?.conversationTitle);
      if (metaTitle) return metaTitle;
      const pane = convEl ? visiblePanes.find((p) => p.convEl === convEl) : findPaneForConvId(cid);
      const paneTitle = cleanSidebarTitle(pane?.title || (pane?.convEl ? getConversationTitleForRoot(pane.convEl, cid) : ''));
      if (paneTitle) return paneTitle;
      if (cid === currentConvId) {
        const liveTitle = cleanSidebarTitle(getConversationTitle());
        if (liveTitle) return liveTitle;
      }
      if (cid && cid !== '__active_view__' && !cid.startsWith('__pane_')) return cid.slice(0, 8);
      return '';
    }

    function toggleCollapsedGroup(cid) {
      if (collapsedGroups.has(cid)) {
        collapsedGroups.delete(cid);
      } else {
        if (collapsedGroups.size >= MAX_COLLAPSED_GROUPS) {
          const oldest = collapsedGroups.values().next().value;
          if (oldest !== undefined) collapsedGroups.delete(oldest);
        }
        collapsedGroups.add(cid);
      }
    }

    function isConvMounted(cid) {
      if (!cid) return false;
      return visiblePanes.some((p) => p.conversationId === cid);
    }

    function getActivePane() {
      if (activePaneEl) {
        const hit = visiblePanes.find((p) => p.convEl === activePaneEl);
        if (hit) return hit;
      }
      return visiblePanes[0] || null;
    }

    function findPaneForNode(node) {
      if (!node || visiblePanes.length === 0) return null;
      const elem = node.nodeType === 1 ? node : node.parentElement;
      if (!elem) return null;
      for (const p of visiblePanes) {
        if (p.convEl && p.convEl.contains(elem)) return p;
      }
      for (const p of visiblePanes) {
        if (p.paneEl && p.paneEl.contains(elem)) return p;
      }
      return null;
    }

    function findPaneForPoint(x, y) {
      for (const p of visiblePanes) {
        try {
          const r = p.convEl?.getBoundingClientRect?.();
          if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return p;
        } catch {}
      }
      return null;
    }

    function findPaneForConvId(cid) {
      if (!cid) return getActivePane();
      return (
        visiblePanes.find((p) => p.conversationId === cid && p.convEl === activePaneEl) ||
        visiblePanes.find((p) => p.conversationId === cid) ||
        null
      );
    }

    function activatePane(pane) {
      if (!pane || !pane.convEl) return false;
      const changed = activePaneEl !== pane.convEl || currentConvId !== pane.conversationId;
      activePaneEl = pane.convEl;
      currentConvId = pane.conversationId || '';
      currentProjectId = pane.projectId || '';
      currentProjectName = pane.projectName || '';
      annotations = getAnnotationsForConv(currentConvId);
      resolvedEntries = pane.resolvedEntries || [];
      if (changed) {
        renderFab();
        if (drawerEl) positionDrawer();
        if (drawerOpen) updateDrawer();
      }
      return changed;
    }

    function langCode() {
      return resolveLang(settings.language);
    }

    function tr() {
      return I18N[langCode()] || I18N.zh;
    }

    function colorLabel(cid) {
      const dict = tr().colors;
      return dict[cid] || dict.amber;
    }

    function brushLabel(sid) {
      const dict = tr().brushes;
      return dict[sid] || dict.marker;
    }

    function setCachedStyle(annId, st) {
      if (!annId || !BRUSH_LABEL[st]) return;
      styleCache[annId] = st;
      saveStyleCache(styleCache);
    }

    function effectiveStyle(ann) {
      if (ann?.style && BRUSH_LABEL[ann.style]) return ann.style;
      if (ann?.id && styleCache[ann.id] && BRUSH_LABEL[styleCache[ann.id]]) return styleCache[ann.id];
      return settings.defaultStyle;
    }

    function updateSettings(patch) {
      if (patch && typeof patch.autoHighlight === 'boolean') {
        patch = { ...patch, autoModeUserPicked: true };
      }
      if (patch && patch.defaultStyle && BRUSH_LABEL[patch.defaultStyle]) {
        patch = { ...patch, styleUserPicked: true };
      }
      if (patch && typeof patch.syncNativeQuote === 'boolean') {
        patch = { ...patch, quoteSyncUserPicked: true };
      }
      if (patch && (patch.updateMode === 'off' || patch.updateMode === 'notify' || patch.updateMode === 'auto')) {
        patch = { ...patch, updateModeUserPicked: true };
      }
      if (patch && patch.fabDock !== undefined) {
        patch = { ...patch, fabDock: normalizeFabDock(patch.fabDock, settings.fabDock) };
      }
      Object.assign(settings, patch);
      saveSettings(settings);
      // Persist to disk (~/.gemini/config/chat-annotator-data/settings.json) so settings survive host upgrades & port changes!
      rpc.call('saveSettings', settings).catch(() => {});
      applyHighlights();
      renderOverlaysNow();
      renderFab();
      if (drawerOpen) updateDrawer();
      if (hubOpen) updateWideHub();
    }

    async function hydratePersistedSettings() {
      try {
        const remote = await rpc.call('getSettings', {});
        if (!remote || typeof remote !== 'object') return;
        if (remote._persisted) {
          let changed = false;
          for (const key of ['language', 'autoHighlight', 'autoModeUserPicked', 'defaultColor', 'defaultStyle', 'styleUserPicked', 'syncNativeQuote', 'quoteSyncUserPicked', 'updateMode', 'updateModeUserPicked']) {
            if (remote[key] !== undefined && remote[key] !== settings[key]) {
              settings[key] = remote[key];
              changed = true;
            }
          }
          if (remote.fabDock !== undefined) {
            const nextDock = normalizeFabDock(remote.fabDock, settings.fabDock);
            if (!settings.fabDock || nextDock.edge !== settings.fabDock.edge || nextDock.ratio !== settings.fabDock.ratio) {
              settings.fabDock = nextDock;
              changed = true;
            }
          }
          saveSettings(settings);
          if (changed) {
            applyHighlights();
            renderOverlaysNow();
            renderFab();
            if (drawerOpen) updateDrawer();
          }
        } else {
          // One-time migration: persist existing browser localStorage settings to disk outside plugin folder
          rpc.call('saveSettings', settings).catch(() => {});
        }
      } catch {}
      try {
        const st = await rpc.call('getUpdateStatus', {});
        if (st && typeof st === 'object') {
          updateStatus = { ...updateStatus, ...st };
          if (drawerOpen && drawerSettingsOpen) updateSettingsInsideDrawer();
        }
      } catch {}
    }

    function syncTheme() {
      const dark = detectDarkTheme();
      const changed = dark !== isDarkMode;
      isDarkMode = dark;
      const mode = dark ? 'dark' : 'light';
      if (doc.documentElement.getAttribute('data-ag-ann-theme') !== mode) {
        doc.documentElement.setAttribute('data-ag-ann-theme', mode);
      }
      if (portalEl && portalEl.getAttribute('data-theme') !== mode) portalEl.setAttribute('data-theme', mode);
      if (marginLayerEl && marginLayerEl.getAttribute('data-theme') !== mode) marginLayerEl.setAttribute('data-theme', mode);
      if (paintLayerEl && paintLayerEl.getAttribute('data-theme') !== mode) paintLayerEl.setAttribute('data-theme', mode);
      if (changed) scheduleOverlays(false);
    }

    function mountBaseDom() {
      if (BOOT.css) {
        styleEl = doc.getElementById(STYLE_ID);
        if (!styleEl) {
          styleEl = el('style', { id: STYLE_ID, 'data-ag-ann-ignore': '1' });
          (doc.head || doc.documentElement).appendChild(styleEl);
        }
        styleEl.textContent = BOOT.css;
      }

      const oldPaint = doc.getElementById(PAINT_LAYER_ID);
      if (oldPaint) oldPaint.remove();
      paintLayerEl = el('div', { id: PAINT_LAYER_ID, 'data-ag-ann-ignore': '1' });
      doc.body.appendChild(paintLayerEl);

      const oldMargin = doc.getElementById(MARGIN_LAYER_ID);
      if (oldMargin) oldMargin.remove();
      marginLayerEl = el('div', { id: MARGIN_LAYER_ID, class: 'ag-ann-margin-layer', 'data-ag-ann-ignore': '1' });
      doc.body.appendChild(marginLayerEl);

      const oldPortal = doc.getElementById(PORTAL_ID);
      if (oldPortal) oldPortal.remove();
      portalEl = el('div', { id: PORTAL_ID, 'data-ag-ann-ignore': '1' });
      doc.body.appendChild(portalEl);
      syncTheme();
    }

    function showToast(message, opts = {}) {
      if (destroyed || !portalEl || !message) return;
      if (toastTimer) clearTimeout(toastTimer);
      if (toastEl) toastEl.remove();

      const undoCb = typeof opts.onUndo === 'function' ? opts.onUndo : typeof opts.undo === 'function' ? opts.undo : null;
      const hasUndo = Boolean(undoCb);
      const box = el('div', { class: 'ag-ann-toast ag-ann-glass', role: 'status' });
      box.appendChild(el('span', null, message));
      if (hasUndo) {
        const undoBtn = el('button', { type: 'button', class: 'ag-ann-toast-undo' }, opts.undoLabel || tr().undo);
        undoBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          if (toastTimer) clearTimeout(toastTimer);
          if (toastEl) {
            toastEl.remove();
            toastEl = null;
          }
          await undoCb();
        });
        box.appendChild(undoBtn);
      } else {
        box.style.pointerEvents = 'none';
      }
      portalEl.appendChild(box);
      toastEl = box;
      toastTimer = setTimeout(() => {
        if (toastEl === box) {
          box.remove();
          toastEl = null;
        }
      }, Number(opts.durationMs) || (hasUndo ? 6000 : 2400));
    }

    function clearHighlightBuckets() {
      lastAppliedHighlightSig = '';
      if (typeof CSS === 'undefined' || !CSS?.highlights?.delete) return;
      for (const st of ['marker', 'watercolor', 'underline', 'wavy']) {
        for (const c of COLORS) CSS.highlights.delete(`${HL_PREFIX}${st}-${c.id}`);
      }
      // Clean legacy v1.5 bucket names too
      for (const c of COLORS) CSS.highlights.delete(`${HL_PREFIX}${c.id}`);
      CSS.highlights.delete(`${HL_PREFIX}hover`);
      CSS.highlights.delete(`${HL_PREFIX}preview`);
      CSS.highlights.delete(`${HL_PREFIX}flash`);
    }

    function applyHighlights() {
      if (typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (allResolvedEntries.length === 0 && lastAppliedHighlightSig === '') return;
      const buckets = {};
      for (const st of ['marker', 'watercolor', 'underline', 'wavy']) {
        for (const c of COLORS) buckets[`${st}-${c.id}`] = [];
      }
      const sigParts = [];
      for (const item of allResolvedEntries) {
        const st = effectiveStyle(item.annotation);
        const col = COLOR_LABEL[item.annotation.color] ? item.annotation.color : 'amber';
        const key = `${st}-${col}`;
        if (buckets[key]) {
          buckets[key].push(item.range);
          sigParts.push(`${item.annotation.id}:${key}:${item.range.startOffset}:${item.range.endOffset}`);
        }
      }
      const nextSig = sigParts.join('|');
      if (nextSig === lastAppliedHighlightSig) return;
      lastAppliedHighlightSig = nextSig;
      for (const [key, ranges] of Object.entries(buckets)) {
        const hlName = HL_PREFIX + key;
        if (ranges.length > 0) CSS.highlights.set(hlName, new Highlight(...ranges));
        else CSS.highlights.delete(hlName);
      }
      // Clean legacy v1.5 names
      for (const c of COLORS) CSS.highlights.delete(`${HL_PREFIX}${c.id}`);
    }

    function setPreviewHighlight(range) {
      if (typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (range) CSS.highlights.set(`${HL_PREFIX}preview`, new Highlight(range));
      else CSS.highlights.delete(`${HL_PREFIX}preview`);
    }

    function flashHighlight(range) {
      if (!range || typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (flashTimer) clearTimeout(flashTimer);
      CSS.highlights.set(`${HL_PREFIX}flash`, new Highlight(range));
      flashTimer = setTimeout(() => {
        CSS.highlights.delete(`${HL_PREFIX}flash`);
        flashTimer = null;
      }, 1600);
    }

    function isRangeLive(range) {
      return Boolean(
        range &&
          range.startContainer &&
          range.endContainer &&
          range.startContainer.isConnected !== false &&
          range.endContainer.isConnected !== false &&
          !range.collapsed
      );
    }

    function reanchorAll(forceFull = true) {
      if (destroyed) return;
      if (visiblePanes.length === 0) {
        resolvedEntries = [];
        allResolvedEntries = [];
        applyHighlights();
        scheduleOverlays(true);
        return;
      }

      const now = Date.now();
      let anyRebuilt = false;
      const flat = [];

      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        const list = getAnnotationsForConv(pane.conversationId);
        if (!conv || conv.isConnected === false || list.length === 0) {
          if (pane.resolvedEntries.length > 0) anyRebuilt = true;
          pane.resolvedEntries = [];
          continue;
        }

        // Fast health check: verify existing live ranges still match current annotation list.
        // CRITICAL: If an annotation is offscreen/collapsed/unmatched (resolved < list.length),
        // throttle retry scans (>=2.5s cooldown & structural child change) so streaming/hovering
        // NEVER spins full 35k-char TreeWalker scans every 180ms!
        let paneHealthy = false;
        if (!forceFull) {
          const listIds = new Set(list.map((a) => a.id));
          let allLive = true;
          const byId = new Map(list.map((a) => [a.id, a]));
          for (let i = 0; i < pane.resolvedEntries.length; i++) {
            const re = pane.resolvedEntries[i];
            if (!listIds.has(re.annotation.id) || !isRangeLive(re.range)) {
              allLive = false;
              break;
            }
            re.annotation = byId.get(re.annotation.id) || re.annotation;
          }
          if (allLive && pane.resolvedEntries.length === list.length) {
            paneHealthy = true;
          } else if (allLive && pane.lastFullReanchorTs) {
            const isPendingTarget = Boolean(
              pendingJump &&
                pendingJump.conversationId === pane.conversationId &&
                !pane.resolvedEntries.some((re) => re.annotation.id === pendingJump.annotation.id)
            );
            if (!isPendingTarget) {
              const elapsed = now - pane.lastFullReanchorTs;
              const childCount = conv.childElementCount || 0;
              const structureChanged = childCount !== (pane.lastChildCount ?? -1);
              if (elapsed < 2500 || (!structureChanged && elapsed < 10000)) {
                paneHealthy = true;
              }
            }
          }
        }

        if (!paneHealthy) {
          anyRebuilt = true;
          pane.lastFullReanchorTs = now;
          pane.lastChildCount = conv.childElementCount || 0;
          const index = Anchor.buildTextIndex(conv);
          const next = [];
          for (let i = 0; i < list.length; i++) {
            const ann = list[i];
            const range = Anchor.resolveAnchorToRange(ann.anchor, index, doc);
            if (range && range.startContainer && range.endContainer) {
              next.push({
                annotation: ann,
                range,
                conversationId: pane.conversationId,
                convEl: conv,
              });
            }
          }
          pane.resolvedEntries = next;
        }

        for (let i = 0; i < pane.resolvedEntries.length; i++) {
          flat.push(pane.resolvedEntries[i]);
        }
      }

      if (anyRebuilt) reanchorRuns += 1;
      allResolvedEntries = flat;
      const activePane = getActivePane();
      resolvedEntries = activePane ? activePane.resolvedEntries : [];

      if (!anyRebuilt && !forceFull) {
        if (hasVisualOverlaysToDraw()) scheduleOverlays(false);
        return;
      }

      applyHighlights();
      renderOverlaysNow();
      scheduleBackfillTurnIndices(flat);

      if (pendingJump) {
        const pj = pendingJump;
        if (Date.now() > pj.expiresAt) {
          clearPendingJump();
        } else {
          const hit = allResolvedEntries.find(
            (e) => e.conversationId === pj.conversationId && e.annotation.id === pj.annotation.id
          );
          if (hit) {
            const target = pj.annotation;
            const targetCid = pj.conversationId;
            clearPendingJump();
            jumpToAnnotation({ ...target, conversationId: targetCid });
          } else {
            const mountedTargetPane = findPaneForConvId(pj.conversationId);
            if (mountedTargetPane && convAnnotationsById.has(pj.conversationId)) {
              if (!pj.mountedAt) pj.mountedAt = Date.now();
              const targetConvEl = mountedTargetPane.convEl;
              const targetConvView = targetConvEl?.closest?.('[data-testid="conversation-view"]') || targetConvEl;
              const hasRenderedText = (targetConvEl?.textContent || '').trim().length > 20;
              const hasNavOrLoadOlder = Boolean(
                targetConvView?.querySelector?.('[data-testid="conversation-navigator"], [data-testid="load-older-messages-button"]')
              );
              const elapsedMounted = Date.now() - pj.mountedAt;
              if ((hasRenderedText || hasNavOrLoadOlder) && elapsedMounted >= 450) {
                const target = pj.annotation;
                const targetCid = pj.conversationId;
                clearPendingJump();
                jumpToAnnotation({ ...target, conversationId: targetCid });
              } else if (!pj.fallbackTimer) {
                const schedulePjFallback = (delayMs) => {
                  if (destroyed || pendingJump !== pj) return;
                  pj.fallbackTimer = setTimeout(() => {
                    pj.fallbackTimer = null;
                    if (destroyed || pendingJump !== pj) return;
                    if (Date.now() > pj.expiresAt) {
                      clearPendingJump();
                      return;
                    }
                    reanchorAll(true);
                    if (pendingJump !== pj) return;
                    const pNow = findPaneForConvId(pj.conversationId);
                    const cEl = pNow?.convEl;
                    const cView = cEl?.closest?.('[data-testid="conversation-view"]') || cEl;
                    const readyText = (cEl?.textContent || '').trim().length > 20;
                    const readyNav = Boolean(
                      cView?.querySelector?.('[data-testid="conversation-navigator"], [data-testid="load-older-messages-button"]')
                    );
                    if (readyText || readyNav || Date.now() - pj.mountedAt >= 2400) {
                      const target = pj.annotation;
                      const targetCid = pj.conversationId;
                      clearPendingJump();
                      jumpToAnnotation({ ...target, conversationId: targetCid });
                    } else {
                      schedulePjFallback(500);
                    }
                  }, delayMs);
                };
                schedulePjFallback(hasRenderedText || hasNavOrLoadOlder ? Math.max(120, 480 - elapsedMounted) : 650);
              }
            }
          }
        }
      }
    }

    function hasVisualOverlaysToDraw() {
      if (paintLayerVisible || marginLayerHasBadges) return true;
      for (let i = 0; i < allResolvedEntries.length; i++) {
        const ann = allResolvedEntries[i].annotation;
        if (effectiveStyle(ann) === 'watercolor' || (ann.comments && ann.comments.length > 0)) return true;
      }
      for (let i = 0; i < visiblePanes.length; i++) {
        const list = getAnnotationsForConv(visiblePanes[i].conversationId);
        if (list.some((a) => Number.isInteger(a.anchor?.turnIndex) && a.anchor.turnIndex >= 0)) return true;
      }
      return false;
    }

    function scheduleBackfillTurnIndices(entries) {
      if (destroyed || !Array.isArray(entries) || entries.length === 0) return;
      if (typeof Anchor.detectAnchorContext !== 'function') return;
      for (let i = 0; i < entries.length; i++) {
        const item = entries[i];
        const ann = item?.annotation;
        if (!ann || !item.range || !item.convEl) continue;
        if (Number.isInteger(ann.anchor?.turnIndex) && ann.anchor.turnIndex >= 0) continue;
        const key = `${item.conversationId}:${ann.id}`;
        if (backfilledAnchorIds.has(key)) continue;
        const ctx = Anchor.detectAnchorContext(item.range, item.convEl);
        if (!Number.isInteger(ctx?.turnIndex) || ctx.turnIndex < 0) continue;
        backfilledAnchorIds.add(key);
        ann.anchor = { ...ann.anchor, ...ctx };
        rpc
          .call('update', {
            conversationId: item.conversationId,
            annotationId: ann.id,
            anchorPatch: ctx,
          })
          .then(() => {
            if (destroyed) return;
            renderMarginBadges();
            if (drawerOpen) updateDrawer();
          })
          .catch(() => {
            backfilledAnchorIds.delete(key);
          });
      }
    }

    function scheduleReanchor(delayMs = 240) {
      if (destroyed) return;
      if (reanchorTimer) clearTimeout(reanchorTimer);
      reanchorTimer = setTimeout(() => {
        reanchorTimer = null;
        reanchorAll(false);
      }, delayMs);
    }

    function renderOverlaysNow() {
      if (destroyed) return;
      if (rafOverlayId) {
        win.cancelAnimationFrame?.(rafOverlayId);
        rafOverlayId = null;
      }
      rafIncludeFab = false;
      renderWatercolorLayer();
      renderMarginBadges();
      positionFab();
      if (drawerEl) positionDrawer();
    }

    function scheduleOverlays(includeFab = false) {
      if (destroyed) return;
      if (includeFab) rafIncludeFab = true;
      if (rafOverlayId) return;
      if (!includeFab && !hasVisualOverlaysToDraw()) return;
      rafOverlayId = win.requestAnimationFrame(() => {
        rafOverlayId = null;
        const doFab = rafIncludeFab;
        rafIncludeFab = false;
        renderWatercolorLayer();
        renderMarginBadges();
        if (doFab) {
          positionFab();
          if (drawerEl) positionDrawer();
        }
      });
    }

    /**
     * Render Apple Pencil / iPad watercolor highlighter strokes via per-pane clipped SVG overlay.
     * Supports single-pane, horizontal split, vertical split, and grid tiling simultaneously!
     * Zero host DOM mutation; deterministic organic chisel-tip curves & ink pooling gradient.
     */
    function renderWatercolorLayer() {
      if (!paintLayerEl) return;
      if (visiblePanes.length === 0) {
        if (paintLayerVisible) {
          paintLayerEl.textContent = '';
          paintLayerEl.style.display = 'none';
          paintLayerVisible = false;
        }
        return;
      }

      const paneWork = [];
      for (const pane of visiblePanes) {
        const wcEntries = (pane.resolvedEntries || []).filter((it) => effectiveStyle(it.annotation) === 'watercolor');
        if (wcEntries.length === 0) continue;
        const conv = pane.convEl;
        if (!conv || conv.isConnected === false) continue;
        const clipEl = getScrollViewport(conv) || conv;
        const clipRect = clipEl.getBoundingClientRect();
        if (clipRect.width < 100 || clipRect.height < 60) continue;

        // Clip strictly above THIS pane's own bottom composer area
        const paneBox = pane.paneEl || conv;
        const composerBox =
          conv.querySelector?.('[data-testid="agent-input-box"]') ||
          paneBox?.querySelector?.('[data-testid="agent-input-box"]') ||
          (visiblePanes.length === 1 ? doc.querySelector('[data-testid="agent-input-box"]') : null);
        const compRect = composerBox ? composerBox.getBoundingClientRect() : null;
        const safeBottom =
          compRect && compRect.top > clipRect.top + 60 ? Math.min(clipRect.bottom, compRect.top - 4) : clipRect.bottom;
        const top = Math.max(0, Math.round(clipRect.top));
        const left = Math.max(0, Math.round(clipRect.left));
        const width = Math.max(0, Math.round(clipRect.width));
        const height = Math.max(0, Math.round(safeBottom - top));
        if (width < 40 || height < 24) continue;

        paneWork.push({ wcEntries, top, left, width, height });
      }

      if (paneWork.length === 0) {
        if (paintLayerVisible) {
          paintLayerEl.textContent = '';
          paintLayerEl.style.display = 'none';
          paintLayerVisible = false;
        }
        return;
      }

      const vw = Math.max(1, Math.round(win.innerWidth || doc.documentElement?.clientWidth || 1280));
      const vh = Math.max(1, Math.round(win.innerHeight || doc.documentElement?.clientHeight || 800));
      paintLayerVisible = true;
      paintLayerEl.style.display = 'block';
      paintLayerEl.style.top = '0px';
      paintLayerEl.style.left = '0px';
      paintLayerEl.style.width = `${vw}px`;
      paintLayerEl.style.height = `${vh}px`;

      const palette = isDarkMode ? WATERCOLOR_INK.dark : WATERCOLOR_INK.light;
      const NS = 'http://www.w3.org/2000/svg';
      const svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('width', String(vw));
      svg.setAttribute('height', String(vh));
      svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      svg.style.cssText = 'display:block;width:100%;height:100%;overflow:hidden;';

      const defs = doc.createElementNS(NS, 'defs');
      const flt = doc.createElementNS(NS, 'filter');
      flt.setAttribute('id', 'ag-wc-soft');
      flt.setAttribute('x', '-4%');
      flt.setAttribute('y', '-20%');
      flt.setAttribute('width', '108%');
      flt.setAttribute('height', '140%');
      const blur = doc.createElementNS(NS, 'feGaussianBlur');
      blur.setAttribute('stdDeviation', '0.55');
      flt.appendChild(blur);
      defs.appendChild(flt);

      for (const col of COLORS) {
        const ink = palette[col.id] || palette.amber;
        const lg = doc.createElementNS(NS, 'linearGradient');
        lg.setAttribute('id', `ag-wc-g-${col.id}`);
        lg.setAttribute('x1', '0%');
        lg.setAttribute('y1', '0%');
        lg.setAttribute('x2', '100%');
        lg.setAttribute('y2', '2%');
        const stops = [
          ['0%', ink.edge],
          ['9%', ink.mid],
          ['50%', ink.core],
          ['91%', ink.mid],
          ['100%', ink.edge],
        ];
        for (const [off, stopColor] of stops) {
          const st = doc.createElementNS(NS, 'stop');
          st.setAttribute('offset', off);
          st.setAttribute('stop-color', stopColor);
          lg.appendChild(st);
        }
        defs.appendChild(lg);
      }

      paneWork.forEach((pw, pIdx) => {
        const cp = doc.createElementNS(NS, 'clipPath');
        cp.setAttribute('id', `ag-wc-clip-${pIdx}`);
        const rectNode = doc.createElementNS(NS, 'rect');
        rectNode.setAttribute('x', String(pw.left));
        rectNode.setAttribute('y', String(pw.top));
        rectNode.setAttribute('width', String(pw.width));
        rectNode.setAttribute('height', String(pw.height));
        cp.appendChild(rectNode);
        defs.appendChild(cp);
      });
      svg.appendChild(defs);

      let renderedPaths = 0;
      paneWork.forEach((pw, pIdx) => {
        const group = doc.createElementNS(NS, 'g');
        group.setAttribute('clip-path', `url(#ag-wc-clip-${pIdx})`);

        for (const item of pw.wcEntries) {
          if (renderedPaths >= MAX_WATERCOLOR_PATHS) break;
          let rawRects;
          try {
            rawRects = Array.from(item.range.getClientRects?.() || []);
          } catch {
            continue;
          }
          const col = COLOR_LABEL[item.annotation.color] ? item.annotation.color : 'amber';
          const seedBase = hashSeed(item.annotation.id);

          const visible = [];
          for (const r of rawRects) {
            if (!r || r.width < 1 || r.height < 4) continue;
            if (r.bottom < pw.top || r.top > pw.top + pw.height) continue;
            if (r.right < pw.left || r.left > pw.left + pw.width) continue;
            visible.push({
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
              cy: (r.top + r.bottom) / 2,
            });
          }
          if (visible.length === 0) continue;

          const heights = visible.map((v) => v.height).sort((a, b) => a - b);
          const medianH = Math.min(28, Math.max(14, heights[Math.floor(heights.length / 2)] || 20));

          const merged = [];
          for (const r of visible) {
            const prev = merged[merged.length - 1];
            const sameLine =
              prev &&
              Math.abs(prev.cy - r.cy) <= Math.max(medianH * 0.72, 13) &&
              r.left <= prev.right + 18 &&
              r.right >= prev.left - 8;
            if (sameLine) {
              prev.left = Math.min(prev.left, r.left);
              prev.right = Math.max(prev.right, r.right);
              prev.width = prev.right - prev.left;
              if (r.height <= medianH * 1.28) {
                prev.top = Math.min(prev.top, r.top);
                prev.bottom = Math.max(prev.bottom, r.bottom);
                prev.height = prev.bottom - prev.top;
                prev.cy = (prev.top + prev.bottom) / 2;
              }
            } else {
              const clampedH = Math.min(r.height, medianH * 1.25);
              const top = r.height > clampedH ? r.cy - clampedH / 2 : r.top;
              merged.push({
                left: r.left,
                top,
                right: r.right,
                bottom: top + clampedH,
                width: r.width,
                height: clampedH,
                cy: r.cy,
              });
            }
          }

          merged.forEach((r, idx) => {
            const s = (seedBase + idx * 7919) >>> 0;
            const tiltL = ((s % 5) - 2) * 0.28;
            const tiltR = (((s >> 4) % 5) - 2) * 0.28;
            const bowT = (((s >> 8) % 5) - 2) * 0.25;
            const bowB = (((s >> 12) % 5) - 2) * 0.25;

            const x = r.left - 2.5;
            const y = r.top + Math.max(1, r.height * 0.34);
            const w = r.width + 5;
            const h = Math.max(8, r.height * 0.58);
            const slant = Math.min(2.0, h * 0.14);
            const tip = Math.min(3.0, h * 0.22);

            const d = [
              `M ${(x + slant + tip).toFixed(1)} ${(y + tiltL).toFixed(1)}`,
              `Q ${(x + w * 0.5).toFixed(1)} ${(y + bowT).toFixed(1)} ${(x + w - tip * 0.7).toFixed(1)} ${(y + tiltR).toFixed(1)}`,
              `Q ${(x + w + 0.6).toFixed(1)} ${(y + h * 0.2 + tiltR).toFixed(1)} ${(x + w - slant * 0.4).toFixed(1)} ${(y + h * 0.55 + tiltR * 0.5).toFixed(1)}`,
              `Q ${(x + w - slant).toFixed(1)} ${(y + h + tiltR * 0.5).toFixed(1)} ${(x + w - slant - tip).toFixed(1)} ${(y + h + tiltR * 0.5).toFixed(1)}`,
              `Q ${(x + w * 0.5).toFixed(1)} ${(y + h + bowB).toFixed(1)} ${(x + tip * 0.7).toFixed(1)} ${(y + h + tiltL * 0.5).toFixed(1)}`,
              `Q ${(x - 0.5).toFixed(1)} ${(y + h * 0.8 + tiltL * 0.4).toFixed(1)} ${(x + slant * 0.45).toFixed(1)} ${(y + h * 0.4 + tiltL * 0.5).toFixed(1)}`,
              `Q ${(x + slant).toFixed(1)} ${(y + tiltL).toFixed(1)} ${(x + slant + tip).toFixed(1)} ${(y + tiltL).toFixed(1)}`,
              'Z',
            ].join(' ');

            const wash = doc.createElementNS(NS, 'path');
            wash.setAttribute('d', d);
            wash.setAttribute('fill', `url(#ag-wc-g-${col})`);
            wash.setAttribute('filter', 'url(#ag-wc-soft)');
            group.appendChild(wash);
            renderedPaths += 1;
          });
        }

        svg.appendChild(group);
      });

      paintLayerEl.textContent = '';
      paintLayerEl.appendChild(svg);
    }

    function setHoverHighlightRange(range) {
      if (typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (range) CSS.highlights.set(`${HL_PREFIX}hover`, new Highlight(range));
      else CSS.highlights.delete(`${HL_PREFIX}hover`);
    }

    function clearHoverFocus() {
      if (hoverLeaveTimer) {
        clearTimeout(hoverLeaveTimer);
        hoverLeaveTimer = null;
      }
      if (quickDelAutoTimer) {
        clearTimeout(quickDelAutoTimer);
        quickDelAutoTimer = null;
      }
      if (hoverMoveTimer) {
        clearTimeout(hoverMoveTimer);
        hoverMoveTimer = null;
      }
      activeHoverId = '';
      activeHoverEntry = null;
      pointerOnQuickDel = false;
      quickDelAction = null;
      setHoverHighlightRange(null);
      if (quickDelEl) {
        quickDelEl.remove();
        quickDelEl = null;
      }
      closeHoverTip();
    }

    function scheduleClearHoverFocus(delayMs = 220) {
      if (hoverLeaveTimer) clearTimeout(hoverLeaveTimer);
      hoverLeaveTimer = setTimeout(() => {
        hoverLeaveTimer = null;
        if (!pointerOnQuickDel && Date.now() >= quickActionGuardUntil) clearHoverFocus();
      }, delayMs);
    }

    function pickFirstLineRect(range) {
      try {
        const rects = Array.from(range.getClientRects?.() || []).filter((r) => r.width > 1 && r.height > 4);
        if (rects.length > 0) {
          const visible = rects.find((r) => r.bottom > 44 && r.top < (win.innerHeight || 800) - 80);
          return visible || rects[0];
        }
      } catch {}
      return range?.getBoundingClientRect?.() || null;
    }

    function setHoverFocus(ann, anchorRect, opts = {}) {
      if (destroyed || !portalEl || !ann || popoverEl || toolbarEl || hubOpen) return;
      if (hoverLeaveTimer) {
        clearTimeout(hoverLeaveTimer);
        hoverLeaveTimer = null;
      }
      if (quickDelAutoTimer) {
        clearTimeout(quickDelAutoTimer);
        quickDelAutoTimer = null;
      }

      const targetCid = opts.conversationId || ann.conversationId || '';
      const entry =
        allResolvedEntries.find(
          (e) =>
            e.annotation.id === ann.id &&
            (!opts.convEl || e.convEl === opts.convEl) &&
            (!targetCid || e.conversationId === targetCid)
        ) || allResolvedEntries.find((e) => e.annotation.id === ann.id);
      if (!entry?.range) return;

      activeHoverId = ann.id;
      activeHoverEntry = entry;
      setHoverHighlightRange(entry.range);

      // Position crisp 22×22px × button cleanly at the OUTER top-right of the FIRST visible line
      // so it NEVER sits in the middle of wrapped paragraph text blocking text selection!
      const rect = pickFirstLineRect(entry.range) || anchorRect;
      if (rect && (rect.width > 0 || rect.height > 0)) {
        if (!quickDelEl) {
          quickDelEl = el('button', {
            type: 'button',
            class: 'ag-ann-quick-del',
            'aria-label': tr().quickDelAria,
            title: tr().quickDelTitle,
          });
          quickDelEl.appendChild(svgIcon('close', 12));
          quickDelEl.addEventListener('mouseenter', () => {
            pointerOnQuickDel = true;
            if (hoverLeaveTimer) {
              clearTimeout(hoverLeaveTimer);
              hoverLeaveTimer = null;
            }
            if (quickDelAutoTimer) {
              clearTimeout(quickDelAutoTimer);
              quickDelAutoTimer = null;
            }
          });
          quickDelEl.addEventListener('mouseleave', () => {
            pointerOnQuickDel = false;
            scheduleClearHoverFocus(200);
          });
          portalEl.appendChild(quickDelEl);
        }
        let fired = false;
        const cid = entry.conversationId || currentConvId;
        const annSnap = getAnnotationsForConv(cid).find((a) => a.id === ann.id) || ann;
        const runDelete = () => {
          if (fired) return;
          fired = true;
          quickDelGuardUntil = Date.now() + 200;
          clearHoverFocus();
          deleteWithUndo(annSnap, cid);
        };
        quickDelAction = runDelete;
        quickDelEl.setAttribute('data-ann-id', ann.id);
        quickDelEl.onpointerdown = (ev) => {
          if (ev.button !== 0) return;
          ev.preventDefault();
          ev.stopPropagation();
          runDelete();
        };
        quickDelEl.onmousedown = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        };
        quickDelEl.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          runDelete();
        };
        const pos = clampPosition(rect.right + 4, rect.top - 12, 26, 26);
        quickDelEl.style.left = `${pos.left}px`;
        quickDelEl.style.top = `${pos.top}px`;
      }

      if (opts.autoExpireMs > 0) {
        quickDelAutoTimer = setTimeout(() => {
          quickDelAutoTimer = null;
          if (!pointerOnQuickDel && activeHoverId === ann.id) {
            clearHoverFocus();
          }
        }, opts.autoExpireMs);
      }
    }

    function pickLastLineRect(range) {
      try {
        const rects = Array.from(range.getClientRects?.() || []).filter((r) => r.width > 1 && r.height > 4);
        if (rects.length > 0) return rects[rects.length - 1];
      } catch {}
      return range?.getBoundingClientRect?.() || null;
    }

    function closeHoverTip() {
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      hoverTargetId = '';
      if (hoverTipEl) {
        hoverTipEl.remove();
        hoverTipEl = null;
      }
    }

    function showHoverTip(ann, rect) {
      if (destroyed || !portalEl || popoverEl || toolbarEl || hubOpen || !ann?.comments?.length) return;
      if (hoverTipEl && hoverTargetId === ann.id) return;
      closeHoverTip();
      hoverTargetId = ann.id;

      const L = tr();
      const tip = el('div', { class: 'ag-ann-hover-tip ag-ann-glass', role: 'tooltip' });
      const head = el('div', { class: 'ag-ann-hover-head' });
      head.appendChild(el('span', null, L.hoverHead(colorLabel(ann.color), ann.comments.length)));
      head.appendChild(el('span', null, L.hoverHint));
      tip.appendChild(head);
      const hoverSess = getSessionNameForAnnotation(ann, ann.conversationId || currentConvId);
      if (hoverSess) {
        const sRow = el('div', { class: 'ag-ann-pop-session', title: hoverSess });
        sRow.appendChild(svgIcon('session', 11));
        sRow.appendChild(el('span', null, hoverSess));
        tip.appendChild(sRow);
      }

      const latest = ann.comments[ann.comments.length - 1];
      const prefix = latest.author === 'agent' ? L.agentPrefix : '';
      tip.appendChild(el('div', { class: 'ag-ann-hover-body' }, `${prefix}${latest.body}`));

      portalEl.appendChild(tip);
      hoverTipEl = tip;
      const tw = tip.offsetWidth || 240;
      const th = tip.offsetHeight || 68;
      const preferredTop = rect.top - th - 8;
      const top = preferredTop >= 12 ? preferredTop : rect.bottom + 8;
      const pos = clampPosition(rect.left, top, tw, th);
      tip.style.left = `${pos.left}px`;
      tip.style.top = `${pos.top}px`;
    }

    function renderMarginBadges() {
      if (!marginLayerEl) return;
      const anyCommented = allResolvedEntries.some((it) => (it.annotation.comments?.length || 0) > 0);
      const anyTurnIndexed = visiblePanes.some((p) =>
        getAnnotationsForConv(p.conversationId).some((a) => Number.isInteger(a.anchor?.turnIndex) && a.anchor.turnIndex >= 0)
      );
      if (visiblePanes.length === 0 || (!anyCommented && !anyTurnIndexed)) {
        if (marginLayerHasBadges) {
          marginLayerEl.textContent = '';
          marginLayerHasBadges = false;
        }
        return;
      }
      marginLayerEl.textContent = '';
      let renderedCount = 0;

      // 1. Left Navigator Rail subtle highlight dots (zero-DOM-mutation mirror of turnIndex marks)
      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        if (!conv || conv.isConnected === false) continue;
        const list = getAnnotationsForConv(pane.conversationId);
        const turnColors = new Map();
        for (const a of list) {
          const tIdx = a.anchor?.turnIndex;
          if (!Number.isInteger(tIdx) || tIdx < 0) continue;
          if (!turnColors.has(tIdx)) turnColors.set(tIdx, a.color || 'amber');
        }
        if (turnColors.size === 0) continue;

        const convView = conv.closest?.('[data-testid="conversation-view"]') || conv;
        const nav = convView.querySelector?.('[data-testid="conversation-navigator"]');
        if (!nav) continue;
        const navRect = nav.getBoundingClientRect();
        if (navRect.width <= 0 || navRect.height <= 0) continue;

        // Build chapter range mapping so highlights in collapsed chapters also show a dot on their chapter bar!
        const groups = Array.from(nav.querySelectorAll?.('[data-testid="conversation-navigator-group"]') || []);
        const groupRanges = [];
        let cursor = 0;
        for (const g of groups) {
          const m = String(g.getAttribute?.('aria-label') || '').match(/(\d+)\s*turns?/i);
          const cnt = m ? Number(m[1]) : 0;
          if (cnt > 0) {
            groupRanges.push({ el: g, start: cursor, end: cursor + cnt - 1 });
            cursor += cnt;
          }
        }

        const paintedGroupEls = new Set();
        for (const [tIdx, color] of turnColors.entries()) {
          let targetBtn = nav.querySelector?.(`[data-testid="conversation-navigator-turn"][data-turn-index="${tIdx}"]`);
          let isGroup = false;
          if (!targetBtn) {
            const grp = groupRanges.find((gr) => tIdx >= gr.start && tIdx <= gr.end);
            if (grp && !paintedGroupEls.has(grp.el)) {
              paintedGroupEls.add(grp.el);
              targetBtn = grp.el;
              isGroup = true;
            }
          }
          if (!targetBtn) continue;
          const r = targetBtn.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0 || r.bottom < 30 || r.top > win.innerHeight - 10) continue;
          const dot = el('span', {
            class: 'ag-ann-nav-dot',
            'data-color': color,
            'data-kind': isGroup ? 'group' : 'turn',
            'aria-hidden': 'true',
          });
          if (isGroup) {
            dot.style.left = `${Math.round(r.right - 5)}px`;
            dot.style.top = `${Math.round(r.top + r.height / 2 - 5)}px`;
          } else {
            dot.style.left = `${Math.round(r.right - 6)}px`;
            dot.style.top = `${Math.round(r.top + r.height / 2 - 2.5)}px`;
          }
          marginLayerEl.appendChild(dot);
          renderedCount += 1;
        }
      }

      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        const entries = pane.resolvedEntries || [];
        if (!conv || conv.isConnected === false || entries.length === 0) continue;
        if (!entries.some((it) => (it.annotation.comments?.length || 0) > 0)) continue;

        const convRect = conv.getBoundingClientRect();
        if (convRect.width < 160 || convRect.height < 100) continue;

        const topBound = Math.max(convRect.top + 8, 48);
        const bottomBound = Math.min(convRect.bottom - 90, win.innerHeight - 90);
        const badgeRight = Math.max(14, win.innerWidth - convRect.right + 14);

        const candidates = [];
        for (const item of entries) {
          const cmtCount = item.annotation.comments?.length || 0;
          if (cmtCount === 0) continue;
          let rect;
          try {
            rect = item.range.getBoundingClientRect();
          } catch {
            continue;
          }
          if (!rect || (rect.width === 0 && rect.height === 0)) continue;
          if (rect.bottom < topBound || rect.top > bottomBound) continue;
          candidates.push({ item, top: Math.round(Math.max(topBound, rect.top)) });
        }

        candidates.sort((a, b) => a.top - b.top);
        let lastBottom = -999;
        for (const c of candidates) {
          const y = Math.max(c.top, lastBottom + 4);
          if (y > bottomBound) break;
          lastBottom = y + 22;

          const ann = c.item.annotation;
          const badge = el('button', {
            type: 'button',
            class: 'ag-ann-margin-badge',
            'data-resolved': ann.resolved ? '1' : '0',
            title: tr().badgeTitle(ann.comments.length),
          });
          badge.style.top = `${y}px`;
          badge.style.right = `${badgeRight}px`;
          badge.appendChild(el('span', { class: 'ag-ann-margin-dot', 'data-color': ann.color }));
          badge.appendChild(el('span', null, String(ann.comments.length)));
          badge.addEventListener('mouseenter', () => {
            const bRect = badge.getBoundingClientRect();
            showHoverTip(ann, { left: bRect.left - 250, top: bRect.top, bottom: bRect.bottom });
          });
          badge.addEventListener('mouseleave', closeHoverTip);
          badge.addEventListener('click', (ev) => {
            ev.stopPropagation();
            closeHoverTip();
            activatePane(pane);
            const rect = c.item.range.getBoundingClientRect();
            openExistingPopover(ann, rect, { conversationId: pane.conversationId, convEl: pane.convEl });
          });
          marginLayerEl.appendChild(badge);
          renderedCount += 1;
        }
      }
      marginLayerHasBadges = renderedCount > 0;
    }

    function getActivePaneBounds() {
      const vw = Math.max(320, Math.round(win.innerWidth || doc.documentElement?.clientWidth || 1280));
      const vh = Math.max(320, Math.round(win.innerHeight || doc.documentElement?.clientHeight || 800));
      let minTop = 48;
      try {
        const tb = doc.querySelector('[data-testid="title-menu-bar"], header.agy-titlebar, [data-testid*="titlebar"], [data-testid*="header-bar"]');
        if (tb) {
          const r = tb.getBoundingClientRect();
          if (r.top <= 4 && r.height > 10 && r.bottom > 10 && r.bottom < 100) {
            minTop = Math.max(48, Math.ceil(r.bottom) + 6);
          }
        }
      } catch {}
      const conv = getActivePane()?.convEl || getConversationRoot(activePaneEl);
      const cr = conv?.getBoundingClientRect?.();
      const hasPaneRect = Boolean(cr && cr.width >= 160 && cr.height >= 120);
      const paneLeft = hasPaneRect ? Math.max(0, Math.round(cr.left)) : 0;
      const paneRight = hasPaneRect ? Math.min(vw, Math.round(cr.right)) : vw;
      const paneTop = hasPaneRect ? Math.round(cr.top) : 0;
      const paneBottom = hasPaneRect ? Math.min(vh, Math.round(cr.bottom)) : vh;
      const fabMinY = Math.max(minTop + 6, Math.min(vh - 44, paneTop + 14));
      return {
        vw,
        vh,
        minTop,
        conv,
        cr,
        hasPaneRect,
        paneLeft,
        paneRight,
        paneTop,
        paneBottom,
        paneW: Math.max(240, paneRight - paneLeft),
        fabMinY,
      };
    }

    function rectsOverlap(a, b, pad = 0) {
      return (
        a.left < b.right + pad &&
        a.right > b.left - pad &&
        a.top < b.bottom + pad &&
        a.bottom > b.top - pad
      );
    }

    function setActiveObstruction(elNode) {
      if (elNode === activeObstructionEl) return;
      if (obstructionResizeObserver) {
        try { obstructionResizeObserver.disconnect(); } catch {}
        obstructionResizeObserver = null;
      }
      activeObstructionEl = elNode || null;
      if (activeObstructionEl && typeof ResizeObserver === 'function') {
        try {
          obstructionResizeObserver = new ResizeObserver(() => {
            if (!destroyed && !fabDragState) positionFab({ animateDodge: true });
          });
          obstructionResizeObserver.observe(activeObstructionEl);
        } catch {}
      }
    }

    function resolveFloatingBarContainer(seed, bounds) {
      let cur = seed?.nodeType === 1 ? seed : seed?.parentElement;
      let best = null;
      for (let depth = 0; cur && depth < 9 && cur !== doc.body && cur !== doc.documentElement; depth += 1, cur = cur.parentElement) {
        if (isInsideOwnUi(cur)) return null;
        if (cur.matches?.('[data-testid="agent-input-box"], [data-testid="composer-editor"], [data-testid="conversation-view"], [data-tiling-pane], [data-split-root], aside')) break;
        const r = cur.getBoundingClientRect?.();
        if (!r || r.width < 110 || r.height < 24) continue;
        // Stop before hitting full-pane or full-viewport wrappers
        if (r.height > Math.min(260, (bounds.paneBottom - bounds.paneTop) * 0.45)) break;
        if (r.width > bounds.paneW * 0.94 && r.top <= bounds.paneTop + 8) break;
        if (r.top < Math.max(-8, bounds.paneTop - 24) || r.top > bounds.paneTop + 220) continue;
        if (r.right <= bounds.paneLeft + 36 || r.left >= bounds.paneRight - 16) continue;
        let cs = null;
        try { cs = win.getComputedStyle?.(cur); } catch {}
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) return null;
        const pos = cs.position;
        const isFloating = pos === 'fixed' || pos === 'absolute' || pos === 'sticky';
        const hasSurface =
          (cs.boxShadow && cs.boxShadow !== 'none') ||
          (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent' && parseFloat(cs.borderTopLeftRadius || '0') > 0);
        const isSemanticFind =
          cur.getAttribute?.('role') === 'search' ||
          /find|search/i.test(String(cur.getAttribute?.('data-testid') || cur.getAttribute?.('aria-label') || cur.className || ''));
        if (isFloating || hasSurface || isSemanticFind) {
          best = { el: cur, rect: r };
          // If this is already a fixed/absolute overlay container, don't climb past it into a page wrapper
          if (isFloating && hasSurface) break;
        }
      }
      return best;
    }

    function detectPaneTopObstruction(bounds, candidateBox) {
      if (!bounds.hasPaneRect) return null;
      const seen = new Set();
      const seeds = [];
      try {
        const known = doc.querySelectorAll(
          '[data-testid*="find" i], [role="search"], [aria-label*="find" i], [aria-label*="查找"], [class*="find-bar" i], [class*="findbar" i], [class*="findWidget" i]'
        );
        for (const n of known) seeds.push(n);
      } catch {}
      try {
        const inputs = doc.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])');
        for (const inp of inputs) {
          if (inp.closest?.(`${OWN_UI_SEL}, [data-testid="agent-input-box"], [data-testid="composer-editor"], aside`)) continue;
          const r = inp.getBoundingClientRect?.();
          if (!r || r.width < 30 || r.height < 14) continue;
          if (r.top >= bounds.paneTop - 16 && r.top <= bounds.paneTop + 200 && r.right > bounds.paneLeft + 40 && r.left < bounds.paneRight - 16) {
            seeds.push(inp);
          }
        }
      } catch {}

      let hit = null;
      for (const seed of seeds) {
        if (!seed || isInsideOwnUi(seed)) continue;
        const resolved = resolveFloatingBarContainer(seed, bounds);
        if (!resolved || seen.has(resolved.el)) continue;
        seen.add(resolved.el);
        if (rectsOverlap(candidateBox, resolved.rect, 8)) {
          if (!hit || resolved.rect.bottom > hit.rect.bottom) {
            hit = resolved;
          }
        }
      }
      return hit;
    }

    function triggerFabGlide(durationMs = 260) {
      if (!fabEl) return;
      if (fabGlideTimer) clearTimeout(fabGlideTimer);
      fabEl.setAttribute('data-gliding', '1');
      fabGlideTimer = setTimeout(() => {
        fabGlideTimer = null;
        if (fabEl) fabEl.setAttribute('data-gliding', '0');
      }, durationMs);
    }

    function scheduleFabDodgeCheck() {
      if (destroyed) return;
      while (fabDodgeTimers.length) clearTimeout(fabDodgeTimers.pop());
      for (const ms of [40, 180, 420]) {
        const tid = setTimeout(() => {
          if (!destroyed && !fabDragState) positionFab({ animateDodge: true });
        }, ms);
        fabDodgeTimers.push(tid);
      }
    }

    function computeMagneticSnap(centerX, centerY, bounds, fabW, fabH) {
      const minX = Math.max(16, bounds.paneLeft + 24);
      const maxX = Math.max(minX, Math.min(bounds.vw - fabW - 16, bounds.paneRight - fabW - 16));
      const minY = bounds.fabMinY;
      const maxY = Math.max(minY, Math.min(bounds.vh - fabH - 18, bounds.paneBottom - fabH - 18));

      const cx = Math.max(bounds.paneLeft, Math.min(bounds.paneRight, centerX));
      const cy = Math.max(minY, Math.min(maxY + fabH, centerY));

      const dRight = Math.abs(bounds.paneRight - cx);
      const dLeft = Math.abs(cx - bounds.paneLeft);
      const dTop = Math.abs(cy - minY);

      let edge = 'right';
      if (cy <= minY + 56 && cx >= bounds.paneLeft + 92 && cx <= bounds.paneRight - 92) {
        edge = 'top';
      } else {
        const topScore = dTop * 1.15;
        if (topScore <= dRight && topScore <= dLeft) edge = 'top';
        else if (dLeft < dRight) edge = 'left';
        else edge = 'right';
      }

      let left = maxX;
      let top = minY;
      let ratio = 0;
      if (edge === 'right') {
        left = maxX;
        top = Math.round(Math.max(minY, Math.min(maxY, cy - fabH / 2)));
        ratio = maxY > minY ? Math.round(((top - minY) / (maxY - minY)) * 10000) / 10000 : 0;
      } else if (edge === 'left') {
        left = minX;
        top = Math.round(Math.max(minY, Math.min(maxY, cy - fabH / 2)));
        ratio = maxY > minY ? Math.round(((top - minY) / (maxY - minY)) * 10000) / 10000 : 0;
      } else {
        top = minY;
        left = Math.round(Math.max(minX, Math.min(maxX, cx - fabW / 2)));
        ratio = maxX > minX ? Math.round(((left - minX) / (maxX - minX)) * 10000) / 10000 : 0.5;
      }
      return { edge, ratio, left, top };
    }

    function updateDockPreview(snap, width, height) {
      if (!portalEl || !snap) return;
      if (!dockPreviewEl) {
        dockPreviewEl = el('div', { class: 'ag-ann-dock-preview', 'aria-hidden': 'true' });
        portalEl.appendChild(dockPreviewEl);
      }
      dockPreviewEl.style.left = `${snap.left}px`;
      dockPreviewEl.style.top = `${snap.top}px`;
      dockPreviewEl.style.width = `${Math.max(60, Math.round(width))}px`;
      dockPreviewEl.style.height = `${Math.max(28, Math.round(height))}px`;
    }

    function clearDockPreview() {
      if (dockPreviewEl) {
        dockPreviewEl.remove();
        dockPreviewEl = null;
      }
    }

    function armFabDragBridge() {
      if (!fabEl || !drawerOpen || !drawerHoverMode) return;
      fabDragBridgeActive = true;
      fabEl.setAttribute('data-drag-bridge', '1');
    }

    function disarmFabDragBridge() {
      if (!fabDragBridgeActive && fabEl?.getAttribute('data-drag-bridge') !== '1') return;
      fabDragBridgeActive = false;
      if (fabEl) fabEl.setAttribute('data-drag-bridge', '0');
    }

    function positionFab(opts = {}) {
      if (!fabEl || fabDragState?.moved) return;
      const bounds = getActivePaneBounds();
      if (!bounds.conv || !bounds.hasPaneRect) {
        if (lastFabPosKey !== 'hidden') {
          fabEl.style.display = 'none';
          lastFabPosKey = 'hidden';
        }
        setActiveObstruction(null);
        return;
      }

      if (fabEl.style.display === 'none') {
        fabEl.style.display = 'inline-flex';
      }
      const fabW = Math.round(fabEl.offsetWidth || fabEl.getBoundingClientRect?.().width || 78);
      const fabH = Math.round(fabEl.offsetHeight || fabEl.getBoundingClientRect?.().height || 30);

      const minX = Math.max(16, bounds.paneLeft + 24);
      const maxX = Math.max(minX, Math.min(bounds.vw - fabW - 16, bounds.paneRight - fabW - 16));
      const minY = bounds.fabMinY;
      const maxY = Math.max(minY, Math.min(bounds.vh - fabH - 18, bounds.paneBottom - fabH - 18));

      const dock = normalizeFabDock(settings.fabDock);
      let left = maxX;
      let top = minY;
      if (dock.edge === 'right') {
        left = maxX;
        top = Math.round(minY + dock.ratio * (maxY - minY));
      } else if (dock.edge === 'left') {
        left = minX;
        top = Math.round(minY + dock.ratio * (maxY - minY));
      } else {
        top = minY;
        left = Math.round(minX + dock.ratio * (maxX - minX));
      }

      // Future-proof dynamic auto-dodge for Cmd/Ctrl+F Find bar or any overlapping top floating overlay
      const candidateBox = { left, top, right: left + fabW, bottom: top + fabH };
      const obstruction = detectPaneTopObstruction(bounds, candidateBox);
      const prevDodging = fabDodging;
      if (obstruction) {
        fabDodging = true;
        setActiveObstruction(obstruction.el);
        const o = obstruction.rect;
        if (dock.edge === 'top') {
          const leftRoom = Math.floor(o.left) - fabW - 10;
          const rightRoom = Math.ceil(o.right) + 10;
          if (leftRoom >= minX) {
            left = leftRoom;
          } else if (rightRoom <= maxX) {
            left = rightRoom;
          } else {
            top = Math.min(maxY, Math.ceil(o.bottom) + 10);
          }
        } else {
          const belowTop = Math.ceil(o.bottom) + 10;
          if (belowTop <= maxY) {
            top = belowTop;
          } else {
            const aboveTop = Math.floor(o.top) - fabH - 10;
            if (aboveTop >= minY) top = aboveTop;
          }
        }
      } else {
        fabDodging = false;
        setActiveObstruction(null);
      }

      const posKey = `${dock.edge}:${left}:${top}:${fabDodging ? 1 : 0}`;
      lastFabBox = { left, top, width: fabW, height: fabH, edge: dock.edge };
      if (posKey === lastFabPosKey) return;
      if (opts.animateDodge || prevDodging !== fabDodging) {
        triggerFabGlide(240);
      }
      lastFabPosKey = posKey;
      fabEl.style.display = 'inline-flex';
      fabEl.style.left = `${left}px`;
      fabEl.style.top = `${top}px`;
      fabEl.style.right = 'auto';
      fabEl.setAttribute('data-dock-edge', dock.edge);
      fabEl.setAttribute('data-dodging', fabDodging ? '1' : '0');
    }

    function beginFabDrag(ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      clearDrawerHoverOpenTimer();
      const rect = fabEl.getBoundingClientRect();
      const bounds = getActivePaneBounds();
      const drag = {
        startX: ev.clientX,
        startY: ev.clientY,
        origLeft: Math.round(rect.left),
        origTop: Math.round(rect.top),
        width: Math.round(rect.width || 78),
        height: Math.round(rect.height || 30),
        curLeft: Math.round(rect.left),
        curTop: Math.round(rect.top),
        moved: false,
        snap: null,
        bounds,
      };
      fabDragState = drag;

      const onMove = (mv) => {
        if (!fabDragState || fabDragState !== drag) return;
        const dx = mv.clientX - drag.startX;
        const dy = mv.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) <= FAB_DRAG_START_PX) return;
        if (!drag.moved) {
          drag.moved = true;
          clearDrawerHoverTimers();
          disarmFabDragBridge();
          if (drawerOpen) toggleDrawer(false, { suppressHoverMs: 450 });
          fabEl.setAttribute('data-gliding', '0');
          fabEl.setAttribute('data-dragging', '1');
        }
        mv.preventDefault?.();
        const b = drag.bounds;
        const clampMinX = Math.max(8, b.paneLeft + 8);
        const clampMaxX = Math.max(clampMinX, Math.min(b.vw - drag.width - 8, b.paneRight - drag.width - 8));
        const clampMinY = Math.max(b.minTop, b.paneTop + 8);
        const clampMaxY = Math.max(clampMinY, Math.min(b.vh - drag.height - 8, b.paneBottom - drag.height - 8));
        drag.curLeft = Math.round(Math.max(clampMinX, Math.min(clampMaxX, drag.origLeft + dx)));
        drag.curTop = Math.round(Math.max(clampMinY, Math.min(clampMaxY, drag.origTop + dy)));
        fabEl.style.left = `${drag.curLeft}px`;
        fabEl.style.top = `${drag.curTop}px`;
        fabEl.style.right = 'auto';
        drag.snap = computeMagneticSnap(
          drag.curLeft + drag.width / 2,
          drag.curTop + drag.height / 2,
          b,
          drag.width,
          drag.height
        );
        updateDockPreview(drag.snap, drag.width, drag.height);
      };

      const finishDrag = (cancelled = false) => {
        win.removeEventListener('pointermove', onMove, true);
        win.removeEventListener('pointerup', onUp, true);
        win.removeEventListener('pointercancel', onCancel, true);
        clearDockPreview();
        const wasMoved = drag.moved;
        const finalSnap = drag.snap;
        fabDragState = null;
        if (fabEl) fabEl.setAttribute('data-dragging', '0');
        if (wasMoved) {
          suppressFabClickUntil = Date.now() + 260;
          suppressHoverOpenUntil = Date.now() + 450;
          triggerFabGlide(260);
          if (!cancelled && finalSnap) {
            lastFabPosKey = '';
            updateSettings({ fabDock: { edge: finalSnap.edge, ratio: finalSnap.ratio } });
          } else {
            lastFabPosKey = '';
            positionFab();
          }
          if (drawerEl) positionDrawer();
        }
      };

      const onUp = () => finishDrag(false);
      const onCancel = () => finishDrag(true);

      win.addEventListener('pointermove', onMove, true);
      win.addEventListener('pointerup', onUp, true);
      win.addEventListener('pointercancel', onCancel, true);
    }

    function renderFab() {
      if (!portalEl) return;
      const L = tr();
      if (!fabEl || !fabSlots) {
        fabEl = el('button', {
          type: 'button',
          class: 'ag-ann-fab',
          title: L.fabTitle,
          'data-drawer-open': drawerOpen ? '1' : '0',
          'data-drag-bridge': '0',
          'data-dragging': '0',
        });
        fabEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
        fabEl.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          beginFabDrag(ev);
        });
        fabEl.addEventListener('mouseenter', (ev) => {
          pointerInFab = true;
          fabHoverOriginX = ev.clientX;
          fabHoverOriginY = ev.clientY;
          clearDrawerHoverCloseTimer();
          if (destroyed || hubOpen || fabDragState?.moved) return;
          if (Date.now() < suppressHoverOpenUntil) return;
          if (drawerOpen) return;
          // If drawer is mid-close animation, re-open immediately without waiting for intent delay!
          const delayMs = drawerEl && drawerEl.getAttribute('data-settled') === '0' ? 0 : 85;
          clearDrawerHoverOpenTimer();
          drawerHoverOpenTimer = setTimeout(() => {
            drawerHoverOpenTimer = null;
            if (destroyed || hubOpen || !pointerInFab || drawerOpen || fabDragState?.moved) return;
            if (Date.now() < suppressHoverOpenUntil) return;
            toggleDrawer(true, { hover: true, fromFabHover: true });
          }, delayMs);
        });
        fabEl.addEventListener('mousemove', (ev) => {
          if (!drawerOpen && !fabDragState) {
            fabHoverOriginX = ev.clientX;
            fabHoverOriginY = ev.clientY;
          } else if (fabDragBridgeActive && !fabDragState) {
            if (Math.hypot(ev.clientX - fabHoverOriginX, ev.clientY - fabHoverOriginY) > FAB_BRIDGE_UNLOCK_PX) {
              disarmFabDragBridge();
            }
          }
        });
        fabEl.addEventListener('mouseleave', (ev) => {
          pointerInFab = false;
          clearDrawerHoverOpenTimer();
          if (fabDragBridgeActive && !fabDragState) {
            if (Math.hypot(ev.clientX - fabHoverOriginX, ev.clientY - fabHoverOriginY) > FAB_BRIDGE_UNLOCK_PX) {
              disarmFabDragBridge();
            }
          }
          if (drawerOpen && drawerHoverMode) {
            const goingIntoDrawer =
              (ev.relatedTarget && drawerEl?.contains?.(ev.relatedTarget)) ||
              isPointInsideDrawer(ev.clientX, ev.clientY, 0);
            if (!goingIntoDrawer) {
              pointerInDrawer = false;
              if (!isDrawerFormControlFocused()) scheduleDrawerHoverClose(240);
            }
          }
        });
        fabEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (Date.now() < suppressFabClickUntil) return;
          clearDrawerHoverTimers();
          if (drawerOpen && drawerHoverMode) {
            // 悬停展开后轻点原位按钮：仅解除拖拽桥、释放头部控件，保持移开自动收起
            disarmFabDragBridge();
            return;
          }
          if (drawerOpen) {
            toggleDrawer(false, { suppressHoverMs: 550 });
            return;
          }
          toggleDrawer(true, { hover: true, fromFabHover: false });
        });
        const grip = el('span', { class: 'ag-ann-fab-grip', 'aria-hidden': 'true' });
        grip.appendChild(svgIcon('grip', 11));
        const dot = el('span', { class: 'ag-ann-margin-dot', 'data-color': settings.defaultColor });
        const icon = svgIcon('bookmark', 13);
        const label = el('span', null, L.fabLabel);
        const count = el('span', { class: 'ag-ann-fab-count' }, '');
        fabEl.append(grip, dot, icon, label, count);
        portalEl.appendChild(fabEl);
        fabSlots = { grip, dot, icon, label, count };
      }
      fabEl.title = L.fabTitle;
      fabEl.setAttribute('data-empty', annotations.length === 0 ? '1' : '0');
      fabEl.setAttribute('data-drawer-open', drawerOpen ? '1' : '0');
      fabSlots.dot.setAttribute('data-color', settings.defaultColor);
      fabSlots.dot.style.display = settings.autoHighlight ? '' : 'none';
      fabSlots.icon.style.display = settings.autoHighlight ? 'none' : '';
      fabSlots.label.textContent = L.fabLabel;
      fabSlots.count.textContent = String(annotations.length);
      fabSlots.count.style.display = annotations.length > 0 ? 'inline-flex' : 'none';
      positionFab();
    }

    function closeToolbar() {
      if (selectionCloseTimer) {
        clearTimeout(selectionCloseTimer);
        selectionCloseTimer = null;
      }
      pointerOnToolbar = false;
      quickMarkAction = null;
      quickPinAction = null;
      if (toolbarEl) {
        toolbarEl.remove();
        toolbarEl = null;
      }
      pendingSelection = null;
    }

    function closePopover() {
      popPinAction = null;
      if (popoverEl) {
        popoverEl.remove();
        popoverEl = null;
      }
      setPreviewHighlight(null);
    }

    function clampPosition(left, top, width, height) {
      const vw = win.innerWidth || 1280;
      const vh = win.innerHeight || 800;
      return {
        left: Math.round(Math.max(10, Math.min(left, vw - width - 10))),
        top: Math.round(Math.max(10, Math.min(top, vh - height - 10))),
      };
    }

    function pickBestSelectionRect(range) {
      try {
        const rects = Array.from(range.getClientRects?.() || []).filter((r) => r.width > 0 && r.height > 0);
        if (rects.length > 0) {
          const visible = rects.find((r) => r.bottom > 44 && r.top < (win.innerHeight || 800) - 80);
          return visible || rects[0];
        }
      } catch {}
      return range.getBoundingClientRect();
    }

    function positionToolbar() {
      if (!toolbarEl || !pendingSelection?.range) return;
      let rect;
      try {
        rect = pickLastLineRect(pendingSelection.range) || pickBestSelectionRect(pendingSelection.range);
      } catch {
        closeToolbar();
        return;
      }
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        closeToolbar();
        return;
      }
      pendingSelection.rect = rect;
      const bw = toolbarEl.offsetWidth || 58;
      const bh = toolbarEl.offsetHeight || 26;
      const pos = clampPosition(rect.right - 2, rect.top - 16, bw, bh);
      toolbarEl.style.left = `${pos.left}px`;
      toolbarEl.style.top = `${pos.top}px`;
    }

    function trimContextBoundary(text, keepTail) {
      const MAX_SIDE = 160;
      if (!text || text.length <= MAX_SIDE) return text;
      if (keepTail) {
        // Trim start cleanly at sentence/clause/word boundary so we never cut a word in half
        const windowStr = text.slice(-MAX_SIDE);
        const m = windowStr.match(/[。！？.!?\n，,;；\s]/);
        if (m && m.index !== undefined && m.index < 60) {
          return `…${windowStr.slice(m.index + 1).trimStart()}`;
        }
        return `…${windowStr.trimStart()}`;
      }
      const windowStr = text.slice(0, MAX_SIDE);
      let cut = -1;
      for (let i = windowStr.length - 1; i >= Math.max(0, windowStr.length - 60); i--) {
        if (/[。！？.!?\n，,;；\s]/.test(windowStr[i])) {
          cut = i;
          break;
        }
      }
      if (cut > 20) return `${windowStr.slice(0, cut + 1).trimEnd()}…`;
      return `${windowStr.trimEnd()}…`;
    }

    function extractPinBlocksFromRange(range, convEl) {
      if (!range) return [];
      const root = convEl || getActivePane()?.convEl || doc.body;
      const BLOCK_SEL = 'p, li, pre, blockquote, td, th, h1, h2, h3, h4, h5, h6';
      const SHOW_TEXT = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;

      const collectBlockTag = (node) => {
        const tn = String(node.tagName || '').toUpperCase();
        if (tn === 'PRE') return 'pre';
        if (tn === 'LI') return 'li';
        if (tn === 'P' && node.parentElement?.tagName === 'LI' && node === node.parentElement.querySelector('p')) return 'li';
        if (tn === 'BLOCKQUOTE') return 'quote';
        if (/^H[1-6]$/.test(tn)) return 'h';
        return 'p';
      };

      const isTextNodeHitSlice = (tn) => {
        const val = String(tn.nodeValue || '');
        if (!val) return [];
        const len = val.length;
        try {
          if (tn === range.startContainer && tn === range.endContainer) {
            const s = Math.max(0, Math.min(len, range.startOffset));
            const e = Math.max(s, Math.min(len, range.endOffset));
            const parts = [];
            if (s > 0) parts.push({ text: val.slice(0, s), hit: false });
            if (e > s) parts.push({ text: val.slice(s, e), hit: true });
            if (e < len) parts.push({ text: val.slice(e), hit: false });
            return parts;
          }
          if (tn === range.startContainer) {
            const s = Math.max(0, Math.min(len, range.startOffset));
            const parts = [];
            if (s > 0) parts.push({ text: val.slice(0, s), hit: false });
            if (s < len) parts.push({ text: val.slice(s), hit: true });
            return parts;
          }
          if (tn === range.endContainer) {
            const e = Math.max(0, Math.min(len, range.endOffset));
            const parts = [];
            if (e > 0) parts.push({ text: val.slice(0, e), hit: true });
            if (e < len) parts.push({ text: val.slice(e), hit: false });
            return parts;
          }
          if (typeof range.intersectsNode === 'function' && range.intersectsNode(tn)) {
            return [{ text: val, hit: true }];
          }
        } catch {}
        return [{ text: val, hit: false }];
      };

      // Locate complete semantic blocks intersecting the selection (never slicing half-lines!)
      const startEl = range.startContainer?.nodeType === 1 ? range.startContainer : range.startContainer?.parentElement;
      const endEl = range.endContainer?.nodeType === 1 ? range.endContainer : range.endContainer?.parentElement;
      const startBlk = startEl?.closest?.(BLOCK_SEL);
      const endBlk = endEl?.closest?.(BLOCK_SEL);

      const candidateBlocks = [];
      if (startBlk && startBlk === endBlk && root.contains(startBlk)) {
        candidateBlocks.push(startBlk);
      } else {
        const allBlocks = Array.from(root.querySelectorAll?.(BLOCK_SEL) || []);
        for (const blk of allBlocks) {
          if (isInsideOwnUi(blk) || blk.closest?.(EDITABLE_SEL)) continue;
          try {
            if (typeof range.intersectsNode === 'function' && !range.intersectsNode(blk)) continue;
          } catch {
            continue;
          }
          // Skip outer container blocks (e.g., parent <li> wrapping nested <ul>/<p>) if an inner block already intersects
          const hasIntersectingChildBlock = Array.from(blk.querySelectorAll?.(BLOCK_SEL) || []).some((ch) => {
            try { return range.intersectsNode?.(ch); } catch { return false; }
          });
          if (hasIntersectingChildBlock) continue;
          candidateBlocks.push(blk);
          if (candidateBlocks.length >= 6) break;
        }
      }

      if (candidateBlocks.length === 0) {
        const anc = range.commonAncestorContainer?.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer?.parentElement;
        if (anc && root.contains(anc) && !isInsideOwnUi(anc) && String(anc.textContent || '').length <= 600) {
          candidateBlocks.push(anc);
        } else {
          return [];
        }
      }

      const outBlocks = [];
      for (const blk of candidateBlocks) {
        const tag = collectBlockTag(blk);
        const runs = [];
        const walker = doc.createTreeWalker(blk, SHOW_TEXT, {
          acceptNode(n) {
            if (!n || !n.nodeValue) return 2;
            const pe = n.parentElement;
            if (!pe || isInsideOwnUi(pe) || pe.closest?.('script,style,noscript')) return 2;
            // For <li> containing nested sub-lists, stop before nested <ul>/<ol>
            if (tag === 'li') {
              const nestedList = pe.closest?.('ul,ol');
              if (nestedList && blk.contains(nestedList) && nestedList !== blk) return 2;
            }
            return 1;
          },
        });
        let tn;
        while ((tn = walker.nextNode())) {
          const pe = tn.parentElement;
          const bold = Boolean(pe?.closest?.('strong,b'));
          const italic = Boolean(pe?.closest?.('em,i'));
          const code = tag !== 'pre' && Boolean(pe?.closest?.('code'));
          const slices = isTextNodeHitSlice(tn);
          for (const sl of slices) {
            if (!sl.text) continue;
            const prev = runs[runs.length - 1];
            if (prev && prev.hit === sl.hit && Boolean(prev.bold) === bold && Boolean(prev.code) === code && Boolean(prev.italic) === italic) {
              prev.text += sl.text;
            } else {
              runs.push({
                text: sl.text,
                hit: sl.hit,
                ...(bold ? { bold: true } : {}),
                ...(code ? { code: true } : {}),
                ...(italic ? { italic: true } : {}),
              });
            }
          }
        }
        if (runs.length === 0) continue;

        // Trim only ultra-long surrounding context cleanly at sentence/word boundaries (never mid-char!)
        const firstHitIdx = runs.findIndex((r) => r.hit);
        const lastHitIdx = runs.length - 1 - runs.slice().reverse().findIndex((r) => r.hit);
        if (firstHitIdx > 0 && tag !== 'pre') {
          let leadChars = 0;
          for (let i = firstHitIdx - 1; i >= 0; i--) {
            if (leadChars >= 160) {
              runs.splice(0, i + 1);
              if (runs[0] && !runs[0].hit && !runs[0].text.startsWith('…')) runs[0].text = `…${runs[0].text.trimStart()}`;
              break;
            }
            if (leadChars + runs[i].text.length > 160) {
              runs[i].text = trimContextBoundary(runs[i].text, true);
              if (i > 0) runs.splice(0, i);
              break;
            }
            leadChars += runs[i].text.length;
          }
        }
        const curLastHit = runs.length - 1 - runs.slice().reverse().findIndex((r) => r.hit);
        if (curLastHit >= 0 && curLastHit < runs.length - 1 && tag !== 'pre') {
          let tailChars = 0;
          for (let i = curLastHit + 1; i < runs.length; i++) {
            if (tailChars >= 160) {
              runs.splice(i);
              if (runs[runs.length - 1] && !runs[runs.length - 1].hit && !runs[runs.length - 1].text.endsWith('…')) {
                runs[runs.length - 1].text = `${runs[runs.length - 1].text.trimEnd()}…`;
              }
              break;
            }
            if (tailChars + runs[i].text.length > 160) {
              runs[i].text = trimContextBoundary(runs[i].text, false);
              runs.splice(i + 1);
              break;
            }
            tailChars += runs[i].text.length;
          }
        }
        outBlocks.push({ tag, runs });
      }
      return outBlocks;
    }

    function computePinCardSize(range, convEl, blocks) {
      let rect = null;
      try {
        rect = range?.getBoundingClientRect?.() || null;
      } catch {}
      const paneW = convEl?.getBoundingClientRect?.()?.width || 620;
      const totalChars = blocks.reduce((sum, b) => sum + b.runs.reduce((s, r) => s + r.text.length, 0), 0);
      // Choose crisp editorial card width (360..580px) so lines wrap naturally with zero truncation
      const idealW = totalChars <= 60 ? 380 : totalChars <= 160 ? 480 : 560;
      const width = Math.round(Math.max(320, Math.min(580, paneW - 24, idealW)));
      const estLines = Math.max(2, Math.ceil(totalChars / Math.max(20, Math.floor((width - 40) / 14))) + blocks.length - 1);
      const height = Math.round(Math.max(86, Math.min(460, estLines * 26 + 38)));
      return {
        width,
        height,
        screenX: rect ? Math.round((win.screenX || 0) + rect.left) : null,
        screenY: rect ? Math.round((win.screenY || 0) + rect.top) : null,
        anchorX: rect ? Math.round(rect.left) : 60,
        anchorY: rect ? Math.round(rect.top) : 80,
      };
    }

    function mountInPageFallbackPin(payload, anchor) {
      if (!portalEl) return;
      const L = tr();
      while (inPagePins.length >= 8) {
        const old = inPagePins.shift();
        try { old?.remove?.(); } catch {}
      }
      const w = Math.min(560, Math.max(300, Number(payload.width) || 440));
      const blocks = Array.isArray(payload.blocks) && payload.blocks.length > 0
        ? payload.blocks
        : [{ tag: 'p', runs: [{ text: payload.text || '', hit: true }] }];
      const hasCtx = blocks.some((b) => b.runs.some((r) => !r.hit && r.text.trim()));
      const card = el('div', {
        class: 'ag-ann-inpage-pin ag-ann-glass ag-ann-enter',
        'data-color': payload.color || 'amber',
        'data-mode': hasCtx ? 'focus' : 'clear',
        role: 'dialog',
        'aria-label': L.quickPinAria,
      });
      card.style.width = `${w}px`;

      const bar = el('div', { class: 'ag-ann-inpage-pin-bar' });
      if (hasCtx) {
        const bFocus = el('button', { type: 'button', class: 'ag-ann-inpage-pin-btn', 'data-active': '1' }, L.pinModeFocus);
        const bClear = el('button', { type: 'button', class: 'ag-ann-inpage-pin-btn', 'data-active': '0' }, L.pinModeClear);
        bFocus.addEventListener('click', (ev) => {
          ev.stopPropagation();
          card.setAttribute('data-mode', 'focus');
          bFocus.setAttribute('data-active', '1');
          bClear.setAttribute('data-active', '0');
        });
        bClear.addEventListener('click', (ev) => {
          ev.stopPropagation();
          card.setAttribute('data-mode', 'clear');
          bFocus.setAttribute('data-active', '0');
          bClear.setAttribute('data-active', '1');
        });
        bar.append(bFocus, bClear);
      }
      const cp = el('button', { type: 'button', class: 'ag-ann-inpage-pin-btn' }, L.pinCopy);
      cp.addEventListener('click', (ev) => {
        ev.stopPropagation();
        copyToClipboard(payload.text || '').then(() => {
          cp.textContent = L.pinCopied;
          setTimeout(() => { cp.textContent = L.pinCopy; }, 1100);
        });
      });
      const cls = el('button', { type: 'button', class: 'ag-ann-inpage-pin-btn', title: L.closeEsc }, '×');
      cls.addEventListener('click', (ev) => {
        ev.stopPropagation();
        card.remove();
        const idx = inPagePins.indexOf(card);
        if (idx >= 0) inPagePins.splice(idx, 1);
      });
      bar.append(cp, cls);

      const body = el('div', { class: 'ag-ann-inpage-pin-body' });
      for (const blk of blocks) {
        const row = el('div', { class: `ag-ann-inpage-blk ag-ann-inpage-blk-${blk.tag || 'p'}` });
        if (blk.tag === 'li') row.appendChild(el('span', { class: 'ag-ann-inpage-bullet' }, '• '));
        let curWrap = null;
        let curHit = null;
        for (const r of blk.runs) {
          const isHit = Boolean(r.hit);
          if (!curWrap || curHit !== isHit) {
            curHit = isHit;
            curWrap = el('span', { class: isHit ? 'ag-ann-inpage-hit' : 'ag-ann-inpage-ctx' });
            row.appendChild(curWrap);
          }
          if (r.bold || r.code || r.italic) {
            const inner = el('span', {}, r.text);
            if (r.bold) inner.style.fontWeight = '700';
            if (r.italic) inner.style.fontStyle = 'italic';
            if (r.code) inner.style.fontFamily = 'ui-monospace, Menlo, monospace';
            curWrap.appendChild(inner);
          } else {
            curWrap.appendChild(doc.createTextNode(r.text));
          }
        }
        body.appendChild(row);
      }

      card.append(bar, body);
      if (payload.comment) {
        card.appendChild(el('div', { class: 'ag-ann-inpage-pin-cmt' }, payload.comment));
      }

      // Drag anywhere outside buttons
      let scale = 1.0;
      let dragState = null;
      card.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || ev.target.closest('button')) return;
        ev.preventDefault();
        ev.stopPropagation();
        const r = card.getBoundingClientRect();
        dragState = { sx: ev.clientX, sy: ev.clientY, ox: r.left, oy: r.top };
        try { card.setPointerCapture(ev.pointerId); } catch {}
      });
      card.addEventListener('pointermove', (ev) => {
        if (!dragState) return;
        const pos = clampPosition(
          dragState.ox + (ev.clientX - dragState.sx),
          dragState.oy + (ev.clientY - dragState.sy),
          Math.round((card.offsetWidth || w) * scale),
          Math.round((card.offsetHeight || 120) * scale)
        );
        card.style.left = `${pos.left}px`;
        card.style.top = `${pos.top}px`;
      });
      const endDrag = () => { dragState = null; };
      card.addEventListener('pointerup', endDrag);
      card.addEventListener('pointercancel', endDrag);
      card.addEventListener('lostpointercapture', endDrag);

      // Smooth eased wheel vector zoom on fallback card too
      card.style.transformOrigin = 'top left';
      card.style.transition = 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)';
      card.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        if (!ev.deltaY) return;
        const isDiscrete = ev.deltaMode === 1 || Math.abs(ev.deltaY) >= 40;
        const raw = ev.deltaMode === 1
          ? -ev.deltaY * 0.032
          : isDiscrete
            ? Math.sign(-ev.deltaY) * Math.min(0.075, Math.abs(ev.deltaY) * 0.0014)
            : -ev.deltaY * 0.0042;
        const step = Math.max(-0.075, Math.min(0.075, raw));
        if (Math.abs(step) < 0.0004) return;
        scale = Math.max(0.6, Math.min(2.4, Math.round(scale * Math.exp(step) * 1000) / 1000));
        card.style.transform = `scale(${scale})`;
      }, { passive: false });

      const pos = clampPosition((anchor?.anchorX ?? 40) + 18, (anchor?.anchorY ?? 70) + 18, w, 140);
      card.style.left = `${pos.left}px`;
      card.style.top = `${pos.top}px`;
      portalEl.appendChild(card);
      inPagePins.push(card);
    }

    async function pinRangeToDesktop({ range, convEl, exact, color, comment = '', conversationTitle = '' }) {
      const L = tr();
      lastPinDebug = { ts: Date.now(), stage: 'start', exactLen: String(exact || '').length };
      // Instant vector extraction (<2ms): ZERO Page.captureScreenshot flash, ZERO half-cut letters!
      let blocks = [];
      let sz = { width: 460, height: 150, screenX: null, screenY: null, anchorX: 60, anchorY: 80 };
      try {
        blocks = extractPinBlocksFromRange(range, convEl);
        sz = computePinCardSize(range, convEl, blocks);
      } catch (e) {
        lastPinDebug.extractErr = String(e?.message || e);
      }
      closeToolbar();
      closePopover();
      clearHoverFocus();

      try {
        const res = await rpc.call('pinToDesktop', {
          width: sz.width,
          height: sz.height,
          blocks,
          screenX: sz.screenX,
          screenY: sz.screenY,
          text: String(exact || ''),
          comment: String(comment || ''),
          color: COLOR_LABEL[color] ? color : settings.defaultColor,
          theme: isDarkMode ? 'dark' : 'light',
          lang: langCode(),
          conversationTitle: conversationTitle || getConversationTitle(),
        });
        lastPinDebug = { ...lastPinDebug, stage: 'rpc-done', ok: Boolean(res?.ok), mode: res?.mode, pinId: res?.pinId, err: res?.error || null };
        if (res?.mode === 'inpage-fallback') {
          mountInPageFallbackPin(res.payload || { blocks, text: exact, comment, color, width: sz.width }, sz);
          showToast(L.toastPinnedInPage);
        } else if (res?.ok) {
          showToast(L.toastPinned);
        } else {
          showToast(L.toastPinFail(res?.error || 'unknown'));
        }
      } catch (err) {
        lastPinDebug = { ...lastPinDebug, stage: 'rpc-throw', err: String(err?.message || err) };
        showToast(L.toastPinFail(err?.message || err));
      }
    }

    function openToolbarForSelection(captured) {
      if (!captured?.range || !captured?.anchor) return;
      clearHoverFocus();
      closeToolbar();
      // Freeze an immutable snapshot so host pointerdown/selectionchange can NEVER wipe our range mid-click!
      const snap = {
        range: typeof captured.range.cloneRange === 'function' ? captured.range.cloneRange() : captured.range,
        anchor: { ...captured.anchor },
        rect: captured.rect,
        conversationId: captured.conversationId || currentConvId,
        convEl: captured.convEl || getActivePane()?.convEl || null,
      };
      pendingSelection = snap;

      const L = tr();
      const color = COLOR_LABEL[settings.defaultColor] ? settings.defaultColor : 'amber';
      const colName = colorLabel(color);
      const styleLabel = brushLabel(settings.defaultStyle);
      const wrap = el('div', { class: 'ag-ann-quick-actions' });
      wrap.addEventListener('mouseenter', () => {
        pointerOnToolbar = true;
      });
      wrap.addEventListener('mouseleave', () => {
        pointerOnToolbar = false;
      });

      let markFired = false;
      const runMark = async () => {
        if (markFired) return;
        markFired = true;
        quickActionGuardUntil = Date.now() + 450;
        const targetCid = snap.conversationId || currentConvId;
        const dup = getAnnotationsForConv(targetCid).find(
          (a) =>
            a.anchor?.exact === snap.anchor.exact &&
            Math.abs((a.anchor?.textOffset ?? -1) - (snap.anchor?.textOffset ?? -1)) <= 4
        );
        if (dup) {
          closeToolbar();
          try {
            win.getSelection?.()?.removeAllRanges?.();
          } catch {}
          openExistingPopover(dup, snap.rect, { conversationId: targetCid, convEl: snap.convEl });
          return;
        }
        pendingSelection = snap;
        await createFromPending(settings.defaultColor, '', { style: settings.defaultStyle, quickMark: true });
      };
      quickMarkAction = runMark;

      const btn = el('button', {
        type: 'button',
        class: 'ag-ann-quick-mark',
        'data-color': color,
        'aria-label': L.quickMarkAria(colName, styleLabel),
        title: L.quickMarkTitle(colName, styleLabel),
      });
      btn.appendChild(svgIcon('highlighter', 13));
      btn.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        runMark();
      });
      btn.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        runMark();
      });

      let pinFired = false;
      const runPin = async () => {
        if (pinFired) return;
        pinFired = true;
        quickActionGuardUntil = Date.now() + 450;
        await pinRangeToDesktop({
          range: snap.range,
          convEl: snap.convEl,
          exact: snap.anchor?.exact || '',
          color: settings.defaultColor,
        });
      };
      quickPinAction = runPin;

      const pinBtn = el('button', {
        type: 'button',
        class: 'ag-ann-quick-pin',
        'aria-label': L.quickPinAria,
        title: L.quickPinTitle,
      });
      pinBtn.appendChild(svgIcon('pin', 13));
      pinBtn.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        runPin();
      });
      pinBtn.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      pinBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        runPin();
      });

      wrap.append(btn, pinBtn);
      portalEl.appendChild(wrap);
      toolbarEl = wrap;
      positionToolbar();
    }

    async function refreshOpenViews() {
      if (activeScope !== 'conv' || hubOpen) {
        await loadScopedData();
      }
      if (drawerOpen) updateDrawer();
      if (hubOpen) updateWideHub();
    }

    async function createFromPending(color, commentText, opts = {}) {
      const saved = pendingSelection;
      const targetCid = saved?.conversationId || currentConvId;
      const targetConvEl = saved?.convEl || getActivePane()?.convEl || getConversationRoot();
      if (!saved || !targetCid) return null;
      closeToolbar();
      try {
        win.getSelection?.()?.removeAllRanges?.();
      } catch {}
      const proj = getProjectMetaForRoot(targetConvEl);
      const useStyle = opts.style || settings.defaultStyle;
      try {
        const res = await rpc.call('create', {
          conversationId: targetCid,
          conversationTitle: getConversationTitleForRoot(targetConvEl, targetCid),
          projectId: proj.projectId,
          projectName: proj.projectName,
          color,
          style: useStyle,
          anchor: saved.anchor,
          comment: commentText,
        });
        if (res?.annotation?.id) setCachedStyle(res.annotation.id, useStyle);
        // If user clicked native Quote / Side Question while this auto-highlight RPC was in-flight, cancel immediately!
        if (opts.autoMode && cancelInFlightAuto && res?.annotation?.id) {
          cancelInFlightAuto = false;
          const del = await rpc.call('delete', { conversationId: targetCid, annotationId: res.annotation.id }).catch(() => null);
          if (del?.state) setAnnotationsForConv(targetCid, del.state.annotations);
          clearHoverFocus();
          reanchorAll(true);
          renderFab();
          await refreshOpenViews();
          return null;
        }
        setAnnotationsForConv(targetCid, res.state.annotations);
        reanchorAll(true);
        renderFab();
        await refreshOpenViews();
        if (opts.quoteToComposer) {
          sendSingleToAgent(res.annotation, { savedToo: true, convEl: targetConvEl });
        } else if (opts.autoMode || opts.quickMark) {
          if (opts.autoMode) {
            lastAutoCreated = {
              id: res.annotation.id,
              conversationId: targetCid,
              convEl: targetConvEl,
              exact: String(res.annotation.anchor?.exact || '').trim(),
              ts: Date.now(),
              baseQuotePills: countNativeQuotePills(doc),
              baseSidePills: countSideQuestionPills(doc),
              baseSideOpen: isSideQuestionOpen(doc),
            };
            startAutoCancelDomWatch();
          } else {
            stopAutoCancelDomWatch();
            lastAutoCreated = null;
          }
          // Surface the matching 26×26px top-right × delete badge right on the freshly highlighted region!
          const freshEntry =
            allResolvedEntries.find(
              (e) => e.annotation.id === res.annotation.id && e.conversationId === targetCid && (!targetConvEl || e.convEl === targetConvEl)
            ) || allResolvedEntries.find((e) => e.annotation.id === res.annotation.id);
          const freshRect = freshEntry ? pickLastLineRect(freshEntry.range) : saved.rect;
          if (freshEntry && freshRect) {
            setHoverFocus(res.annotation, freshRect, {
              autoExpireMs: 4800,
              conversationId: targetCid,
              convEl: targetConvEl,
            });
          }
          const L = tr();
          showToast(L.toastMarked(brushLabel(useStyle), colorLabel(color)), {
            undoLabel: L.undo,
            onUndo: async () => {
              stopAutoCancelDomWatch();
              lastAutoCreated = null;
              clearHoverFocus();
              const del = await rpc.call('delete', { conversationId: targetCid, annotationId: res.annotation.id });
              setAnnotationsForConv(targetCid, del.state.annotations);
              reanchorAll(true);
              renderFab();
              await refreshOpenViews();
            },
          });
        } else {
          stopAutoCancelDomWatch();
          lastAutoCreated = null;
          const L = tr();
          showToast(commentText ? L.toastMarkedCmt(colorLabel(color)) : L.toastMarkedSimple(colorLabel(color)));
        }
        return res.annotation;
      } catch (err) {
        showToast(tr().toastSaveFail(err?.message || err));
        return null;
      }
    }

    function hideToast() {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      if (toastEl) {
        toastEl.remove();
        toastEl = null;
      }
    }

    function stopAutoCancelDomWatch() {
      if (autoCancelObserver) {
        autoCancelObserver.disconnect();
        autoCancelObserver = null;
      }
      if (autoCancelWatchTimer) {
        clearTimeout(autoCancelWatchTimer);
        autoCancelWatchTimer = null;
      }
      if (autoCancelCheckTimer) {
        clearTimeout(autoCancelCheckTimer);
        autoCancelCheckTimer = null;
      }
    }

    function checkDomForNativeQuoteOrSide() {
      if (destroyed || !lastAutoCreated) return;
      if (Date.now() < suppressNativeQuoteObserverUntil) return;
      const recent = lastAutoCreated;
      if (!isConvMounted(recent.conversationId) || Date.now() - recent.ts > 20000) {
        stopAutoCancelDomWatch();
        lastAutoCreated = null;
        return;
      }

      // Layer 2a: Native Quote ⌘L inserted a new quote-scope-pill in composer!
      if (!settings.syncNativeQuote && countNativeQuotePills(doc) > recent.baseQuotePills) {
        cancelRecentAutoHighlight('dom-quote-pill');
        return;
      }

      // Layer 2b: Native Side Question ⌘E opened the side panel or inserted a side-question quote pill!
      const sidePillsNow = countSideQuestionPills(doc);
      const sideOpenNow = isSideQuestionOpen(doc);
      if (sidePillsNow > recent.baseSidePills || (!recent.baseSideOpen && sideOpenNow)) {
        cancelRecentAutoHighlight('dom-side-question');
        return;
      }

      // Layer 2c: Side Question panel was already open and its composer received the quoted snippet!
      if (sideOpenNow && recent.exact && recent.exact.length >= 6) {
        const sqEd = doc.querySelector(
          '[data-testid="side-question-tab-composer"] [contenteditable="true"], [data-testid="side-question-panel"] [contenteditable="true"]'
        );
        const sqText = String(sqEd?.textContent || '');
        if (sqText && sqText.includes(recent.exact.slice(0, Math.min(20, recent.exact.length)))) {
          cancelRecentAutoHighlight('dom-side-question-text');
        }
      }
    }

    function startAutoCancelDomWatch() {
      stopAutoCancelDomWatch();
      if (typeof MutationObserver !== 'function' || !doc.body) return;
      autoCancelObserver = new MutationObserver((mutations) => {
        if (!lastAutoCreated) {
          stopAutoCancelDomWatch();
          return;
        }
        let external = false;
        for (let i = 0; i < mutations.length; i++) {
          if (!isInsideOwnUi(mutations[i].target)) {
            external = true;
            break;
          }
        }
        if (!external) return;
        if (autoCancelCheckTimer) clearTimeout(autoCancelCheckTimer);
        autoCancelCheckTimer = setTimeout(() => {
          autoCancelCheckTimer = null;
          checkDomForNativeQuoteOrSide();
        }, 45);
      });
      autoCancelObserver.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-testid', 'style', 'class'] });
      autoCancelWatchTimer = setTimeout(() => {
        stopAutoCancelDomWatch();
      }, 20500);
    }

    // Silently cancel a freshly auto-created highlight when user actually clicked native Quote ⌘L or Side Question ⌘E
    async function cancelRecentAutoHighlight(reason = 'native-action') {
      if (destroyed) return;
      const recent = lastAutoCreated;
      if (!recent || !isConvMounted(recent.conversationId)) return;
      if (Date.now() - recent.ts > 20000) {
        stopAutoCancelDomWatch();
        lastAutoCreated = null;
        return;
      }
      const targetCid = recent.conversationId;
      const live = getAnnotationsForConv(targetCid).find((a) => a.id === recent.id);
      stopAutoCancelDomWatch();
      lastAutoCreated = null;
      // Never cancel if user already attached comments to it
      if (!live || (live.comments && live.comments.length > 0)) return;
      lastCancelReason = reason;
      try {
        clearHoverFocus();
        hideToast();
        const del = await rpc.call('delete', { conversationId: targetCid, annotationId: live.id });
        setAnnotationsForConv(targetCid, del.state.annotations);
        reanchorAll(true);
        renderFab();
        await refreshOpenViews();
      } catch {}
    }

    function scheduleCancelAutoForNativeAction(actionKind, snap, targetCid = '', targetConvEl = null) {
      if (selectionTimer) {
        clearTimeout(selectionTimer);
        selectionTimer = null;
      }
      const shouldCancelAuto = actionKind === 'side' || !settings.syncNativeQuote;
      if (shouldCancelAuto) {
        cancelInFlightAuto = true;
        setTimeout(() => {
          cancelInFlightAuto = false;
        }, 400);
      }
      // Defer 120ms so Antigravity's native Quote / Side Question click runs 100% untouched first!
      setTimeout(() => {
        closeToolbar();
        if (shouldCancelAuto) {
          cancelRecentAutoHighlight(`button-${actionKind}`);
        } else if (actionKind === 'quote' && snap) {
          handleNativeQuoteMirror(snap, targetCid || currentConvId, targetConvEl);
        }
      }, 120);
    }

    async function handleNativeQuoteMirror(anchorSnapshot, targetConvId = currentConvId, targetConvEl = null) {
      const cid = targetConvId || currentConvId;
      if (!settings.syncNativeQuote || !anchorSnapshot || !cid) return;
      const mirrorKey = `${cid}:${anchorSnapshot.exact}:${anchorSnapshot.textOffset ?? -1}`;
      if (pendingMirrorKeys.has(mirrorKey)) return;
      const dup = getAnnotationsForConv(cid).find(
        (a) =>
          a.anchor?.exact === anchorSnapshot.exact &&
          Math.abs((a.anchor?.textOffset ?? -1) - (anchorSnapshot.textOffset ?? -1)) <= 4
      );
      if (dup) return;
      pendingMirrorKeys.add(mirrorKey);
      const convRoot = targetConvEl || findPaneForConvId(cid)?.convEl || getConversationRoot();
      const proj = getProjectMetaForRoot(convRoot);
      try {
        const res = await rpc.call('create', {
          conversationId: cid,
          conversationTitle: getConversationTitleForRoot(convRoot, cid),
          projectId: proj.projectId,
          projectName: proj.projectName,
          color: 'cobalt',
          style: settings.defaultStyle,
          anchor: anchorSnapshot,
          comment: '',
          source: 'quote',
        });
        if (res?.annotation?.id) setCachedStyle(res.annotation.id, settings.defaultStyle);
        setAnnotationsForConv(cid, res.state.annotations);
        reanchorAll(true);
        renderFab();
        await refreshOpenViews();
      } catch {
      } finally {
        pendingMirrorKeys.delete(mirrorKey);
      }
    }

    async function deleteWithUndo(ann, targetConvId = currentConvId) {
      const cid = targetConvId || ann.conversationId || currentConvId;
      const res = await rpc.call('delete', { conversationId: cid, annotationId: ann.id });
      const deletedCopy = res.deleted || ann;
      if (isConvMounted(cid)) {
        setAnnotationsForConv(cid, res.state.annotations);
        closePopover();
        reanchorAll(true);
        renderFab();
      }
      await refreshOpenViews();
      const L = tr();
      showToast(L.toastDeleted, {
        undoLabel: L.undo,
        onUndo: async () => {
          const pane = findPaneForConvId(cid);
          const restored = await rpc.call('restore', {
            conversationId: cid,
            conversationTitle: ann.conversationTitle || (pane ? getConversationTitleForRoot(pane.convEl, cid) : ''),
            projectId: ann.projectId && ann.projectId !== '__unassigned__' ? ann.projectId : '',
            projectName: ann.projectName || '',
            annotations: [deletedCopy],
          });
          if (isConvMounted(cid)) {
            setAnnotationsForConv(cid, restored.state.annotations);
            reanchorAll(true);
            renderFab();
          }
          await refreshOpenViews();
          showToast(tr().toastRestored);
        },
      });
    }

    function getClearScopeInfo() {
      const L = tr();
      if (activeScope === 'conv') {
        const hlCount = annotations.filter((a) => (a.comments?.length || 0) === 0).length;
        const cmtCount = annotations.filter((a) => (a.comments?.length || 0) > 0).length;
        return {
          scopeHeader: L.clearScopeConv,
          scopeName: L.scopeNameConv,
          hlCount,
          cmtCount,
          rpcParams: { scope: 'conv', conversationId: currentConvId },
        };
      }

      let hlCount = 0;
      let cmtCount = 0;
      const targetPid =
        activeScope === 'project' ? selectedProjectId || currentProjectId || '__unassigned__' : selectedProjectId || '';

      for (const p of projectsTree.projects || []) {
        if (activeScope === 'project' && p.projectId !== targetPid) continue;
        if (activeScope === 'all' && targetPid && p.projectId !== targetPid) continue;
        for (const c of p.conversations || []) {
          if (selectedConversationId) {
            if (c.conversationId !== selectedConversationId) continue;
          } else if (c.convArchived) {
            continue;
          }
          const cmt = Number(c.commentedAnnotationCount || 0);
          const hl =
            typeof c.highlightOnlyCount === 'number'
              ? c.highlightOnlyCount
              : Math.max(0, Number(c.annotationCount || 0) - cmt);
          hlCount += hl;
          cmtCount += cmt;
        }
      }

      if (selectedConversationId) {
        return {
          scopeHeader: L.clearScopeFilteredConv,
          scopeName: L.scopeNameFilteredConv,
          hlCount,
          cmtCount,
          rpcParams: { scope: activeScope, conversationId: selectedConversationId },
        };
      }
      if (activeScope === 'project') {
        return {
          scopeHeader: L.clearScopeProject,
          scopeName: L.scopeNameProject,
          hlCount,
          cmtCount,
          rpcParams: { scope: 'project', projectId: targetPid },
        };
      }
      if (targetPid) {
        return {
          scopeHeader: L.clearScopeFilteredProj,
          scopeName: L.scopeNameFilteredProj,
          hlCount,
          cmtCount,
          rpcParams: { scope: 'all', projectId: targetPid },
        };
      }
      return {
        scopeHeader: L.clearScopeAll,
        scopeName: L.scopeNameAll,
        hlCount,
        cmtCount,
        rpcParams: { scope: 'all' },
      };
    }

    async function clearScopeWithUndo(kind) {
      const cleanKind = kind === 'comments' ? 'comments' : 'highlights';
      const info = getClearScopeInfo();
      clearMenuOpen = false;
      updateClearMenuDom();

      const res = await rpc.call('clearByScope', { ...info.rpcParams, kind: cleanKind });
      if (!res || !res.clearedCount) return;

      for (const st of res.updatedStates || []) {
        if (st?.conversationId) {
          setAnnotationsForConv(st.conversationId, st.annotations || [], st);
        }
      }
      closePopover();
      clearHoverFocus();
      reanchorAll(true);
      renderFab();
      await refreshOpenViews();

      const snapshots = Array.isArray(res.snapshots) ? res.snapshots : [];
      const L = tr();
      const msg =
        cleanKind === 'comments'
          ? L.toastClearedComments(info.scopeName, res.clearedCount, res.affectedConversations || 1)
          : L.toastClearedHighlights(info.scopeName, res.clearedCount, res.affectedConversations || 1);

      showToast(msg, {
        durationMs: 8000,
        undoLabel: L.undo,
        onUndo: async () => {
          if (snapshots.length === 0) return;
          const payloadSize = JSON.stringify(snapshots).length;
          if (payloadSize <= 180_000) {
            const restored = await rpc.call('restoreBatch', { snapshots });
            for (const st of restored?.updatedStates || []) {
              if (st?.conversationId) setAnnotationsForConv(st.conversationId, st.annotations || [], st);
            }
          } else {
            // Chunked fallback for very large multi-conversation undo payloads
            for (const snap of snapshots) {
              const r = await rpc.call('restore', {
                conversationId: snap.conversationId,
                conversationTitle: snap.conversationTitle || '',
                projectId: snap.projectId || '',
                projectName: snap.projectName || '',
                archived: snap.archived,
                hostStatus: snap.hostStatus,
                annotations: snap.annotations || [],
              });
              if (r?.state) setAnnotationsForConv(snap.conversationId, r.state.annotations || [], r.state);
            }
          }
          reanchorAll(true);
          renderFab();
          await refreshOpenViews();
          showToast(tr().toastRestoredN(res.clearedCount));
        },
      });
    }

    function updateClearMenuDom() {
      const s = drawerSlots;
      if (!s || !s.clearMenuBtn || !s.clearMenu) return;
      const L = tr();
      const info = getClearScopeInfo();
      const total = info.hlCount + info.cmtCount;
      s.clearMenuBtnLabel.textContent = L.clearMenuBtn;
      s.clearMenuBtn.title = L.clearMenuTitle;
      s.clearMenuBtn.disabled = total === 0;
      if (total === 0) clearMenuOpen = false;
      const menuVisible = Boolean(clearMenuOpen && drawerOpen && !drawerSettingsOpen);
      s.clearMenuBtn.setAttribute('aria-expanded', menuVisible ? 'true' : 'false');
      s.clearMenu.style.display = menuVisible ? 'flex' : 'none';
      // Antigravity's sidebar drag-to-split engine (Xee) aborts whenever document.querySelector('[role="menu"]')
      // matches ANY element (even display:none), so only attach role="menu" while actually visible!
      if (menuVisible) s.clearMenu.setAttribute('role', 'menu');
      else s.clearMenu.removeAttribute('role');
      s.clearMenuScope.textContent = info.scopeHeader;
      s.clearHlTitle.textContent = L.clearHighlightsTitle;
      s.clearHlDesc.textContent = L.clearHighlightsDesc;
      s.clearHlCnt.textContent = String(info.hlCount);
      s.clearHlItem.disabled = info.hlCount === 0;
      s.clearCmtTitle.textContent = L.clearCommentsTitle;
      s.clearCmtDesc.textContent = L.clearCommentsDesc;
      s.clearCmtCnt.textContent = String(info.cmtCount);
      s.clearCmtItem.disabled = info.cmtCount === 0;
    }

    async function clearResolvedWithUndo() {
      const cid = currentConvId;
      const res = await rpc.call('clearResolved', { conversationId: cid });
      if (!res.clearedCount) return;
      const deletedList = res.deleted || [];
      setAnnotationsForConv(cid, res.state.annotations);
      reanchorAll(true);
      renderFab();
      await refreshOpenViews();
      const activeConvEl = getActivePane()?.convEl || getConversationRoot();
      const proj = getProjectMetaForRoot(activeConvEl);
      const L = tr();
      showToast(L.toastCleared(res.clearedCount), {
        undoLabel: L.undo,
        onUndo: async () => {
          const restored = await rpc.call('restore', {
            conversationId: cid,
            conversationTitle: getConversationTitleForRoot(activeConvEl, cid),
            projectId: proj.projectId,
            projectName: proj.projectName,
            annotations: deletedList,
          });
          if (isConvMounted(cid)) {
            setAnnotationsForConv(cid, restored.state.annotations);
            reanchorAll(true);
            renderFab();
          }
          await refreshOpenViews();
          showToast(tr().toastRestoredN(deletedList.length));
        },
      });
    }

    async function applyDefaultStyleToAllInConv() {
      if (!currentConvId || annotations.length === 0) {
        showToast(tr().toastNoSwitch);
        return;
      }
      const targetStyle = settings.defaultStyle;
      for (const a of annotations) {
        if (a?.id) styleCache[a.id] = targetStyle;
      }
      saveStyleCache(styleCache);
      try {
        const res = await rpc.call('applyStyleAll', { conversationId: currentConvId, style: targetStyle });
        setAnnotationsForConv(currentConvId, res.state.annotations);
      } catch {
        // Fallback for older daemon before restart: update locally & best-effort RPC
        for (const a of annotations) {
          a.style = targetStyle;
          const r = await rpc.call('update', { conversationId: currentConvId, annotationId: a.id, style: targetStyle }).catch(() => null);
          if (r?.state) setAnnotationsForConv(currentConvId, r.state.annotations);
        }
      }
      reanchorAll(false);
      applyHighlights();
      renderOverlaysNow();
      await refreshOpenViews();
      showToast(tr().toastAppliedAll(brushLabel(targetStyle)));
    }

    function buildBrushDropdown(currentStyle, { onPickCurrent, onPickDefault, getColor } = {}) {
      let menuEl = null;
      const L = tr();
      const wrap = el('div', { class: 'ag-ann-brush-wrap' });
      const trigger = el('button', {
        type: 'button',
        class: 'ag-ann-brush-trigger',
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
        title: L.brushTip,
      });
      const lbl = el('span', null, brushLabel(currentStyle));
      trigger.appendChild(lbl);
      trigger.appendChild(svgIcon('caretDown', 11));
      wrap.appendChild(trigger);

      const closeMenu = () => {
        if (menuEl) {
          menuEl.remove();
          menuEl = null;
        }
        trigger.setAttribute('aria-expanded', 'false');
      };

      trigger.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (menuEl) {
          closeMenu();
          return;
        }
        const M = tr();
        const previewColor = (typeof getColor === 'function' ? getColor() : '') || settings.defaultColor || 'amber';
        const menu = el('div', { class: 'ag-ann-brush-menu', role: 'menu' });

        if (typeof onPickCurrent === 'function') {
          menu.appendChild(el('div', { class: 'ag-ann-menu-sec' }, M.brushSecCurrent));
          for (const b of BRUSH_STYLES) {
            const row = el('button', {
              type: 'button',
              class: 'ag-ann-menu-row',
              role: 'menuitemradio',
              'data-active': b.id === currentStyle ? '1' : '0',
            });
            row.appendChild(el('span', { class: 'ag-ann-menu-preview', 'data-style': b.id, 'data-color': previewColor }, brushLabel(b.id)));
            if (b.id === currentStyle) row.appendChild(svgIcon('check', 12));
            row.addEventListener('click', (e) => {
              e.stopPropagation();
              closeMenu();
              onPickCurrent(b.id);
            });
            menu.appendChild(row);
          }
          menu.appendChild(el('div', { class: 'ag-ann-menu-sep' }));
        }

        menu.appendChild(el('div', { class: 'ag-ann-menu-sec' }, M.brushSecDefault));
        for (const b of BRUSH_STYLES) {
          const row = el('button', {
            type: 'button',
            class: 'ag-ann-menu-row',
            role: 'menuitemradio',
            'data-active': b.id === settings.defaultStyle ? '1' : '0',
          });
          row.appendChild(el('span', { class: 'ag-ann-menu-preview', 'data-style': b.id, 'data-color': settings.defaultColor || 'amber' }, brushLabel(b.id)));
          if (b.id === settings.defaultStyle) row.appendChild(svgIcon('check', 12));
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            closeMenu();
            updateSettings({ defaultStyle: b.id });
            onPickDefault?.(b.id);
            showToast(tr().toastBrushDefault(brushLabel(b.id)));
          });
          menu.appendChild(row);
        }

        menu.appendChild(el('div', { class: 'ag-ann-menu-sep' }));
        const autoRow = el('button', {
          type: 'button',
          class: 'ag-ann-menu-row',
          role: 'menuitemcheckbox',
          'aria-checked': settings.autoHighlight ? 'true' : 'false',
        });
        autoRow.appendChild(el('span', null, M.brushInstantToggle));
        const track = el('span', { class: 'ag-ann-switch-track', 'data-on': settings.autoHighlight ? '1' : '0' });
        track.appendChild(el('span', { class: 'ag-ann-switch-thumb' }));
        autoRow.appendChild(track);
        autoRow.addEventListener('click', (e) => {
          e.stopPropagation();
          closeMenu();
          updateSettings({ autoHighlight: !settings.autoHighlight });
          showToast(settings.autoHighlight ? tr().toastModeInstant : tr().toastModeClick);
        });
        menu.appendChild(autoRow);

        wrap.appendChild(menu);
        menuEl = menu;
        trigger.setAttribute('aria-expanded', 'true');
      });

      return { wrap, trigger, closeMenu, setLabel: (st) => (lbl.textContent = brushLabel(st)) };
    }

    function openNewCommentPopover(saved) {
      clearHoverFocus();
      closePopover();
      setPreviewHighlight(saved.range);
      const L = tr();
      let chosenColor = settings.defaultColor;
      let chosenStyle = settings.defaultStyle;

      const pop = el('div', { class: 'ag-ann-popover ag-ann-glass ag-ann-enter', role: 'dialog', 'aria-label': L.popNewAria });
      const head = el('div', { class: 'ag-ann-pop-header' });
      const left = el('div', { class: 'ag-ann-pop-left' });
      const swatches = el('div', { class: 'ag-ann-swatches' });
      const quoteEl = el('div', { class: 'ag-ann-pop-quote', 'data-color': chosenColor }, saved.anchor.exact);

      const swatchBtns = COLORS.map((c) => {
        const b = el('button', {
          type: 'button',
          class: 'ag-ann-swatch',
          'data-color': c.id,
          'data-active': c.id === chosenColor ? '1' : '0',
          title: colorLabel(c.id),
        });
        b.addEventListener('click', () => {
          chosenColor = c.id;
          swatchBtns.forEach((x) => x.setAttribute('data-active', x.getAttribute('data-color') === chosenColor ? '1' : '0'));
          quoteEl.setAttribute('data-color', chosenColor);
        });
        swatches.appendChild(b);
        return b;
      });
      left.appendChild(swatches);

      const brushDd = buildBrushDropdown(chosenStyle, {
        getColor: () => chosenColor,
        onPickCurrent: (st) => {
          chosenStyle = st;
          brushDd.setLabel(st);
        },
        onPickDefault: (st) => {
          chosenStyle = st;
          brushDd.setLabel(st);
        },
      });
      left.appendChild(brushDd.wrap);
      head.appendChild(left);

      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.close });
      closeBtn.appendChild(svgIcon('close', 14));
      closeBtn.addEventListener('click', closePopover);
      head.appendChild(closeBtn);
      pop.appendChild(head);
      pop.appendChild(quoteEl);

      const form = el('div', { class: 'ag-ann-pop-form' });
      const ta = el('textarea', { class: 'ag-ann-textarea', placeholder: L.popNewPh });
      const foot = el('div', { class: 'ag-ann-form-footer' });
      foot.appendChild(el('span', { class: 'ag-ann-hint' }, L.popHintNew));

      const btns = el('div', { class: 'ag-ann-form-btns' });
      const saveOnlyBtn = el('button', { type: 'button', class: 'ag-ann-btn' }, L.btnSave);
      const saveQuoteBtn = el('button', {
        type: 'button',
        class: 'ag-ann-btn ag-ann-btn-primary',
        title: L.btnSaveQuoteTitle,
      });
      saveQuoteBtn.appendChild(svgIcon('send', 12));
      saveQuoteBtn.appendChild(el('span', null, L.btnSaveQuote));

      const submit = async (quoteToComposer) => {
        const body = ta.value.trim();
        pendingSelection = saved;
        closePopover();
        await createFromPending(chosenColor, body, { quoteToComposer, style: chosenStyle });
      };
      saveOnlyBtn.addEventListener('click', () => submit(false));
      saveQuoteBtn.addEventListener('click', () => submit(true));
      ta.addEventListener('keydown', (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
          ev.preventDefault();
          submit(Boolean(ev.shiftKey));
        }
      });

      btns.appendChild(saveOnlyBtn);
      btns.appendChild(saveQuoteBtn);
      foot.appendChild(btns);
      form.appendChild(ta);
      form.appendChild(foot);
      pop.appendChild(form);

      portalEl.appendChild(pop);
      popoverEl = pop;
      pop.addEventListener('click', () => brushDd.closeMenu());
      const pos = clampPosition(saved.rect.left, saved.rect.bottom + 10, pop.offsetWidth || 356, pop.offsetHeight || 226);
      pop.style.left = `${pos.left}px`;
      pop.style.top = `${pos.top}px`;
      try {
        win.getSelection?.()?.removeAllRanges?.();
      } catch {}
      ta.focus();
    }

    function openExistingPopover(ann, anchorRect, opts = {}) {
      clearHoverFocus();
      closeToolbar();
      const wasOpen = Boolean(popoverEl);
      closePopover();
      const L = tr();
      const targetCid = opts.conversationId || ann.conversationId || currentConvId;
      const targetConvEl = opts.convEl || findPaneForConvId(targetCid)?.convEl || getActivePane()?.convEl || null;
      const popOpts = { conversationId: targetCid, convEl: targetConvEl };
      const liveAnn = getAnnotationsForConv(targetCid).find((a) => a.id === ann.id) || ann;
      const curStyle = effectiveStyle(liveAnn);

      const pop = el('div', {
        class: `ag-ann-popover ag-ann-glass${wasOpen ? '' : ' ag-ann-enter'}`,
        role: 'dialog',
        'aria-label': L.popEditAria,
      });
      const head = el('div', { class: 'ag-ann-pop-header' });
      const left = el('div', { class: 'ag-ann-pop-left' });
      const swatches = el('div', { class: 'ag-ann-swatches' });
      for (const c of COLORS) {
        const b = el('button', {
          type: 'button',
          class: 'ag-ann-swatch',
          'data-color': c.id,
          'data-active': liveAnn.color === c.id ? '1' : '0',
          title: L.colorTip(colorLabel(c.id)),
        });
        b.addEventListener('click', async () => {
          const res = await rpc.call('update', { conversationId: targetCid, annotationId: liveAnn.id, color: c.id });
          setAnnotationsForConv(targetCid, res.state.annotations);
          reanchorAll(false);
          applyHighlights();
          scheduleOverlays();
          await refreshOpenViews();
          openExistingPopover(res.annotation, anchorRect, popOpts);
        });
        swatches.appendChild(b);
      }
      left.appendChild(swatches);

      // Brush dropdown (▾) right inside the Popover header!
      const brushDd = buildBrushDropdown(curStyle, {
        getColor: () => liveAnn.color,
        onPickCurrent: async (st) => {
          setCachedStyle(liveAnn.id, st);
          const res = await rpc.call('update', { conversationId: targetCid, annotationId: liveAnn.id, style: st });
          setAnnotationsForConv(targetCid, res.state.annotations);
          reanchorAll(false);
          applyHighlights();
          renderOverlaysNow();
          await refreshOpenViews();
          openExistingPopover(res.annotation, anchorRect, popOpts);
        },
        onPickDefault: () => {
          openExistingPopover(liveAnn, anchorRect, popOpts);
        },
      });
      left.appendChild(brushDd.wrap);
      head.appendChild(left);

      const acts = el('div', { class: 'ag-ann-pop-actions' });
      const resolveBtn = el('button', {
        type: 'button',
        class: 'ag-ann-icon-btn',
        'data-active': liveAnn.resolved ? '1' : '0',
        title: liveAnn.resolved ? L.reopen : L.markDone,
      });
      resolveBtn.appendChild(svgIcon('check', 14));
      resolveBtn.addEventListener('click', async () => {
        const res = await rpc.call('update', {
          conversationId: targetCid,
          annotationId: liveAnn.id,
          resolved: !liveAnn.resolved,
        });
        setAnnotationsForConv(targetCid, res.state.annotations);
        renderMarginBadges();
        await refreshOpenViews();
        openExistingPopover(res.annotation, anchorRect, popOpts);
      });
      acts.appendChild(resolveBtn);

      const sendBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.quoteToAgent });
      sendBtn.appendChild(svgIcon('send', 13));
      sendBtn.addEventListener('click', () => {
        sendSingleToAgent(liveAnn, { convEl: targetConvEl });
        closePopover();
      });
      acts.appendChild(sendBtn);

      const pinPopBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn ag-ann-pop-pin', title: L.pinToDesktop });
      pinPopBtn.appendChild(svgIcon('pin', 13));
      let popPinFired = false;
      const runPopPin = async () => {
        if (popPinFired) return;
        popPinFired = true;
        quickActionGuardUntil = Date.now() + 450;
        const entry =
          findPaneForConvId(targetCid)?.resolvedEntries?.find((e) => e.annotation.id === liveAnn.id) ||
          allResolvedEntries.find((e) => e.annotation.id === liveAnn.id);
        const cmtText = (liveAnn.comments || []).map((c) => c.body).filter(Boolean).join('\n');
        await pinRangeToDesktop({
          range: entry?.range || null,
          convEl: entry?.convEl || targetConvEl,
          exact: liveAnn.anchor?.exact || '',
          color: liveAnn.color,
          comment: cmtText,
        });
      };
      popPinAction = runPopPin;
      pinPopBtn.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        runPopPin();
      });
      pinPopBtn.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      pinPopBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        runPopPin();
      });
      acts.appendChild(pinPopBtn);

      const cpBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.copyText });
      cpBtn.appendChild(svgIcon('copy', 13));
      cpBtn.addEventListener('click', () => {
        copyToClipboard(liveAnn.anchor?.exact || '').then(() => showToast(tr().toastCopiedQuote));
      });
      acts.appendChild(cpBtn);

      const delBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', 'data-danger': '1', title: L.deleteUndoable });
      delBtn.appendChild(svgIcon('trash', 13));
      delBtn.addEventListener('click', () => deleteWithUndo(liveAnn, targetCid));
      acts.appendChild(delBtn);

      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.close });
      closeBtn.appendChild(svgIcon('close', 14));
      closeBtn.addEventListener('click', closePopover);
      acts.appendChild(closeBtn);

      head.appendChild(acts);
      pop.appendChild(head);
      const popSessionName = getSessionNameForAnnotation(liveAnn, targetCid, targetConvEl);
      const popTurnIdx = liveAnn.anchor?.turnIndex;
      if (popSessionName || (Number.isInteger(popTurnIdx) && popTurnIdx >= 0)) {
        const secHint = liveAnn.anchor?.sectionTitle ? ` · ${liveAnn.anchor.sectionTitle}` : '';
        const turnHint = Number.isInteger(popTurnIdx) && popTurnIdx >= 0 ? ` · ${L.turnTip(popTurnIdx + 1)}` : '';
        const sessBar = el('div', {
          class: 'ag-ann-pop-session',
          title: `${popSessionName}${turnHint}${secHint}`,
        });
        sessBar.appendChild(svgIcon('session', 11));
        sessBar.appendChild(el('span', { class: 'ag-ann-card-session-name' }, popSessionName || ''));
        if (Number.isInteger(popTurnIdx) && popTurnIdx >= 0) {
          sessBar.appendChild(el('span', { class: 'ag-ann-turn-pill', title: L.turnTip(popTurnIdx + 1) }, L.turnTag(popTurnIdx + 1)));
        }
        pop.appendChild(sessBar);
      }
      pop.appendChild(el('div', { class: 'ag-ann-pop-quote', 'data-color': liveAnn.color }, liveAnn.anchor.exact));

      if (liveAnn.comments && liveAnn.comments.length > 0) {
        const listEl = el('div', { class: 'ag-ann-comments-list' });
        for (const cmt of liveAnn.comments) {
          const item = el('div', { class: 'ag-ann-comment-item' });
          const meta = el('div', { class: 'ag-ann-comment-meta' });
          const who = cmt.author === 'agent' ? 'Agent · ' : '';
          meta.appendChild(el('span', null, `${who}${fmtTime(cmt.createdAt)}`));
          const ops = el('div', { class: 'ag-ann-comment-ops' });
          const bodyEl = el('div', null, cmt.body);
          if (cmt.author !== 'agent') {
            const editCmt = el('button', { type: 'button', class: 'ag-ann-link-btn' }, L.btnEdit);
            editCmt.addEventListener('click', () => {
              bodyEl.textContent = '';
              const editTa = el('textarea', { class: 'ag-ann-textarea' });
              editTa.value = cmt.body;
              editTa.style.minHeight = '48px';
              const saveRow = el('div', { class: 'ag-ann-form-footer' });
              saveRow.style.marginTop = '6px';
              const cancelBtn = el('button', { type: 'button', class: 'ag-ann-btn' }, L.btnCancel);
              cancelBtn.addEventListener('click', () => openExistingPopover(liveAnn, anchorRect, popOpts));
              const okBtn = el('button', { type: 'button', class: 'ag-ann-btn ag-ann-btn-primary' }, L.btnSave);
              const commitEdit = async () => {
                const nextBody = editTa.value.trim();
                if (!nextBody) return;
                const res = await rpc.call('updateComment', {
                  conversationId: targetCid,
                  annotationId: liveAnn.id,
                  commentId: cmt.id,
                  body: nextBody,
                });
                setAnnotationsForConv(targetCid, res.state.annotations);
                await refreshOpenViews();
                openExistingPopover(res.annotation, anchorRect, popOpts);
              };
              okBtn.addEventListener('click', commitEdit);
              editTa.addEventListener('keydown', (ev) => {
                if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
                  ev.preventDefault();
                  commitEdit();
                }
              });
              saveRow.appendChild(cancelBtn);
              saveRow.appendChild(okBtn);
              bodyEl.appendChild(editTa);
              bodyEl.appendChild(saveRow);
              editTa.focus();
            });
            ops.appendChild(editCmt);
          }
          const delCmt = el('button', { type: 'button', class: 'ag-ann-link-btn', 'data-danger': '1' }, L.btnDelete);
          delCmt.addEventListener('click', async () => {
            const res = await rpc.call('deleteComment', {
              conversationId: targetCid,
              annotationId: liveAnn.id,
              commentId: cmt.id,
            });
            setAnnotationsForConv(targetCid, res.state.annotations);
            renderMarginBadges();
            await refreshOpenViews();
            openExistingPopover(res.annotation, anchorRect, popOpts);
          });
          ops.appendChild(delCmt);
          meta.appendChild(ops);
          item.appendChild(meta);
          item.appendChild(bodyEl);
          listEl.appendChild(item);
        }
        pop.appendChild(listEl);
      }

      const form = el('div', { class: 'ag-ann-pop-form' });
      const ta = el('textarea', {
        class: 'ag-ann-textarea',
        placeholder: liveAnn.comments?.length ? L.popReplyPh : L.popAddFirstPh,
      });
      const foot = el('div', { class: 'ag-ann-form-footer' });
      foot.appendChild(el('span', { class: 'ag-ann-hint' }, L.popHintReply));
      const addBtn = el('button', { type: 'button', class: 'ag-ann-btn ag-ann-btn-primary' }, L.btnAdd);

      const submitReply = async () => {
        const body = ta.value.trim();
        if (!body) return;
        const res = await rpc.call('addComment', {
          conversationId: targetCid,
          annotationId: liveAnn.id,
          body,
        });
        setAnnotationsForConv(targetCid, res.state.annotations);
        renderMarginBadges();
        await refreshOpenViews();
        openExistingPopover(res.annotation, anchorRect, popOpts);
      };
      addBtn.addEventListener('click', submitReply);
      ta.addEventListener('keydown', (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
          ev.preventDefault();
          submitReply();
        }
      });

      foot.appendChild(addBtn);
      form.appendChild(ta);
      form.appendChild(foot);
      pop.appendChild(form);

      portalEl.appendChild(pop);
      popoverEl = pop;
      pop.addEventListener('click', () => brushDd.closeMenu());
      const rect = anchorRect || { left: win.innerWidth / 2 - 175, bottom: 140 };
      const pos = clampPosition(rect.left, rect.bottom + 10, pop.offsetWidth || 356, pop.offsetHeight || 280);
      pop.style.left = `${pos.left}px`;
      pop.style.top = `${pos.top}px`;
      if (opts.focusInput) ta.focus();
    }

    function buildQuoteItem(ann, extraConvTitle = '') {
      const label = colorLabel(ann.color);
      const isCode = ann.anchor?.contextType === 'code';
      const rawExact = String(ann.anchor?.exact || '').trim();
      const quote = isCode ? `\`\`\`${ann.anchor.codeLang || ''}\n${rawExact}\n\`\`\`` : rawExact;
      const userComments = (ann.comments || [])
        .map((c) => (c.author === 'agent' ? `${tr().agentPrefix}${c.body}` : c.body))
        .filter(Boolean);
      return {
        rawQuote: rawExact,
        quote,
        isCode,
        tag: extraConvTitle ? `${label} · ${extraConvTitle}` : label,
        fromConvTitle: extraConvTitle || '',
        comment: userComments.join(langCode() === 'en' ? '; ' : '；'),
      };
    }

    function sendSingleToAgent(ann, opts = {}) {
      const L = tr();
      const item = buildQuoteItem(ann, opts.fromConvTitle || '');
      const isEn = langCode() === 'en';
      const fallbackLines = [
        item.isCode
          ? isEn
            ? `Regarding **[${item.tag}]** code:\n${item.quote}`
            : `针对标记 **[${item.tag}]** 的代码片段：\n${item.quote}`
          : isEn
            ? `Regarding **[${item.tag}]**: "${item.quote.replace(/\n+/g, ' ')}"`
            : `针对标记 **[${item.tag}]** 的原文：「${item.quote.replace(/\n+/g, ' ')}」`,
      ];
      if (ann.comments?.length) {
        for (const c of ann.comments) fallbackLines.push(isEn ? `- Note: ${c.body}` : `- 评论：${c.body}`);
      }
      const fallbackText = fallbackLines.join('\n');
      suppressNativeQuoteObserverUntil = Date.now() + 650;
      const targetConvEl = opts.convEl || getActivePane()?.convEl || null;
      const res = insertQuoteItemsIntoComposer([item], fallbackText, targetConvEl);
      if (res.ok) {
        if (res.mode === 'native-quote') {
          showToast(opts.savedToo ? L.toastQuoteSaved : L.toastQuoteInserted);
        } else {
          showToast(opts.savedToo ? L.toastPlainSaved : L.toastPlainInserted);
        }
      } else {
        copyToClipboard(fallbackText).then(() => showToast(tr().toastCopiedClip));
      }
    }

    async function sendVisibleListToAgent(list) {
      const L = tr();
      if (!list || list.length === 0) {
        showToast(L.toastNothingSend);
        return;
      }
      const items = list.map((a) =>
        buildQuoteItem(a, a.conversationId && a.conversationId !== currentConvId ? a.conversationTitle || '' : '')
      );
      const fallbackLines = ['请结合以下我整理的对话标记与评论，逐条回应或调整：', ''];
      items.forEach((it, idx) => {
        fallbackLines.push(
          it.isCode
            ? `${idx + 1}. **[${it.tag}]** 代码片段：\n${it.quote}`
            : `${idx + 1}. **[${it.tag}]** 原文：「${it.quote.replace(/\n+/g, ' ')}」`
        );
        if (it.comment) fallbackLines.push(`   - 评论：${it.comment}`);
      });
      const fallbackText = fallbackLines.join('\n');
      suppressNativeQuoteObserverUntil = Date.now() + 650;
      const res = insertQuoteItemsIntoComposer(items, fallbackText, getActivePane()?.convEl || null);
      if (res.ok) {
        showToast(res.mode === 'native-quote' ? L.toastQuoteBatch(items.length) : L.toastPlainBatch);
      } else {
        await copyToClipboard(fallbackText);
        showToast(L.toastCopiedClip);
      }
    }

    async function copyScopedMarkdown(scopeParams) {
      let text = '';
      try {
        const res = await rpc.call('exportScopedMarkdown', scopeParams);
        text = res?.markdown || '';
      } catch {
        if (scopeParams.conversationId) {
          const res = await rpc.call('exportMarkdown', {
            conversationId: scopeParams.conversationId,
            onlyUnresolved: scopeParams.onlyUnresolved,
            onlyWithComments: scopeParams.kind === 'comments',
            forAgent: false,
          });
          text = res?.markdown || '';
        }
      }
      if (!text) {
        showToast(tr().toastNothingExport);
        return;
      }
      await copyToClipboard(text);
      showToast(tr().toastCopiedMd);
    }

    function cancelActiveJump(showFeedback = false) {
      if (!jumpInFlight) return false;
      activeJumpToken += 1;
      jumpInFlight = false;
      if (showFeedback) showToast(tr().toastJumpCancelled, { durationMs: 1400 });
      return true;
    }

    function normalizeCompactProbe(str) {
      return String(str || '')
        .replace(/\u200B/g, '')
        .replace(/\s+/g, '')
        .trim();
    }

    function textContainsProbe(haystack, exact) {
      if (!haystack || !exact) return false;
      if (haystack.includes(exact)) return true;
      const probe = normalizeCompactProbe(exact).slice(0, 36);
      if (!probe) return false;
      return normalizeCompactProbe(haystack).includes(probe);
    }

    function openMatchingClosedDetails(convEl, exact) {
      if (!convEl || !exact) return false;
      const closed = convEl.querySelectorAll?.('details:not([open])');
      if (!closed || closed.length === 0) return false;
      let opened = false;
      for (let i = 0; i < closed.length; i++) {
        const d = closed[i];
        if (textContainsProbe(d.textContent || '', exact)) {
          d.open = true;
          opened = true;
        }
      }
      return opened;
    }

    function parseShowingProgress(ariaLabel) {
      const m = String(ariaLabel || '').match(/(\d+)\s*(?:of|\/)\s*(\d+)/i);
      if (!m) return { shown: 0, total: 0 };
      return { shown: Number(m[1]) || 0, total: Number(m[2]) || 0 };
    }

    function sleepMs(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    async function waitForDomDelta(convEl, getBtn, prevLen, prevAria, token, maxWaitMs = 900) {
      const deadline = Date.now() + maxWaitMs;
      while (Date.now() < deadline) {
        if (destroyed || token !== activeJumpToken) return false;
        const curBtn = getBtn();
        const curAria = curBtn ? curBtn.getAttribute?.('aria-label') || '' : '__gone__';
        const curLen = (convEl?.textContent || '').length;
        if (curLen !== prevLen || curAria !== prevAria) {
          await sleepMs(45);
          return true;
        }
        await sleepMs(45);
      }
      return false;
    }

    function readNavFiberTurns(convView) {
      const nav = convView?.querySelector?.('[data-testid="conversation-navigator"]');
      if (!nav) return null;
      try {
        const fk = Object.keys(nav).find((k) => k.startsWith('__reactFiber'));
        let f = fk ? nav[fk] : null;
        for (let d = 0; d < 10 && f; d++) {
          const mp = f.memoizedProps;
          if (mp && Array.isArray(mp.turns) && mp.turns.length > 0) return mp;
          f = f.return;
        }
      } catch {}
      return null;
    }

    function guessTurnIndexFromCreatedAt(convView, createdAtIso) {
      if (!createdAtIso) return -1;
      const targetMs = Date.parse(createdAtIso);
      if (!Number.isFinite(targetMs)) return -1;
      const mp = readNavFiberTurns(convView);
      if (!mp?.turns?.length) return -1;
      let best = -1;
      for (let i = 0; i < mp.turns.length; i++) {
        const tMs = Number(mp.turns[i]?.startTimeMs);
        if (!Number.isFinite(tMs)) continue;
        if (tMs <= targetMs) best = i;
        else break;
      }
      return best;
    }

    async function tryNavigatorTurnJump(convView, convEl, turnIndex, token, stepIndex = -1) {
      if (!convView || !Number.isInteger(turnIndex) || turnIndex < 0) return false;
      const nav = convView.querySelector?.('[data-testid="conversation-navigator"]');
      if (!nav) return false;

      // Priority 1: Direct Antigravity native navigateTo(startStepIndex) — jumps in O(1) even into
      // any intermediate turn collapsed inside an aggregated vertical chapter bar (conversation-navigator-group)!
      const navMp = readNavFiberTurns(convView);
      const exactStepFromTurn = Number.isInteger(navMp?.turns?.[turnIndex]?.startStepIndex)
        ? navMp.turns[turnIndex].startStepIndex
        : -1;
      const targetStep =
        exactStepFromTurn >= 0 ? exactStepFromTurn : Number.isInteger(stepIndex) && stepIndex >= 0 ? stepIndex : -1;
      if (typeof navMp?.navigateTo === 'function' && targetStep >= 0) {
        const prevLen = (convEl?.textContent || '').length;
        try {
          navMp.navigateTo(targetStep);
          await waitForDomDelta(convEl, () => null, prevLen, '', token, 1200);
          return true;
        } catch {}
      }

      // Priority 2: Pure DOM fallback via visible turn button or aggregated chapter group button
      let turnBtn = nav.querySelector?.(`[data-testid="conversation-navigator-turn"][data-turn-index="${turnIndex}"]`);
      if (!turnBtn) {
        // Turn sits inside a collapsed chapter group button; match by chapter:<startStep> first if stepIndex known, else cumulative turn counts
        const groups = Array.from(nav.querySelectorAll?.('[data-testid="conversation-navigator-group"]') || []);
        let targetGroup = null;
        if (Number.isInteger(stepIndex) && stepIndex >= 0) {
          for (let i = 0; i < groups.length; i++) {
            const gk = String(groups[i].getAttribute?.('data-group-key') || '');
            const sm = gk.match(/^chapter:(\d+)$/);
            if (!sm) continue;
            const chStart = Number(sm[1]);
            if (chStart <= stepIndex) targetGroup = groups[i];
            else break;
          }
        }
        if (!targetGroup) {
          let cursor = 0;
          for (const g of groups) {
            const m = String(g.getAttribute?.('aria-label') || '').match(/(\d+)\s*turns?/i);
            const count = m ? Number(m[1]) : 0;
            if (count > 0 && turnIndex >= cursor && turnIndex < cursor + count) {
              targetGroup = g;
              break;
            }
            cursor += count;
          }
        }
        if (targetGroup && typeof targetGroup.click === 'function') {
          targetGroup.click();
          const waitUntil = Date.now() + 650;
          while (Date.now() < waitUntil && !destroyed && token === activeJumpToken) {
            turnBtn = nav.querySelector?.(`[data-testid="conversation-navigator-turn"][data-turn-index="${turnIndex}"]`);
            if (turnBtn) break;
            await sleepMs(50);
          }
        }
      }
      if (!turnBtn || typeof turnBtn.click !== 'function') return false;
      const prevLen = (convEl?.textContent || '').length;
      turnBtn.click();
      await waitForDomDelta(convEl, () => null, prevLen, '', token, 1050);
      return true;
    }

    function jumpToRange(range) {
      if (!range) return false;
      const targetEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (targetEl?.scrollIntoView) {
        const reduced = Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
        targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
      flashHighlight(range);
      return true;
    }

    function finishJumpToEntry(entry, opts = {}, recenterAfterLoad = false) {
      const pane = visiblePanes.find((p) => p.convEl === entry.convEl);
      if (pane) activatePane(pane);
      jumpToRange(entry.range);
      if (recenterAfterLoad) {
        // Re-assert scroll position after Antigravity's prepended-history layout settles
        setTimeout(() => {
          if (destroyed || !isRangeLive(entry.range)) return;
          try {
            const r = entry.range.getBoundingClientRect();
            const vh = win.innerHeight || 800;
            if (r.top < 40 || r.bottom > vh - 40) {
              const targetEl =
                entry.range.startContainer.nodeType === 1
                  ? entry.range.startContainer
                  : entry.range.startContainer.parentElement;
              targetEl?.scrollIntoView?.({ behavior: 'auto', block: 'center' });
            }
          } catch {}
        }, 120);
      }
      const shouldOpenPopover = !opts.noPopover && Boolean(opts.openPopover || opts.focusInput);
      if (!shouldOpenPopover) {
        closePopover();
        return true;
      }
      setTimeout(() => {
        try {
          const r = entry.range.getBoundingClientRect();
          openExistingPopover(entry.annotation, r, {
            ...opts,
            conversationId: entry.conversationId,
            convEl: entry.convEl,
          });
        } catch {}
      }, recenterAfterLoad ? 280 : 240);
      return true;
    }

    async function jumpToAnnotation(ann, opts = {}) {
      if (!ann) return false;
      const targetCid = opts.conversationId || ann.conversationId || '';
      const findEntry = () =>
        allResolvedEntries.find((x) => x.annotation.id === ann.id && (!targetCid || x.conversationId === targetCid)) ||
        allResolvedEntries.find((x) => x.annotation.id === ann.id);

      const token = ++activeJumpToken;

      // Stage 0: Fast path — already mounted in DOM
      let entry = findEntry();
      if (!entry) {
        reanchorAll(true);
        entry = findEntry();
      }
      if (entry?.range) {
        jumpInFlight = false;
        return finishJumpToEntry(entry, opts, false);
      }

      const targetPane =
        (targetCid ? findPaneForConvId(targetCid) : null) ||
        getActivePane() ||
        visiblePanes[0] ||
        null;
      const convEl = targetPane?.convEl || null;
      const exact = ann.anchor?.exact || '';
      if (!convEl || !exact) {
        showToast(tr().toastNotVisible);
        return false;
      }

      // Stage 1: Check closed <details> already in current DOM
      if (openMatchingClosedDetails(convEl, exact)) {
        reanchorAll(true);
        entry = findEntry();
        if (entry?.range) {
          jumpInFlight = false;
          return finishJumpToEntry(entry, opts, false);
        }
      }

      const convView = convEl.closest?.('[data-testid="conversation-view"]') || convEl;
      const getRawLoadOlderBtn = () => convView.querySelector?.('[data-testid="load-older-messages-button"]') || null;
      const waitLoadOlderReady = async (maxWaitMs = 1600) => {
        const until = Date.now() + maxWaitMs;
        while (Date.now() < until) {
          if (destroyed || token !== activeJumpToken) return null;
          const b = getRawLoadOlderBtn();
          if (!b) return null;
          if (!b.disabled && b.getAttribute?.('aria-busy') !== 'true' && b.getAttribute?.('aria-disabled') !== 'true') {
            return b;
          }
          await sleepMs(60);
        }
        return null;
      };

      const hasTurnIdx = Number.isInteger(ann.anchor?.turnIndex) && ann.anchor.turnIndex >= 0;
      const guessedTurnIdx = hasTurnIdx ? -1 : guessTurnIndexFromCreatedAt(convView, ann.createdAt);
      const hasLoadOlder = Boolean(getRawLoadOlderBtn());
      const hasCollapsibles = Boolean(
        ann.anchor?.insideCollapsible &&
          convEl.querySelector?.('[data-testid="worked-for-collapsible"][aria-expanded="false"], [data-testid="step-plan-chip"][aria-expanded="false"]')
      );

      if (!hasTurnIdx && guessedTurnIdx < 0 && !hasLoadOlder && !hasCollapsibles) {
        showToast(tr().toastNotVisible);
        return false;
      }

      jumpInFlight = true;
      const showProgressToast = (shown = 0, total = 0) => {
        if (destroyed || token !== activeJumpToken) return;
        showToast(tr().toastLoadingHistory(shown, total), {
          durationMs: 14_000,
          undoLabel: tr().cancelBtn,
          onUndo: () => cancelActiveJump(true),
        });
      };

      try {
        // Stage 2: Exact navigator turn jump when turnIndex is stored (or timestamp-guided fast-seek for legacy highlights!)
        const navTargetTurn = hasTurnIdx ? ann.anchor.turnIndex : guessedTurnIdx;
        if (navTargetTurn >= 0) {
          showProgressToast(0, 0);
          const jumped = await tryNavigatorTurnJump(
            convView,
            convEl,
            navTargetTurn,
            token,
            Number.isInteger(ann.anchor?.stepIndex) ? ann.anchor.stepIndex : -1
          );
          if (destroyed || token !== activeJumpToken) return false;
          if (jumped) {
            openMatchingClosedDetails(convEl, exact);
            if (textContainsProbe(convEl.textContent || '', exact)) {
              reanchorAll(true);
              entry = findEntry();
              if (entry?.range) {
                if (toastEl) {
                  toastEl.remove();
                  toastEl = null;
                }
                return finishJumpToEntry(entry, opts, true);
              }
            }
          }
        }

        // Stage 3: Progressive "Load older messages" auto-loader (works for ALL highlights, including older ones without turnIndex!)
        if (getRawLoadOlderBtn()) {
          const MAX_CLICKS = 80;
          const DEADLINE_MS = 18_000;
          const startedAt = Date.now();
          let lastToastAt = 0;

          for (let step = 0; step < MAX_CLICKS; step++) {
            if (destroyed || token !== activeJumpToken) return false;
            if (Date.now() - startedAt > DEADLINE_MS) break;
            const loadBtn = await waitLoadOlderReady(1600);
            if (!loadBtn) break;

            const beforeAria = loadBtn.getAttribute?.('aria-label') || '';
            const beforeLen = (convEl.textContent || '').length;
            const prog = parseShowingProgress(beforeAria);
            if (step === 0 || Date.now() - lastToastAt >= 320) {
              showProgressToast(prog.shown, prog.total);
              lastToastAt = Date.now();
            }

            loadBtn.click();
            const changed = await waitForDomDelta(convEl, getRawLoadOlderBtn, beforeLen, beforeAria, token, 1100);
            if (destroyed || token !== activeJumpToken) return false;

            openMatchingClosedDetails(convEl, exact);
            if (textContainsProbe(convEl.textContent || '', exact)) {
              reanchorAll(true);
              entry = findEntry();
              if (entry?.range) {
                if (toastEl) {
                  toastEl.remove();
                  toastEl = null;
                }
                return finishJumpToEntry(entry, opts, true);
              }
            }
            if (!changed && !getRawLoadOlderBtn()) break;
          }
        }

        // Stage 3b: Targeted collapsed thinking/tool block probe when captured inside collapsible
        if (ann.anchor?.insideCollapsible && !destroyed && token === activeJumpToken) {
          const collapsedBtns = Array.from(
            convEl.querySelectorAll?.(
              '[data-testid="worked-for-collapsible"][aria-expanded="false"], [data-testid="step-plan-chip"][aria-expanded="false"]'
            ) || []
          ).slice(0, 8);
          for (const btn of collapsedBtns) {
            if (destroyed || token !== activeJumpToken) return false;
            const prevLen = (convEl.textContent || '').length;
            btn.click();
            await waitForDomDelta(convEl, () => null, prevLen, '', token, 350);
            if (textContainsProbe(convEl.textContent || '', exact)) {
              reanchorAll(true);
              entry = findEntry();
              if (entry?.range) {
                if (toastEl) {
                  toastEl.remove();
                  toastEl = null;
                }
                return finishJumpToEntry(entry, opts, true);
              }
            } else {
              // Restore non-matching collapsible to keep chat tidy
              try {
                if (btn.getAttribute?.('aria-expanded') === 'true') btn.click();
              } catch {}
            }
          }
        }

        if (destroyed || token !== activeJumpToken) return false;
        showToast(tr().toastNotFoundHistory, { durationMs: 3600 });
        return false;
      } finally {
        if (token === activeJumpToken) {
          jumpInFlight = false;
        }
      }
    }

    function findHostRouter() {
      try {
        const candidates = [
          doc.querySelector('[data-testid="conversation-view"]'),
          doc.querySelector('[data-testid="conversation-list-sidebar"]'),
          doc.querySelector('.agy-shell'),
          doc.querySelector('main'),
          doc.body?.firstElementChild,
        ].filter(Boolean);
        const seen = new Set();
        for (const start of candidates) {
          if (seen.has(start)) continue;
          seen.add(start);
          const fk = Object.keys(start).find((k) => k.startsWith('__reactFiber'));
          let f = fk ? start[fk] : null;
          for (let d = 0; d < 320 && f; d++, f = f.return) {
            const val = f.memoizedProps?.value;
            if (val && typeof val === 'object' && typeof val.navigate === 'function' && val.routesByPath && val.history) {
              return val;
            }
          }
        }
      } catch {}
      return null;
    }

    function scheduleCrossConvSync(targetConvId) {
      clearCrossConvSyncTimers();
      for (const delay of [140, 420, 950]) {
        const tid = setTimeout(() => {
          crossConvSyncTimers = crossConvSyncTimers.filter((t) => t !== tid);
          if (destroyed) return;
          if (targetConvId && findPaneForConvId(targetConvId) && !pendingJump) return;
          syncConversation(false);
        }, delay);
        crossConvSyncTimers.push(tid);
      }
    }

    function navigateToConversation(targetConvId, ann) {
      if (!targetConvId) return;
      const L = tr();
      if (ann?.hostStatus === 'deleted') {
        showToast(L.toastConvDeleted);
        return;
      }
      const mountedPane = findPaneForConvId(targetConvId);
      if (mountedPane) {
        activatePane(mountedPane);
        closeWideHub();
        if (ann) jumpToAnnotation({ ...ann, conversationId: targetConvId });
        return;
      }
      clearPendingJump();
      if (ann) {
        pendingJump = {
          conversationId: targetConvId,
          annotation: ann,
          expiresAt: Date.now() + 14_000,
          mountedAt: 0,
          fallbackTimer: null,
        };
      }
      const escaped = String(targetConvId).replace(/"/g, '\\"');
      const row =
        doc.querySelector(`[data-testid="conversation-row-sidebar"][data-cascade-id="${escaped}"]`) ||
        doc.querySelector(`[data-sidebar-row-id="${escaped}"]`) ||
        doc.querySelector(`aside [data-cascade-id="${escaped}"]`);
      const directLink =
        row?.querySelector?.(`a[href="/c/${escaped}"], a[href^="/c/${escaped}?"], a[href*="/c/"], a[href]`) ||
        doc.querySelector(
          `[data-testid="conversation-list-sidebar"] a[href="/c/${escaped}"], [data-testid="conversation-list-sidebar"] a[href^="/c/${escaped}?"]`
        ) ||
        doc.querySelector(`a[href="/c/${escaped}"], a[href^="/c/${escaped}?"]`);
      const clickTarget = directLink || row;
      if (clickTarget && typeof clickTarget.click === 'function') {
        closeWideHub();
        clickTarget.click();
        scheduleCrossConvSync(targetConvId);
        return;
      }
      const hostRouter = findHostRouter();
      if (hostRouter && typeof hostRouter.navigate === 'function') {
        try {
          closeWideHub();
          const hasParamRoute = Boolean(hostRouter.routesByPath?.['/c/$cascadeId']);
          const navOpts = hasParamRoute
            ? { to: '/c/$cascadeId', params: { cascadeId: targetConvId } }
            : { to: `/c/${encodeURIComponent(targetConvId)}` };
          Promise.resolve(hostRouter.navigate(navOpts)).catch(() => {});
          scheduleCrossConvSync(targetConvId);
          return;
        } catch {}
      }
      const curPath = String(win.location?.pathname || '');
      const isHttp = /^https?:$/i.test(String(win.location?.protocol || ''));
      if (
        isHttp &&
        (/\/c\/[^/?#]+/.test(curPath) || curPath === '/' || /^\/(?:history|feeds|settings)(?:\/|$)/.test(curPath)) &&
        typeof win.history?.pushState === 'function'
      ) {
        try {
          closeWideHub();
          const nextPath = `/c/${encodeURIComponent(targetConvId)}`;
          win.history.pushState({ agAnnJump: 1 }, '', nextPath);
          win.dispatchEvent(new PopStateEvent('popstate'));
          scheduleCrossConvSync(targetConvId);
          return;
        } catch {}
      }
      clearPendingJump();
      const title = ann?.conversationTitle || `${targetConvId.slice(0, 8)}`;
      if (ann?.hostStatus === 'archived' || ann?.convArchived) {
        showToast(L.toastConvArchived(title));
      } else {
        showToast(L.toastOpenSidebar(title));
      }
    }

    async function archiveConversationWithUndo(targetCid, nextArchived) {
      if (!targetCid) return;
      const L = tr();
      try {
        const res = await rpc.call('archiveConversation', { conversationId: targetCid, archived: Boolean(nextArchived) });
        if (!res?.updated) return;
        if (res.state) {
          setAnnotationsForConv(targetCid, res.state.annotations, res);
        }
        await refreshOpenViews();
        showToast(nextArchived ? L.toastArchived : L.toastUnarchived, {
          onUndo: async () => {
            const back = await rpc.call('archiveConversation', { conversationId: targetCid, archived: !nextArchived });
            if (back?.state) setAnnotationsForConv(targetCid, back.state.annotations, back);
            await refreshOpenViews();
            showToast(!nextArchived ? L.toastArchived : L.toastUnarchived);
          },
        });
      } catch (err) {
        showToast(L.toastSaveFail(err?.message || err));
      }
    }

    async function deleteConversationWithUndo(targetCid) {
      if (!targetCid) return;
      const L = tr();
      try {
        const res = await rpc.call('deleteConversation', { conversationId: targetCid });
        if (!res || !res.deletedCount) return;
        const backup = res.deleted || [];
        const meta = res.meta || {};
        if (isConvMounted(targetCid)) {
          setAnnotationsForConv(targetCid, [], { archived: false, hostStatus: 'active', convArchived: false });
          reanchorAll(true);
          renderFab();
        } else {
          convAnnotationsById.delete(targetCid);
          convMetaById.delete(targetCid);
        }
        await refreshOpenViews();
        showToast(L.toastDeletedConv(res.deletedCount), {
          onUndo: async () => {
            const r = await rpc.call('restore', {
              conversationId: targetCid,
              conversationTitle: meta.conversationTitle || '',
              projectId: meta.projectId || '',
              projectName: meta.projectName || '',
              archived: meta.archived,
              hostStatus: meta.hostStatus,
              annotations: backup,
            });
            if (r?.state && isConvMounted(targetCid)) {
              setAnnotationsForConv(targetCid, r.state.annotations, r.state);
              reanchorAll(true);
              renderFab();
            }
            await refreshOpenViews();
            showToast(L.toastRestoredN(backup.length));
          },
        });
      } catch (err) {
        showToast(L.toastSaveFail(err?.message || err));
      }
    }

    async function purgeDeletedWithUndo() {
      const L = tr();
      try {
        const res = await rpc.call('purgeDeletedConversations', {});
        if (!res || !res.purgedConversations) return;
        const snaps = res.snapshots || [];
        for (const s of snaps) {
          convAnnotationsById.delete(s.conversationId);
          convMetaById.delete(s.conversationId);
        }
        await refreshOpenViews();
        showToast(L.toastPurgedDeleted(res.purgedConversations, res.purgedAnnotations), {
          onUndo: async () => {
            for (const s of snaps) {
              await rpc.call('restore', {
                conversationId: s.conversationId,
                conversationTitle: s.conversationTitle || '',
                projectId: s.projectId || '',
                projectName: s.projectName || '',
                archived: s.archived,
                hostStatus: 'deleted',
                annotations: s.annotations || [],
              });
            }
            await refreshOpenViews();
            showToast(L.toastRestoredN(res.purgedAnnotations));
          },
        });
      } catch (err) {
        showToast(L.toastSaveFail(err?.message || err));
      }
    }

    function getEffectiveQueryParams() {
      const kind = activeKind === 'unresolved' ? 'all' : activeKind;
      const onlyUnresolved = activeKind === 'unresolved';
      if (activeScope === 'conv') {
        return {
          projectId: '',
          conversationId: currentConvId,
          kind,
          color: activeColorFilter,
          query: searchQuery,
          onlyUnresolved,
        };
      }
      if (activeScope === 'project') {
        return {
          projectId: selectedProjectId || currentProjectId || '__unassigned__',
          conversationId: selectedConversationId || '',
          kind,
          color: activeColorFilter,
          query: searchQuery,
          onlyUnresolved,
        };
      }
      return {
        projectId: selectedProjectId || '',
        conversationId: selectedConversationId || '',
        kind,
        color: activeColorFilter,
        query: searchQuery,
        onlyUnresolved,
      };
    }

    async function loadScopedData() {
      try {
        projectsTree = await rpc.call('listProjects', {});
      } catch {
        projectsTree = { projects: [], totals: { annotationCount: 0, commentCount: 0, unresolvedCount: 0, conversationCount: 0 } };
      }
      const qp = getEffectiveQueryParams();
      try {
        const res = await rpc.call('query', { ...qp, limit: 300 });
        scopedHits = res?.hits || [];
      } catch {
        try {
          const res = await rpc.call('search', {
            query: qp.query,
            color: qp.color,
            onlyUnresolved: qp.onlyUnresolved,
            limit: 100,
          });
          scopedHits = res?.hits || [];
        } catch {
          scopedHits = [];
        }
      }
    }

    function getFilteredLocalAnnotations() {
      const q = searchQuery.trim().toLowerCase();
      return annotations.filter((a) => {
        if (activeColorFilter && a.color !== activeColorFilter) return false;
        const cmtLen = a.comments?.length || 0;
        if (activeKind === 'comments' && cmtLen === 0) return false;
        if (activeKind === 'highlights' && cmtLen > 0) return false;
        if (activeKind === 'unresolved' && a.resolved) return false;
        if (q) {
          const exactHit = String(a.anchor?.exact || '').toLowerCase().includes(q);
          const cmtHit = (a.comments || []).some((c) => String(c.body || '').toLowerCase().includes(q));
          if (!exactHit && !cmtHit) return false;
        }
        return true;
      });
    }

    function buildAnnotationCard(ann, { isCrossConv = false } = {}) {
      const L = tr();
      const card = el('div', {
        class: 'ag-ann-card',
        'data-color': ann.color,
        'data-resolved': ann.resolved ? '1' : '0',
      });
      const isCode = ann.anchor?.contextType === 'code';
      const targetCid = ann.conversationId || currentConvId;
      const isLocal = targetCid === currentConvId;

      const isDeletedHost = ann.hostStatus === 'deleted';
      const sessionTitle = getSessionNameForAnnotation(ann, targetCid);
      const cardTurnIdx = ann.anchor?.turnIndex;
      const hasCardTurn = Number.isInteger(cardTurnIdx) && cardTurnIdx >= 0;
      if (sessionTitle || hasCardTurn) {
        const cleanProj = ann.projectName && !isUuidLike(ann.projectName) ? ann.projectName : '';
        const turnHint = hasCardTurn ? ` · ${L.turnTip(cardTurnIdx + 1)}` : '';
        const secHint = ann.anchor?.sectionTitle ? ` · ${ann.anchor.sectionTitle}` : '';
        const tipText = `${cleanProj ? `${cleanProj} / ` : ''}${sessionTitle}${turnHint}${secHint}`;
        const sessRow = el('div', { class: 'ag-ann-card-session', title: tipText });
        sessRow.appendChild(svgIcon('session', 11));
        sessRow.appendChild(el('span', { class: 'ag-ann-card-session-name' }, sessionTitle));
        if (hasCardTurn) {
          sessRow.appendChild(el('span', { class: 'ag-ann-turn-pill', title: L.turnTip(cardTurnIdx + 1) }, L.turnTag(cardTurnIdx + 1)));
        }
        card.appendChild(sessRow);
      }

      const quote = el(
        'div',
        {
          class: 'ag-ann-card-quote',
          'data-code': isCode ? '1' : '0',
          title: isLocal ? L.jumpToText : isDeletedHost ? L.toastConvDeleted : L.jumpToSource,
        },
        ann.anchor.exact
      );
      quote.addEventListener('click', () => {
        if (drawerOpen) drawerHoverMode = true;
        if (isLocal) {
          if (hubOpen) closeWideHub();
          jumpToAnnotation(ann);
        } else {
          navigateToConversation(targetCid, ann);
        }
      });
      card.appendChild(quote);

      if (ann.comments?.length) {
        const cmts = el('div', { class: 'ag-ann-card-comments' });
        for (const c of ann.comments) {
          const tag = c.author === 'agent' ? L.agentPrefix : '';
          cmts.appendChild(el('div', { class: 'ag-ann-card-cmt' }, `${tag}${c.body}`));
        }
        card.appendChild(cmts);
      }

      const foot = el('div', { class: 'ag-ann-card-foot' });
      const codeTag = isCode ? ` · ${ann.anchor.codeLang || 'code'}` : '';
      const styleTag = brushLabel(effectiveStyle(ann));
      const metaParts = [colorLabel(ann.color)];
      if (styleTag) metaParts.push(styleTag);
      if (codeTag) metaParts[0] += codeTag;
      if (ann.resolved) metaParts.push(L.doneTag);
      if (isCrossConv && ann.projectName && !isUuidLike(ann.projectName)) metaParts.push(ann.projectName);
      metaParts.push(fmtTime(ann.createdAt));
      foot.appendChild(el('span', null, metaParts.join(' · ')));

      const acts = el('div', { class: 'ag-ann-card-acts' });
      if (isLocal) {
        const jmp = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.jumpToText });
        jmp.appendChild(svgIcon('jump', 14));
        jmp.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (drawerOpen) drawerHoverMode = true;
          if (hubOpen) closeWideHub();
          jumpToAnnotation(ann);
        });
        acts.appendChild(jmp);

        const cmtQuick = el('button', { type: 'button', class: 'ag-ann-icon-btn', 'data-act': 'comment', title: L.commentBtn });
        cmtQuick.appendChild(svgIcon('comment', 13));
        cmtQuick.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (hubOpen) closeWideHub();
          jumpToAnnotation(ann, { openPopover: true, focusInput: true });
        });
        acts.appendChild(cmtQuick);
      } else if (!isDeletedHost) {
        const navBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.jumpToSource });
        navBtn.appendChild(svgIcon('external', 13));
        navBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (drawerOpen) drawerHoverMode = true;
          navigateToConversation(targetCid, ann);
        });
        acts.appendChild(navBtn);
      }

      const snd = el('button', {
        type: 'button',
        class: 'ag-ann-icon-btn',
        title: isLocal ? L.quoteToAgent : L.quoteToCurrent,
      });
      snd.appendChild(svgIcon('send', 13));
      snd.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (hubOpen) closeWideHub();
        sendSingleToAgent(ann, { fromConvTitle: !isLocal ? ann.conversationTitle || targetCid.slice(0, 8) : '' });
      });
      acts.appendChild(snd);

      const resBtn = el('button', {
        type: 'button',
        class: 'ag-ann-icon-btn',
        'data-active': ann.resolved ? '1' : '0',
        title: ann.resolved ? L.reopen : L.markDone,
      });
      resBtn.appendChild(svgIcon('check', 14));
      resBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (resBtn.disabled) return;
        resBtn.disabled = true;
        try {
          const res = await rpc.call('update', {
            conversationId: targetCid,
            annotationId: ann.id,
            resolved: !ann.resolved,
          });
          if (isConvMounted(targetCid)) {
            setAnnotationsForConv(targetCid, res.state.annotations);
            renderMarginBadges();
          }
          await refreshOpenViews();
        } finally {
          resBtn.disabled = false;
        }
      });
      acts.appendChild(resBtn);

      const del = el('button', { type: 'button', class: 'ag-ann-icon-btn', 'data-danger': '1', title: L.deleteUndoable });
      del.appendChild(svgIcon('trash', 13));
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        deleteWithUndo(ann, targetCid);
      });
      acts.appendChild(del);

      foot.appendChild(acts);
      card.appendChild(foot);
      return card;
    }

    function renderGroupedCards(container, list, { groupByConv = false, onToggleGroup } = {}) {
      if (!groupByConv) {
        for (const ann of list) container.appendChild(buildAnnotationCard(ann, { isCrossConv: false }));
        return;
      }
      const L = tr();
      const groups = new Map();
      for (const ann of list) {
        const cid = ann.conversationId || currentConvId;
        if (!groups.has(cid)) {
          const hostStatus = ann.hostStatus || 'active';
          const convArchived = Boolean(ann.convArchived || ann.archived || hostStatus === 'archived' || hostStatus === 'deleted');
          groups.set(cid, {
            conversationId: cid,
            conversationTitle: ann.conversationTitle || `${cid.slice(0, 8)}`,
            projectName: ann.projectName || L.unassignedProject,
            hostStatus,
            convArchived,
            items: [],
          });
        }
        groups.get(cid).items.push(ann);
      }

      const activeGroups = [];
      const archivedGroups = [];
      for (const grp of groups.values()) {
        if (grp.convArchived) archivedGroups.push(grp);
        else activeGroups.push(grp);
      }

      const appendGroupBlock = (parent, grp) => {
        const collapsed = collapsedGroups.has(grp.conversationId);
        const head = el('div', { class: 'ag-ann-group-head', role: 'button', tabindex: '0' });
        const titleBox = el('div', { class: 'ag-ann-group-left' });
        titleBox.appendChild(
          el(
            'span',
            { class: 'ag-ann-group-title', title: `${grp.projectName} / ${grp.conversationTitle}` },
            `${collapsed ? '▸' : '▾'} ${grp.conversationTitle}`
          )
        );
        if (grp.hostStatus === 'deleted') {
          titleBox.appendChild(el('span', { class: 'ag-ann-status-pill', 'data-status': 'deleted' }, L.badgeDeleted));
        } else if (grp.convArchived) {
          titleBox.appendChild(el('span', { class: 'ag-ann-status-pill', 'data-status': 'archived' }, L.badgeArchived));
        }

        const rightBox = el('div', { class: 'ag-ann-group-acts' });
        const isCur = grp.conversationId === currentConvId;
        rightBox.appendChild(el('span', { class: 'ag-ann-group-meta' }, `${isCur ? L.groupNow : ''}${L.groupCount(grp.items.length)}`));

        if (grp.hostStatus !== 'deleted') {
          const archBtn = el('button', {
            type: 'button',
            class: 'ag-ann-icon-btn ag-ann-grp-btn',
            title: grp.convArchived ? L.unarchiveConv : L.archiveConv,
          });
          archBtn.appendChild(svgIcon(grp.convArchived ? 'unarchive' : 'archive', 13));
          archBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            archiveConversationWithUndo(grp.conversationId, !grp.convArchived);
          });
          rightBox.appendChild(archBtn);
        }

        const delGrpBtn = el('button', {
          type: 'button',
          class: 'ag-ann-icon-btn ag-ann-grp-btn',
          'data-danger': '1',
          title: L.deleteConv,
        });
        delGrpBtn.appendChild(svgIcon('trash', 13));
        delGrpBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          deleteConversationWithUndo(grp.conversationId);
        });
        rightBox.appendChild(delGrpBtn);

        head.append(titleBox, rightBox);
        head.addEventListener('click', () => {
          toggleCollapsedGroup(grp.conversationId);
          onToggleGroup?.();
        });
        parent.appendChild(head);
        if (!collapsed) {
          for (const ann of grp.items) {
            parent.appendChild(buildAnnotationCard(ann, { isCrossConv: grp.conversationId !== currentConvId }));
          }
        }
      };

      for (const grp of activeGroups) appendGroupBlock(container, grp);

      if (archivedGroups.length > 0) {
        const totalArchAnns = archivedGroups.reduce((s, g) => s + g.items.length, 0);
        const deletedHostGroups = archivedGroups.filter((g) => g.hostStatus === 'deleted');
        const effectiveOpen = archiveFoldOpen || Boolean(searchQuery.trim());
        const fold = el('div', { class: 'ag-ann-archive-fold', 'data-open': effectiveOpen ? '1' : '0' });
        const foldHead = el('button', { type: 'button', class: 'ag-ann-archive-head' });
        const fLeft = el('span', { class: 'ag-ann-archive-title' });
        fLeft.append(svgIcon('archive', 13), el('span', null, `${effectiveOpen ? '▾' : '▸'} ${L.archiveDrawerTitle(archivedGroups.length, totalArchAnns)}`));
        foldHead.appendChild(fLeft);
        foldHead.addEventListener('click', (ev) => {
          ev.stopPropagation();
          archiveFoldOpen = !effectiveOpen;
          onToggleGroup?.();
        });
        fold.appendChild(foldHead);

        if (effectiveOpen) {
          const foldBody = el('div', { class: 'ag-ann-archive-body' });
          if (deletedHostGroups.length > 0) {
            const purgeBtn = el(
              'button',
              { type: 'button', class: 'ag-ann-btn ag-ann-purge-btn', title: L.clearDeletedTitle },
              L.clearDeletedBtn(deletedHostGroups.length)
            );
            purgeBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              purgeDeletedWithUndo();
            });
            foldBody.appendChild(purgeBtn);
          }
          for (const grp of archivedGroups) appendGroupBlock(foldBody, grp);
          fold.appendChild(foldBody);
        }
        container.appendChild(fold);
      }
    }

    // ==================== PERSISTENT ZERO-JITTER DRAWER ====================
    function positionDrawer() {
      if (!drawerEl) return;
      const bounds = getActivePaneBounds();
      const { vw, vh, minTop, cr, hasPaneRect, paneLeft, paneRight, paneBottom, paneW } = bounds;
      const dock = normalizeFabDock(settings.fabDock);

      const availW = Math.max(256, paneW - 20);
      const preferredW = paneW >= 720 ? 364 : Math.round(paneW * 0.60);
      const drawerW = Math.max(248, Math.min(vw - 24, availW, Math.max(288, Math.min(364, preferredW))));

      const minLeft = Math.max(12, paneLeft + 12);
      const maxLeft = Math.max(minLeft, Math.min(vw - drawerW - 12, paneRight - drawerW - 12));
      let leftPx = maxLeft;
      if (dock.edge === 'left') {
        leftPx = minLeft;
      } else if (dock.edge === 'top') {
        const fabCenterX = lastFabBox
          ? lastFabBox.left + lastFabBox.width / 2
          : Math.round(paneLeft + paneW * dock.ratio);
        leftPx = Math.max(minLeft, Math.min(maxLeft, Math.round(fabCenterX - drawerW / 2)));
      }

      let topPx = hasPaneRect ? Math.max(minTop, Math.round(cr.top + 8)) : minTop;
      let bottomPx = hasPaneRect ? Math.max(12, Math.round(vh - paneBottom + 12)) : 12;
      const targetMinH = Math.min(300, vh - minTop - 12);
      if (vh - topPx - bottomPx < targetMinH) {
        const availBelow = vh - topPx - 12;
        if (availBelow >= targetMinH) {
          bottomPx = Math.max(12, vh - topPx - targetMinH);
        } else {
          bottomPx = 12;
          topPx = Math.max(minTop, vh - 12 - targetMinH);
        }
      }

      const drawerH = Math.max(200, vh - topPx - bottomPx);
      const originY = lastFabBox
        ? Math.max(16, Math.min(drawerH - 20, Math.round(lastFabBox.top + lastFabBox.height / 2 - topPx)))
        : 16;
      const originX = dock.edge === 'left'
        ? '20px'
        : dock.edge === 'top'
          ? `${Math.max(20, Math.min(drawerW - 20, Math.round((lastFabBox ? lastFabBox.left + lastFabBox.width / 2 : leftPx + drawerW / 2) - leftPx)))}px`
          : 'calc(100% - 20px)';

      drawerEl.style.top = `${topPx}px`;
      drawerEl.style.left = `${leftPx}px`;
      drawerEl.style.right = 'auto';
      drawerEl.style.bottom = `${bottomPx}px`;
      drawerEl.style.width = `${drawerW}px`;
      drawerEl.style.transformOrigin = `${originX} ${dock.edge === 'top' ? '16px' : `${originY}px`}`;
      drawerEl.setAttribute('data-dock-edge', dock.edge);
      drawerEl.setAttribute('data-compact', drawerW <= 332 ? '1' : '0');
    }

    async function refreshDrawerScopedAsync() {
      const seq = ++scopedReqSeq;
      await loadScopedData();
      if (seq === scopedReqSeq && drawerOpen) {
        updateDrawer();
      }
    }

    function clearDrawerHoverOpenTimer() {
      if (drawerHoverOpenTimer) {
        clearTimeout(drawerHoverOpenTimer);
        drawerHoverOpenTimer = null;
      }
    }

    function clearDrawerHoverCloseTimer() {
      if (drawerHoverCloseTimer) {
        clearTimeout(drawerHoverCloseTimer);
        drawerHoverCloseTimer = null;
      }
    }

    function clearDrawerHoverTimers() {
      clearDrawerHoverOpenTimer();
      clearDrawerHoverCloseTimer();
      if (drawerSettleTimer) {
        clearTimeout(drawerSettleTimer);
        drawerSettleTimer = null;
      }
    }

    function isPointInsideEl(node, x, y, pad = 6) {
      if (!node || !Number.isFinite(x) || !Number.isFinite(y)) return false;
      try {
        const r = node.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return false;
        return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
      } catch {
        return false;
      }
    }

    function isPointInsideDrawer(x, y, pad = 6) {
      return isPointInsideEl(drawerEl, x, y, pad);
    }

    function isDrawerFormControlFocused() {
      if (!drawerEl) return false;
      const ae = doc.activeElement;
      if (!ae || !drawerEl.contains(ae)) return false;
      const tag = String(ae.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    }

    function blurDrawerSelectIfFocused() {
      if (!drawerEl) return;
      const ae = doc.activeElement;
      if (!ae || !drawerEl.contains(ae)) return;
      if (String(ae.tagName || '').toUpperCase() === 'SELECT') {
        try {
          ae.blur();
        } catch {}
      }
    }

    function scheduleDrawerHoverClose(delayMs = 240) {
      if (!drawerOpen || !drawerHoverMode) return;
      clearDrawerHoverCloseTimer();
      drawerHoverCloseTimer = setTimeout(() => {
        drawerHoverCloseTimer = null;
        if (destroyed || !drawerOpen || !drawerHoverMode) return;
        if (pointerInDrawer || pointerInFab || isDrawerFormControlFocused()) return;
        toggleDrawer(false);
      }, delayMs);
    }

    function ensureDrawerShell() {
      if (drawerEl && drawerSlots) return;
      const L = tr();
      const drawer = el('aside', {
        class: 'ag-ann-drawer ag-ann-glass',
        role: 'complementary',
        'aria-label': L.drawerAria,
        'data-open': '0',
        'data-settled': '1',
      });
      // Isolate pointer/mouse down from host window drag/focus listeners while preserving native input/select behavior
      drawer.addEventListener('mousedown', (ev) => ev.stopPropagation());
      drawer.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      drawer.addEventListener('mouseenter', (ev) => {
        pointerInDrawer = true;
        pointerInFab = false;
        clearDrawerHoverCloseTimer();
        if (fabDragBridgeActive && !fabDragState && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
          if (Math.hypot(ev.clientX - fabHoverOriginX, ev.clientY - fabHoverOriginY) > FAB_BRIDGE_UNLOCK_PX) {
            disarmFabDragBridge();
          }
        }
      });
      drawer.addEventListener('mouseleave', (ev) => {
        pointerInDrawer = false;
        if (!ev.relatedTarget || !fabEl?.contains?.(ev.relatedTarget)) {
          pointerInFab = false;
        }
        if (ev.relatedTarget && !drawer.contains(ev.relatedTarget) && !fabEl?.contains?.(ev.relatedTarget)) {
          blurDrawerSelectIfFocused();
        }
        if (!drawerOpen || !drawerHoverMode) return;
        if (pointerInFab) return;
        if (ev.relatedTarget && (drawer.contains(ev.relatedTarget) || fabEl?.contains?.(ev.relatedTarget))) return;
        if (!ev.relatedTarget && isDrawerFormControlFocused() && isPointInsideDrawer(ev.clientX, ev.clientY, -2)) return;
        if (isDrawerFormControlFocused()) return;
        scheduleDrawerHoverClose(240);
      });
      drawer.addEventListener('focusin', () => {
        if (isDrawerFormControlFocused()) clearDrawerHoverCloseTimer();
      });
      drawer.addEventListener('focusout', () => {
        if (!drawerOpen || !drawerHoverMode) return;
        setTimeout(() => {
          if (destroyed || !drawerOpen || !drawerHoverMode) return;
          if (!pointerInDrawer && !pointerInFab && !isDrawerFormControlFocused()) {
            scheduleDrawerHoverClose(220);
          }
        }, 40);
      });
      drawer.addEventListener('click', (ev) => {
        disarmFabDragBridge();
        if (clearMenuOpen && !ev.target?.closest?.('.ag-ann-clear-wrap')) {
          clearMenuOpen = false;
          updateClearMenuDom();
        }
      });

      const head = el('div', { class: 'ag-ann-drawer-head' });
      const titleWrap = el('div', { class: 'ag-ann-drawer-title' });
      const backBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.drawerBack });
      backBtn.appendChild(svgIcon('back', 15));
      backBtn.style.display = 'none';
      backBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        drawerSettingsOpen = false;
        updateDrawer();
      });
      const titleIconSlot = el('span', null);
      titleIconSlot.style.display = 'inline-flex';
      titleIconSlot.appendChild(svgIcon('bookmark', 15));
      const titleText = el('span', null, L.drawerTitleConv(0));
      titleWrap.append(backBtn, titleIconSlot, titleText);

      const headActs = el('div', { class: 'ag-ann-drawer-head-acts' });
      const settingsBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.drawerSettingsTitle });
      settingsBtn.appendChild(svgIcon('settings', 15));
      settingsBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        drawerSettingsOpen = !drawerSettingsOpen;
        updateDrawer();
      });
      headActs.appendChild(settingsBtn);

      const expandBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.drawerExpandTitle });
      expandBtn.appendChild(svgIcon('expand', 15));
      expandBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openWideHub();
      });
      headActs.appendChild(expandBtn);

      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.closeEsc });
      closeBtn.appendChild(svgIcon('close', 15));
      closeBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggleDrawer(false, { suppressHoverMs: 550 });
      });
      headActs.appendChild(closeBtn);
      head.append(titleWrap, headActs);

      // List View Container (persistent controls — NEVER detach buttons mid-click!)
      const listView = el('div', null);
      listView.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0;';

      const scopeBar = el('div', { class: 'ag-ann-scope-bar', role: 'tablist', 'aria-label': L.scopeAria });
      const scopeBtns = {};
      for (const sd of [
        { id: 'conv', text: L.scopeConv },
        { id: 'project', text: L.scopeProject },
        { id: 'all', text: L.scopeAll },
      ]) {
        const sb = el('button', { type: 'button', class: 'ag-ann-scope-btn' }, sd.text);
        sb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          clearMenuOpen = false;
          activeScope = sd.id;
          selectedConversationId = '';
          selectedProjectId = sd.id === 'project' ? currentProjectId || '__unassigned__' : '';
          updateDrawer(); // Immediate synchronous highlight!
          if (activeScope !== 'conv') refreshDrawerScopedAsync();
        });
        scopeBtns[sd.id] = sb;
        scopeBar.appendChild(sb);
      }

      const selectRow = el('div', { class: 'ag-ann-select-row' });

      // Persistent Subbar (penPill + clearDone button stay mounted forever!)
      const subbar = el('div', { class: 'ag-ann-drawer-subbar' });
      const penPill = el('button', {
        type: 'button',
        class: 'ag-ann-pen-pill',
        title: L.penPillTitle,
      });
      const penDot = el('span', { class: 'ag-ann-margin-dot', 'data-color': settings.defaultColor });
      const penLabel = el('span', null, '');
      penPill.append(penDot, penLabel);
      penPill.addEventListener('click', (ev) => {
        ev.stopPropagation();
        drawerSettingsOpen = true;
        updateDrawer();
      });

      const subRight = el('div', { class: 'ag-ann-subbar-right' });
      const archiveCurBtn = el('button', { type: 'button', class: 'ag-ann-subbar-btn', title: L.archiveCurTitle }, L.archiveCurBtn);
      archiveCurBtn.style.display = 'none';
      archiveCurBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!currentConvId) return;
        const meta = getConvMeta(currentConvId);
        archiveConversationWithUndo(currentConvId, !meta.convArchived);
      });
      const clearBtn = el('button', { type: 'button', class: 'ag-ann-clear-btn', title: L.clearDoneTitle }, '');
      clearBtn.style.display = 'none';
      clearBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clearResolvedWithUndo();
      });

      // Persistent Quick-Clear Dropdown (一键清空高亮 / 一键清空评论 across 本会话 / 本项目 / 全部)
      const clearWrap = el('div', { class: 'ag-ann-clear-wrap' });
      const clearMenuBtn = el('button', {
        type: 'button',
        class: 'ag-ann-clear-menu-btn',
        title: L.clearMenuTitle,
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
      });
      const clearMenuBtnLabel = el('span', null, L.clearMenuBtn);
      const clearCaret = el('span', { class: 'ag-ann-clear-caret', 'aria-hidden': 'true' }, '▾');
      clearMenuBtn.append(svgIcon('trash', 12), clearMenuBtnLabel, clearCaret);
      clearMenuBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (clearMenuBtn.disabled) return;
        clearMenuOpen = !clearMenuOpen;
        updateClearMenuDom();
      });

      const clearMenu = el('div', { class: 'ag-ann-clear-menu' });
      clearMenu.style.display = 'none';
      const clearMenuScope = el('div', { class: 'ag-ann-menu-sec' }, L.clearScopeConv);

      const clearHlItem = el('button', { type: 'button', class: 'ag-ann-clear-item', role: 'menuitem', 'data-kind': 'highlights' });
      const clearHlCopy = el('div', { class: 'ag-ann-clear-item-copy' });
      const clearHlTitle = el('span', { class: 'ag-ann-clear-item-title' }, L.clearHighlightsTitle);
      const clearHlDesc = el('span', { class: 'ag-ann-clear-item-desc' }, L.clearHighlightsDesc);
      clearHlCopy.append(clearHlTitle, clearHlDesc);
      const clearHlCnt = el('span', { class: 'ag-ann-clear-item-cnt' }, '0');
      clearHlItem.append(clearHlCopy, clearHlCnt);
      clearHlItem.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (clearHlItem.disabled) return;
        clearScopeWithUndo('highlights');
      });

      const clearCmtItem = el('button', { type: 'button', class: 'ag-ann-clear-item', role: 'menuitem', 'data-kind': 'comments' });
      const clearCmtCopy = el('div', { class: 'ag-ann-clear-item-copy' });
      const clearCmtTitle = el('span', { class: 'ag-ann-clear-item-title' }, L.clearCommentsTitle);
      const clearCmtDesc = el('span', { class: 'ag-ann-clear-item-desc' }, L.clearCommentsDesc);
      clearCmtCopy.append(clearCmtTitle, clearCmtDesc);
      const clearCmtCnt = el('span', { class: 'ag-ann-clear-item-cnt' }, '0');
      clearCmtItem.append(clearCmtCopy, clearCmtCnt);
      clearCmtItem.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (clearCmtItem.disabled) return;
        clearScopeWithUndo('comments');
      });

      clearMenu.append(clearMenuScope, clearHlItem, clearCmtItem);
      clearWrap.append(clearMenuBtn, clearMenu);
      subRight.append(archiveCurBtn, clearBtn, clearWrap);
      subbar.append(penPill, subRight);

      const tabs = el('div', { class: 'ag-ann-tabs', role: 'tablist' });
      const kindBtns = {};
      for (const td of [
        { id: 'all', text: L.tabAll },
        { id: 'comments', text: L.tabComments },
        { id: 'highlights', text: L.tabHighlights },
        { id: 'unresolved', text: L.tabOpen },
      ]) {
        const tb = el('button', { type: 'button', class: 'ag-ann-tab', role: 'tab' }, td.text);
        tb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeKind = td.id;
          updateDrawer(); // Immediate synchronous feedback!
          if (activeScope !== 'conv') refreshDrawerScopedAsync();
        });
        kindBtns[td.id] = tb;
        tabs.appendChild(tb);
      }

      const filterRow = el('div', { class: 'ag-ann-filter-row' });
      const colorChips = {};
      const colorChipLabels = {};
      const allChip = el('button', { type: 'button', class: 'ag-ann-chip' }, L.chipAll);
      allChip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        activeColorFilter = '';
        updateDrawer();
        if (activeScope !== 'conv') refreshDrawerScopedAsync();
      });
      colorChips[''] = allChip;
      filterRow.appendChild(allChip);
      for (const c of COLORS) {
        const chip = el('button', { type: 'button', class: 'ag-ann-chip' });
        const lblSpan = el('span', null, colorLabel(c.id));
        chip.append(el('span', { class: 'ag-ann-margin-dot', 'data-color': c.id }), lblSpan);
        chip.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeColorFilter = activeColorFilter === c.id ? '' : c.id;
          updateDrawer();
          if (activeScope !== 'conv') refreshDrawerScopedAsync();
        });
        colorChips[c.id] = chip;
        colorChipLabels[c.id] = lblSpan;
        filterRow.appendChild(chip);
      }

      const search = el('input', { type: 'search', class: 'ag-ann-search', placeholder: L.searchConvPh });
      search.addEventListener('input', (ev) => {
        searchQuery = ev.target.value;
        updateDrawer();
        if (activeScope !== 'conv') refreshDrawerScopedAsync();
      });

      const body = el('div', { class: 'ag-ann-drawer-body' });

      // Persistent Footer buttons (NEVER wipe textContent on update!)
      const footer = el('div', { class: 'ag-ann-drawer-foot' });
      const batchBtn = el('button', {
        type: 'button',
        class: 'ag-ann-btn ag-ann-btn-primary',
        title: L.batchBtnTitle,
      });
      const batchLabel = el('span', null, L.btnQuoteBatch(0));
      batchBtn.append(svgIcon('send', 13), batchLabel);
      batchBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (batchBtn.disabled) return;
        const list = activeScope === 'conv' ? getFilteredLocalAnnotations() : scopedHits;
        sendVisibleListToAgent(list);
      });

      const expBtn = el('button', { type: 'button', class: 'ag-ann-btn' });
      const expLabel = el('span', null, L.btnCopyMd);
      expBtn.append(svgIcon('copy', 13), expLabel);
      expBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (expBtn.disabled) return;
        copyScopedMarkdown(getEffectiveQueryParams());
      });
      footer.append(batchBtn, expBtn);

      listView.append(scopeBar, selectRow, subbar, tabs, filterRow, search, body, footer);

      // Persistent Settings Panel (mounted ONCE, never wiped on button click!)
      const settingsView = el('div', { class: 'ag-ann-settings' });
      settingsView.style.display = 'none';

      // 1. Selection Mode
      const g1 = el('div', { class: 'ag-ann-set-group' });
      const modeLabelEl = el('div', { class: 'ag-ann-set-label' }, L.setModeLabel);
      const modeDescEl = el('div', { class: 'ag-ann-set-desc' }, L.setModeDescClick);
      const seg = el('div', { class: 'ag-ann-seg2' });
      const manBtn = el('button', { type: 'button' }, L.modeClick);
      const autoBtn = el('button', { type: 'button' }, L.modeInstant);
      manBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        updateSettings({ autoHighlight: false });
      });
      autoBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        updateSettings({ autoHighlight: true });
      });
      seg.append(manBtn, autoBtn);
      g1.append(modeLabelEl, modeDescEl, seg);

      // 2. Default Color
      const g2 = el('div', { class: 'ag-ann-set-group' });
      const colorLabelEl = el('div', { class: 'ag-ann-set-label' }, L.setColorLabel);
      const cGrid = el('div', { class: 'ag-ann-color-grid' });
      const setColorOpts = {};
      const setColorLabels = {};
      for (const c of COLORS) {
        const opt = el('button', { type: 'button', class: 'ag-ann-color-opt' });
        const cName = el('span', null, colorLabel(c.id));
        opt.append(el('span', { class: 'ag-ann-swatch', 'data-color': c.id }), cName);
        opt.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ defaultColor: c.id });
        });
        setColorOpts[c.id] = opt;
        setColorLabels[c.id] = cName;
        cGrid.appendChild(opt);
      }
      g2.append(colorLabelEl, cGrid);

      // 3. Default Brush + Apply to all in chat
      const g3 = el('div', { class: 'ag-ann-set-group' });
      const brushLabelEl = el('div', { class: 'ag-ann-set-label' }, L.setBrushLabel);
      const bGrid = el('div', { class: 'ag-ann-brush-grid' });
      const setBrushCards = {};
      const setBrushNames = {};
      const setBrushSamples = {};
      for (const b of BRUSH_STYLES) {
        const card = el('button', { type: 'button', class: 'ag-ann-brush-card' });
        const nameEl = el('span', { class: 'ag-ann-brush-card-name' }, brushLabel(b.id));
        const sampleEl = el('span', { class: 'ag-ann-brush-sample', 'data-style': b.id, 'data-color': settings.defaultColor || 'amber' }, L.sampleText);
        card.append(nameEl, sampleEl);
        card.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ defaultStyle: b.id });
        });
        setBrushCards[b.id] = card;
        setBrushNames[b.id] = nameEl;
        setBrushSamples[b.id] = sampleEl;
        bGrid.appendChild(card);
      }
      const applyAllBtn = el('button', { type: 'button', class: 'ag-ann-btn', style: 'width:100%;height:34px;margin-top:2px;' }, '');
      applyAllBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (applyAllBtn.disabled) return;
        applyDefaultStyleToAllInConv();
      });
      g3.append(brushLabelEl, bGrid, applyAllBtn);

      // 4. Native Quote Sync (single full-row accessible switch button)
      const g4 = el('div', { class: 'ag-ann-set-group' });
      const quoteSyncRow = el('button', {
        type: 'button',
        class: 'ag-ann-set-row ag-ann-switch',
        role: 'switch',
        'aria-checked': 'false',
      });
      const qLeft = el('div', null);
      const quoteLabelEl = el('div', { class: 'ag-ann-set-label' }, L.setQuoteLabel);
      const quoteDescEl = el('div', { class: 'ag-ann-set-desc' }, L.setQuoteDesc);
      qLeft.append(quoteLabelEl, quoteDescEl);
      const quoteTrack = el('span', { class: 'ag-ann-switch-track', 'data-on': '0' });
      quoteTrack.appendChild(el('span', { class: 'ag-ann-switch-thumb' }));
      quoteSyncRow.append(qLeft, quoteTrack);
      quoteSyncRow.addEventListener('click', (ev) => {
        ev.stopPropagation();
        updateSettings({ syncNativeQuote: !settings.syncNativeQuote });
      });
      g4.appendChild(quoteSyncRow);

      // 5. Interface Language (Auto / 中文 / EN)
      const gLang = el('div', { class: 'ag-ann-set-group' });
      const langLabelEl = el('div', { class: 'ag-ann-set-label' }, L.setLangLabel);
      const langSeg = el('div', { class: 'ag-ann-seg3' });
      const langBtns = {};
      for (const lg of [
        { id: 'auto', text: L.langAuto },
        { id: 'zh', text: L.langZh },
        { id: 'en', text: L.langEn },
      ]) {
        const b = el('button', { type: 'button' }, lg.text);
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ language: lg.id });
        });
        langBtns[lg.id] = b;
        langSeg.appendChild(b);
      }
      gLang.append(langLabelEl, langSeg);

      // 6. Version & Auto-Update (default: auto)
      const g5 = el('div', { class: 'ag-ann-set-group' });
      const updCard = el('div', { class: 'ag-ann-upd-card' });
      const updHead = el('div', { class: 'ag-ann-upd-head' });
      const updLabelEl = el('span', { class: 'ag-ann-set-label' }, L.setUpdLabel);
      const updVerBadge = el('span', { class: 'ag-ann-upd-ver' }, `v${BOOT.version || '2.7.4'}`);
      updHead.append(updLabelEl, updVerBadge);
      const updDesc = el('div', { class: 'ag-ann-set-desc' }, L.updDescDefault);
      const updSeg = el('div', { class: 'ag-ann-seg3' });
      const updModeBtns = {};
      for (const um of [
        { id: 'auto', text: L.updAuto },
        { id: 'notify', text: L.updNotify },
        { id: 'off', text: L.updOff },
      ]) {
        const b = el('button', { type: 'button' }, um.text);
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ updateMode: um.id });
        });
        updModeBtns[um.id] = b;
        updSeg.appendChild(b);
      }
      const updActionBtn = el('button', { type: 'button', class: 'ag-ann-btn', style: 'width:100%;height:34px;' }, L.updCheck);
      updActionBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (updateBusy) return;
        updateBusy = true;
        updateSettingsInsideDrawer();
        try {
          const curL = tr();
          if (updateStatus.updateAvailable) {
            const res = await rpc.call('applyUpdate', {});
            if (res?.updated) {
              updateStatus = { ...updateStatus, updateAvailable: false, status: 'applied', latestVersion: res.toVersion, error: '' };
              showToast(curL.updApplied(res.toVersion));
            } else {
              const reason = res?.status === 'preview' ? curL.updPreviewMode : res?.error ? curL.updFailed(res.error) : curL.updNoAction;
              updateStatus = { ...updateStatus, status: res?.status || 'idle', error: res?.error || '' };
              showToast(reason);
            }
          } else {
            const res = await rpc.call('checkUpdate', { force: true });
            if (res && typeof res === 'object') {
              updateStatus = { ...updateStatus, ...res };
              const ver = res.currentVersion || BOOT.version || '2.7.4';
              if (res.updateAvailable && res.latestVersion) showToast(curL.updFound(res.latestVersion));
              else if (res.status === 'unpublished') showToast(curL.updUnpublished);
              else if (res.error) showToast(curL.updFailed(res.error));
              else showToast(curL.updUpToDate(ver));
            }
          }
        } catch (err) {
          showToast(tr().updFailed(err?.message || err));
        } finally {
          updateBusy = false;
          if (drawerOpen && drawerSettingsOpen) updateSettingsInsideDrawer();
        }
      });
      updCard.append(updHead, updDesc, updSeg, updActionBtn);
      g5.appendChild(updCard);

      settingsView.append(g1, g2, g3, g4, gLang, g5);

      drawer.append(head, listView, settingsView);
      portalEl.appendChild(drawer);
      drawerEl = drawer;
      positionDrawer();
      drawerSlots = {
        drawer,
        backBtn,
        titleIconSlot,
        titleText,
        settingsBtn,
        expandBtn,
        closeBtn,
        listView,
        settingsView,
        scopeBar,
        scopeBtns,
        selectRow,
        penPill,
        penDot,
        penLabel,
        archiveCurBtn,
        clearBtn,
        clearWrap,
        clearMenuBtn,
        clearMenuBtnLabel,
        clearMenu,
        clearMenuScope,
        clearHlItem,
        clearHlTitle,
        clearHlDesc,
        clearHlCnt,
        clearCmtItem,
        clearCmtTitle,
        clearCmtDesc,
        clearCmtCnt,
        kindBtns,
        colorChips,
        colorChipLabels,
        search,
        body,
        batchBtn,
        batchLabel,
        expBtn,
        expLabel,
        setControls: {
          modeLabelEl,
          modeDescEl,
          autoBtn,
          manBtn,
          colorLabelEl,
          setColorOpts,
          setColorLabels,
          brushLabelEl,
          setBrushCards,
          setBrushNames,
          setBrushSamples,
          applyAllBtn,
          quoteSyncRow,
          quoteLabelEl,
          quoteDescEl,
          quoteTrack,
          langLabelEl,
          langBtns,
          updLabelEl,
          updVerBadge,
          updDesc,
          updModeBtns,
          updActionBtn,
        },
      };
    }

    function updateSettingsInsideDrawer() {
      const sc = drawerSlots?.setControls;
      if (!sc) return;
      const L = tr();
      sc.modeLabelEl.textContent = L.setModeLabel;
      sc.modeDescEl.textContent = settings.autoHighlight ? L.setModeDescInstant : L.setModeDescClick;
      sc.manBtn.textContent = L.modeClick;
      sc.autoBtn.textContent = L.modeInstant;
      sc.autoBtn.setAttribute('data-active', settings.autoHighlight ? '1' : '0');
      sc.manBtn.setAttribute('data-active', !settings.autoHighlight ? '1' : '0');

      sc.colorLabelEl.textContent = L.setColorLabel;
      for (const [cid, opt] of Object.entries(sc.setColorOpts)) {
        opt.setAttribute('data-active', settings.defaultColor === cid ? '1' : '0');
        sc.setColorLabels[cid].textContent = colorLabel(cid);
      }

      sc.brushLabelEl.textContent = L.setBrushLabel;
      for (const [bid, card] of Object.entries(sc.setBrushCards)) {
        card.setAttribute('data-active', settings.defaultStyle === bid ? '1' : '0');
        sc.setBrushNames[bid].textContent = brushLabel(bid);
        sc.setBrushSamples[bid].textContent = L.sampleText;
        sc.setBrushSamples[bid].setAttribute('data-color', settings.defaultColor || 'amber');
      }
      sc.applyAllBtn.textContent = L.applyAllBtn(brushLabel(settings.defaultStyle));
      sc.applyAllBtn.disabled = annotations.length === 0;

      sc.quoteLabelEl.textContent = L.setQuoteLabel;
      sc.quoteDescEl.textContent = L.setQuoteDesc;
      sc.quoteSyncRow.setAttribute('aria-checked', settings.syncNativeQuote ? 'true' : 'false');
      sc.quoteTrack.setAttribute('data-on', settings.syncNativeQuote ? '1' : '0');

      sc.langLabelEl.textContent = L.setLangLabel;
      sc.langBtns.auto.textContent = L.langAuto;
      sc.langBtns.zh.textContent = L.langZh;
      sc.langBtns.en.textContent = L.langEn;
      const langPref = settings.language || 'auto';
      for (const [lid, btn] of Object.entries(sc.langBtns)) {
        btn.setAttribute('data-active', langPref === lid ? '1' : '0');
      }

      sc.updLabelEl.textContent = L.setUpdLabel;
      sc.updModeBtns.auto.textContent = L.updAuto;
      sc.updModeBtns.notify.textContent = L.updNotify;
      sc.updModeBtns.off.textContent = L.updOff;
      for (const [mid, btn] of Object.entries(sc.updModeBtns)) {
        btn.setAttribute('data-active', (settings.updateMode || 'auto') === mid ? '1' : '0');
      }
      const curVer = updateStatus.currentVersion || BOOT.version || '2.7.4';
      sc.updVerBadge.textContent = updateStatus.updateAvailable ? `v${curVer} → v${updateStatus.latestVersion}` : `v${curVer}`;
      if (updateStatus.status === 'applied' && updateStatus.latestVersion) {
        sc.updDesc.textContent = L.updApplied(updateStatus.latestVersion);
      } else if (updateStatus.updateAvailable && updateStatus.latestVersion) {
        sc.updDesc.textContent = L.updDescAvailable(updateStatus.latestVersion);
      } else if (updateStatus.status === 'unpublished') {
        sc.updDesc.textContent = L.updUnpublished;
      } else if (updateStatus.status === 'preview') {
        sc.updDesc.textContent = L.updPreviewMode;
      } else if (updateStatus.error) {
        sc.updDesc.textContent = L.updFailed(updateStatus.error);
      } else if (updateStatus.status === 'up-to-date') {
        sc.updDesc.textContent = L.updUpToDate(curVer);
      } else {
        sc.updDesc.textContent = L.updDescDefault;
      }
      sc.updActionBtn.disabled = updateBusy;
      sc.updActionBtn.textContent = updateBusy
        ? L.updBusy
        : updateStatus.updateAvailable
          ? L.updNow(updateStatus.latestVersion)
          : L.updCheck;
    }

    function updateDrawer() {
      if (!portalEl || !drawerOpen) return;
      ensureDrawerShell();
      positionDrawer();
      const L = tr();
      const s = drawerSlots;
      const isConvScope = activeScope === 'conv';
      const unresolvedCount = annotations.filter((a) => !a.resolved).length;
      const resolvedCount = annotations.length - unresolvedCount;

      s.drawer.setAttribute('aria-label', L.drawerAria);
      s.backBtn.title = L.drawerBack;
      s.settingsBtn.title = L.drawerSettingsTitle;
      s.expandBtn.title = L.drawerExpandTitle;
      s.closeBtn.title = L.closeEsc;

      s.backBtn.style.display = drawerSettingsOpen ? 'inline-flex' : 'none';
      s.titleIconSlot.style.display = drawerSettingsOpen ? 'none' : 'inline-flex';
      s.titleText.textContent = drawerSettingsOpen
        ? L.drawerTitleSettings
        : isConvScope
          ? L.drawerTitleConv(annotations.length)
          : activeScope === 'project'
            ? L.drawerTitleProject(scopedHits.length)
            : L.drawerTitleAll(scopedHits.length);
      s.settingsBtn.setAttribute('data-active', drawerSettingsOpen ? '1' : '0');

      if (drawerSettingsOpen) {
        clearMenuOpen = false;
        s.clearMenu.style.display = 'none';
        s.clearMenu.removeAttribute('role');
        s.clearMenuBtn.setAttribute('aria-expanded', 'false');
        s.listView.style.display = 'none';
        s.settingsView.style.display = 'flex';
        updateSettingsInsideDrawer();
        return;
      }

      s.settingsView.style.display = 'none';
      s.listView.style.display = 'flex';

      s.scopeBar.setAttribute('aria-label', L.scopeAria);
      s.scopeBtns.conv.textContent = L.scopeConv;
      s.scopeBtns.project.textContent = L.scopeProject;
      s.scopeBtns.all.textContent = L.scopeAll;
      for (const [id, btn] of Object.entries(s.scopeBtns)) {
        btn.setAttribute('data-active', activeScope === id ? '1' : '0');
        btn.title = id === 'project' && currentProjectName ? L.scopeProjectTip(currentProjectName) : '';
      }

      // Progressive selects (hidden in conv scope)
      s.selectRow.textContent = '';
      if (isConvScope) {
        s.selectRow.style.display = 'none';
      } else {
        s.selectRow.style.display = 'flex';
        if (activeScope === 'all') {
          const projSel = el('select', { class: 'ag-ann-select', 'aria-label': L.projFilterAria });
          projSel.appendChild(el('option', { value: '' }, L.allProjectsOpt(projectsTree.projects.length)));
          for (const p of projectsTree.projects) {
            const opt = el('option', { value: p.projectId }, `${p.projectName} (${p.annotationCount})`);
            if (p.projectId === selectedProjectId) opt.selected = true;
            projSel.appendChild(opt);
          }
          projSel.addEventListener('change', () => {
            selectedProjectId = projSel.value;
            selectedConversationId = '';
            try { projSel.blur(); } catch {}
            refreshDrawerScopedAsync();
          });
          s.selectRow.appendChild(projSel);
        }

        const convOptions = [];
        for (const p of projectsTree.projects) {
          if (activeScope === 'project') {
            const targetPid = selectedProjectId || currentProjectId || '__unassigned__';
            if (p.projectId !== targetPid) continue;
          } else if (selectedProjectId && p.projectId !== selectedProjectId) {
            continue;
          }
          for (const c of p.conversations) convOptions.push(c);
        }
        const convSel = el('select', { class: 'ag-ann-select', 'aria-label': L.convFilterAria });
        convSel.appendChild(el('option', { value: '' }, L.allConvsOpt(convOptions.length)));
        for (const c of convOptions) {
          const opt = el('option', { value: c.conversationId }, `${c.conversationTitle} (${c.annotationCount})`);
          if (c.conversationId === selectedConversationId) opt.selected = true;
          convSel.appendChild(opt);
        }
        convSel.addEventListener('change', () => {
          selectedConversationId = convSel.value;
          try { convSel.blur(); } catch {}
          refreshDrawerScopedAsync();
        });
        s.selectRow.appendChild(convSel);
      }

      // Persistent Subbar in-place update (ZERO button detachment!)
      s.penPill.title = L.penPillTitle;
      s.penDot.setAttribute('data-color', settings.defaultColor);
      s.penLabel.textContent = settings.autoHighlight
        ? L.subbarInstant(brushLabel(settings.defaultStyle))
        : L.subbarClick(brushLabel(settings.defaultStyle));
      const curMeta = getConvMeta(currentConvId);
      if (isConvScope && annotations.length > 0) {
        s.archiveCurBtn.textContent = curMeta.convArchived ? L.unarchiveCurBtn : L.archiveCurBtn;
        s.archiveCurBtn.title = curMeta.convArchived ? L.unarchiveCurTitle : L.archiveCurTitle;
        s.archiveCurBtn.setAttribute('data-active', curMeta.convArchived ? '1' : '0');
        s.archiveCurBtn.style.display = 'inline-flex';
      } else {
        s.archiveCurBtn.style.display = 'none';
      }
      s.clearBtn.title = L.clearDoneTitle;
      if (isConvScope && resolvedCount > 0) {
        s.clearBtn.textContent = L.clearDoneBtn(resolvedCount);
        s.clearBtn.style.display = 'inline-flex';
      } else {
        s.clearBtn.style.display = 'none';
      }
      updateClearMenuDom();

      // Tabs & Color chips (in-place attribute update = ZERO jitter!)
      s.kindBtns.all.textContent = L.tabAll;
      s.kindBtns.comments.textContent = L.tabComments;
      s.kindBtns.highlights.textContent = L.tabHighlights;
      s.kindBtns.unresolved.textContent = isConvScope && unresolvedCount > 0 ? L.tabOpenN(unresolvedCount) : L.tabOpen;
      s.kindBtns.all.setAttribute('data-active', activeKind === 'all' ? '1' : '0');
      s.kindBtns.comments.setAttribute('data-active', activeKind === 'comments' ? '1' : '0');
      s.kindBtns.highlights.setAttribute('data-active', activeKind === 'highlights' ? '1' : '0');
      s.kindBtns.unresolved.setAttribute('data-active', activeKind === 'unresolved' ? '1' : '0');

      s.colorChips[''].textContent = L.chipAll;
      for (const [cid, chip] of Object.entries(s.colorChips)) {
        chip.setAttribute('data-active', activeColorFilter === cid ? '1' : '0');
        if (cid && s.colorChipLabels[cid]) s.colorChipLabels[cid].textContent = colorLabel(cid);
      }

      s.search.placeholder = isConvScope ? L.searchConvPh : L.searchGlobalPh;
      if (s.search.value !== searchQuery) s.search.value = searchQuery;

      // Update list body while preserving scrollTop!
      const prevScroll = s.body.scrollTop;
      s.body.textContent = '';
      const list = isConvScope ? getFilteredLocalAnnotations() : scopedHits;
      if (list.length === 0) {
        s.body.appendChild(
          el(
            'div',
            { class: 'ag-ann-empty' },
            !isConvScope
              ? L.emptyScoped
              : searchQuery.trim()
                ? L.emptySearch
                : settings.autoHighlight
                  ? L.emptyInstantMode(brushLabel(settings.defaultStyle))
                  : L.emptyClickMode(brushLabel(settings.defaultStyle))
          )
        );
      } else {
        renderGroupedCards(s.body, list, {
          groupByConv: !isConvScope && !selectedConversationId,
          onToggleGroup: updateDrawer,
        });
      }
      s.body.scrollTop = prevScroll;

      // Persistent Footer buttons in-place update (ZERO inner DOM wipe!)
      s.batchBtn.title = L.batchBtnTitle;
      s.batchLabel.textContent = L.btnQuoteBatch(list.length);
      s.batchBtn.disabled = list.length === 0;
      s.expLabel.textContent = isConvScope ? L.btnCopyMd : L.btnExportMd;
      s.expBtn.disabled = list.length === 0;
    }

    function toggleDrawer(force, opts = {}) {
      const nextOpen = force !== undefined ? Boolean(force) : !drawerOpen;
      clearDrawerHoverOpenTimer();
      clearDrawerHoverCloseTimer();
      if (drawerSettleTimer) {
        clearTimeout(drawerSettleTimer);
        drawerSettleTimer = null;
      }

      if (nextOpen) {
        const wasOpen = drawerOpen;
        drawerOpen = true;
        drawerHoverMode = Boolean(opts.hover);
        // FAB transitions to pointer-events: none while Drawer is open; clear pointerInFab so it never gets stuck true
        pointerInFab = false;
        if (drawerHoverMode) {
          drawerHoverOpenedAt = Date.now();
          // Cursor triggered hover on FAB which sits inside the drawer's top-right region
          pointerInDrawer = true;
        }
        ensureDrawerShell();
        positionDrawer();
        updateDrawer();
        if (!wasOpen && drawerEl) {
          // Commit closed resting position & edge transform with transition: none before animating open,
          // so switching dock edges (e.g. right -> left) always springs cleanly from the new edge.
          if (drawerEl.getAttribute('data-open') !== '1') {
            drawerEl.setAttribute('data-settled', '1');
            void drawerEl.offsetWidth;
          }
          drawerEl.setAttribute('data-settled', '0');
          drawerEl.setAttribute('data-open', '1');
        }
        if (fabEl) fabEl.setAttribute('data-drawer-open', '1');
        if (opts.fromFabHover && drawerHoverMode) {
          armFabDragBridge();
        } else {
          disarmFabDragBridge();
        }
        if (activeScope !== 'conv') refreshDrawerScopedAsync();
      } else {
        drawerOpen = false;
        drawerHoverMode = false;
        pointerInDrawer = false;
        clearMenuOpen = false;
        disarmFabDragBridge();
        if (opts.suppressHoverMs > 0) {
          suppressHoverOpenUntil = Date.now() + Number(opts.suppressHoverMs);
        }
        if (fabEl) fabEl.setAttribute('data-drawer-open', '0');
        if (drawerEl) {
          if (drawerSlots?.clearMenu) {
            drawerSlots.clearMenu.style.display = 'none';
            drawerSlots.clearMenu.removeAttribute('role');
          }
          if (drawerSlots?.clearMenuBtn) drawerSlots.clearMenuBtn.setAttribute('aria-expanded', 'false');
          drawerEl.setAttribute('data-settled', '0');
          drawerEl.setAttribute('data-open', '0');
          drawerSettleTimer = setTimeout(() => {
            drawerSettleTimer = null;
            if (!drawerOpen && drawerEl) {
              drawerEl.setAttribute('data-settled', '1');
              drawerSettingsOpen = false;
            }
          }, 250);
        } else {
          drawerSettingsOpen = false;
        }
      }
    }

    // ==================== PERSISTENT ZERO-JITTER WIDE HUB ====================
    function ensureHubShell() {
      if (hubBackdropEl && hubSlots) return;
      const L = tr();
      const backdrop = el('div', { class: 'ag-ann-hub-backdrop ag-ann-enter', role: 'dialog', 'aria-modal': 'true', 'aria-label': L.hubTitle });
      backdrop.addEventListener('animationend', () => backdrop.classList.remove('ag-ann-enter'), { once: true });
      backdrop.addEventListener('mousedown', (ev) => {
        if (ev.target === backdrop) closeWideHub();
      });

      const hub = el('div', { class: 'ag-ann-hub ag-ann-glass' });
      const top = el('div', { class: 'ag-ann-hub-top' });
      const titleWrap = el('div', { class: 'ag-ann-hub-title' });
      titleWrap.appendChild(svgIcon('bookmark', 16));
      const titleText = el('span', null, L.hubTitle);
      titleWrap.appendChild(titleText);
      const statsSpan = el('span', { class: 'ag-ann-hub-stats' }, '');
      titleWrap.appendChild(statsSpan);
      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: L.closeEsc });
      closeBtn.appendChild(svgIcon('close', 15));
      closeBtn.addEventListener('click', closeWideHub);
      top.append(titleWrap, closeBtn);

      const body = el('div', { class: 'ag-ann-hub-body' });
      const nav = el('nav', { class: 'ag-ann-hub-nav', 'aria-label': L.hubNavAria });
      const main = el('div', { class: 'ag-ann-hub-main' });

      const bar = el('div', { class: 'ag-ann-hub-toolbar' });
      const tabs = el('div', { class: 'ag-ann-tabs', role: 'tablist' });
      const kindBtns = {};
      for (const td of [
        { id: 'all', text: L.tabAll },
        { id: 'comments', text: L.tabComments },
        { id: 'highlights', text: L.tabHighlights },
        { id: 'unresolved', text: L.tabOpen },
      ]) {
        const tb = el('button', { type: 'button', class: 'ag-ann-tab' }, td.text);
        tb.addEventListener('click', async () => {
          activeKind = td.id;
          await loadScopedData();
          updateWideHub();
        });
        kindBtns[td.id] = tb;
        tabs.appendChild(tb);
      }

      const search = el('input', { type: 'search', class: 'ag-ann-search', placeholder: L.searchGlobalPh });
      search.addEventListener('input', async (ev) => {
        searchQuery = ev.target.value;
        await loadScopedData();
        updateWideHub();
      });

      const expBtn = el('button', { type: 'button', class: 'ag-ann-btn' });
      const sendBtn = el('button', { type: 'button', class: 'ag-ann-btn ag-ann-btn-primary' });
      bar.append(tabs, search, expBtn, sendBtn);

      const cRow = el('div', { class: 'ag-ann-filter-row' });
      cRow.style.padding = '8px 16px 2px';
      const colorChips = {};
      const colorChipLabels = {};
      const cAll = el('button', { type: 'button', class: 'ag-ann-chip' }, L.chipAllShort);
      cAll.addEventListener('click', async () => {
        activeColorFilter = '';
        await loadScopedData();
        updateWideHub();
      });
      colorChips[''] = cAll;
      cRow.appendChild(cAll);
      for (const c of COLORS) {
        const chip = el('button', { type: 'button', class: 'ag-ann-chip' });
        const cSpan = el('span', null, colorLabel(c.id));
        chip.append(el('span', { class: 'ag-ann-margin-dot', 'data-color': c.id }), cSpan);
        chip.addEventListener('click', async () => {
          activeColorFilter = activeColorFilter === c.id ? '' : c.id;
          await loadScopedData();
          updateWideHub();
        });
        colorChips[c.id] = chip;
        colorChipLabels[c.id] = cSpan;
        cRow.appendChild(chip);
      }

      const listEl = el('div', { class: 'ag-ann-hub-list' });
      main.append(bar, cRow, listEl);
      body.append(nav, main);
      hub.append(top, body);
      backdrop.appendChild(hub);
      portalEl.appendChild(backdrop);

      hubBackdropEl = backdrop;
      hubSlots = { backdrop, titleText, statsSpan, closeBtn, nav, kindBtns, search, expBtn, sendBtn, colorChips, colorChipLabels, listEl };
    }

    function updateWideHub() {
      if (!portalEl || !hubOpen) return;
      ensureHubShell();
      const L = tr();
      const s = hubSlots;
      const totals = projectsTree.totals || { annotationCount: 0, commentCount: 0, unresolvedCount: 0 };
      s.backdrop.setAttribute('aria-label', L.hubTitle);
      s.titleText.textContent = L.hubTitle;
      s.closeBtn.title = L.closeEsc;
      s.nav.setAttribute('aria-label', L.hubNavAria);
      s.statsSpan.textContent = L.hubStats(totals.annotationCount, totals.commentCount, totals.unresolvedCount);

      const prevNavScroll = s.nav.scrollTop;
      s.nav.textContent = '';

      const isAllSelected = activeScope === 'all' && !selectedProjectId && !selectedConversationId;
      const allBtn = el('button', { type: 'button', class: 'ag-ann-nav-item', 'data-active': isAllSelected ? '1' : '0' });
      allBtn.appendChild(el('span', { class: 'ag-ann-nav-label' }, L.hubAll));
      allBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(totals.annotationCount)));
      allBtn.addEventListener('click', async () => {
        activeScope = 'all';
        selectedProjectId = '';
        selectedConversationId = '';
        await loadScopedData();
        updateWideHub();
      });
      s.nav.appendChild(allBtn);

      if (currentConvId) {
        const isCurSelected = activeScope === 'conv' || selectedConversationId === currentConvId;
        const curBtn = el('button', { type: 'button', class: 'ag-ann-nav-item', 'data-active': isCurSelected ? '1' : '0' });
        const lbl = el('span', { class: 'ag-ann-nav-label' });
        lbl.appendChild(el('span', { class: 'ag-ann-cur-tag' }, L.hubNowTag));
        lbl.appendChild(el('span', null, getConversationTitle() || L.hubCurrentConv));
        curBtn.appendChild(lbl);
        curBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(annotations.length)));
        curBtn.addEventListener('click', async () => {
          activeScope = 'conv';
          selectedProjectId = '';
          selectedConversationId = currentConvId;
          await loadScopedData();
          updateWideHub();
        });
        s.nav.appendChild(curBtn);
      }

      if (projectsTree.projects.length > 0) {
        const archivedNavItems = [];
        let hasActiveProjectSection = false;
        for (const p of projectsTree.projects) {
          const activeConvs = (p.conversations || []).filter((c) => !c.convArchived);
          const archConvs = (p.conversations || []).filter((c) => c.convArchived);
          for (const ac of archConvs) archivedNavItems.push({ ...ac, projectId: p.projectId, projectName: p.projectName });
          if (activeConvs.length === 0) continue;

          if (!hasActiveProjectSection) {
            s.nav.appendChild(el('div', { class: 'ag-ann-nav-section' }, L.hubProjectsSec));
            hasActiveProjectSection = true;
          }
          const projActive = activeScope !== 'conv' && selectedProjectId === p.projectId && !selectedConversationId;
          const pBtn = el('button', { type: 'button', class: 'ag-ann-nav-item', 'data-active': projActive ? '1' : '0' });
          const pLbl = el('span', { class: 'ag-ann-nav-label', title: p.projectName });
          pLbl.appendChild(svgIcon('folder', 13));
          pLbl.appendChild(el('span', null, p.projectName));
          pBtn.appendChild(pLbl);
          pBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(p.activeAnnotationCount ?? p.annotationCount)));
          pBtn.addEventListener('click', async () => {
            activeScope = 'all';
            selectedProjectId = p.projectId;
            selectedConversationId = '';
            await loadScopedData();
            updateWideHub();
          });
          s.nav.appendChild(pBtn);

          for (const c of activeConvs) {
            const cActive = selectedConversationId === c.conversationId && activeScope !== 'conv';
            const cBtn = el('button', {
              type: 'button',
              class: 'ag-ann-nav-item',
              'data-sub': '1',
              'data-active': cActive ? '1' : '0',
            });
            const cLbl = el('span', { class: 'ag-ann-nav-label', title: c.conversationTitle });
            if (c.conversationId === currentConvId) cLbl.appendChild(el('span', { class: 'ag-ann-cur-tag' }, L.hubNowTag));
            cLbl.appendChild(el('span', null, c.conversationTitle));
            cBtn.appendChild(cLbl);
            cBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(c.annotationCount)));
            cBtn.addEventListener('click', async () => {
              activeScope = 'all';
              selectedProjectId = p.projectId;
              selectedConversationId = c.conversationId;
              await loadScopedData();
              updateWideHub();
            });
            s.nav.appendChild(cBtn);
          }
        }

        if (archivedNavItems.length > 0) {
          const archSelected = archivedNavItems.some((c) => c.conversationId === selectedConversationId);
          const openArchNav = hubNavArchiveOpen || archSelected;
          const toggleArch = el('button', { type: 'button', class: 'ag-ann-nav-item ag-ann-nav-arch-toggle' });
          const tLbl = el('span', { class: 'ag-ann-nav-label' });
          tLbl.append(svgIcon('archive', 13), el('span', null, `${openArchNav ? '▾' : '▸'} ${L.archiveNavTitle(archivedNavItems.length)}`));
          toggleArch.appendChild(tLbl);
          toggleArch.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(archivedNavItems.reduce((sum, x) => sum + x.annotationCount, 0))));
          toggleArch.addEventListener('click', () => {
            hubNavArchiveOpen = !openArchNav;
            updateWideHub();
          });
          s.nav.appendChild(toggleArch);

          if (openArchNav) {
            for (const c of archivedNavItems) {
              const cActive = selectedConversationId === c.conversationId && activeScope !== 'conv';
              const cBtn = el('button', {
                type: 'button',
                class: 'ag-ann-nav-item',
                'data-sub': '1',
                'data-active': cActive ? '1' : '0',
              });
              const cLbl = el('span', { class: 'ag-ann-nav-label', title: `${c.projectName} / ${c.conversationTitle}` });
              if (c.hostStatus === 'deleted') {
                cLbl.appendChild(el('span', { class: 'ag-ann-status-pill', 'data-status': 'deleted' }, L.badgeDeleted));
              }
              cLbl.appendChild(el('span', null, c.conversationTitle));
              cBtn.appendChild(cLbl);
              cBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(c.annotationCount)));
              cBtn.addEventListener('click', async () => {
                activeScope = 'all';
                selectedProjectId = c.projectId;
                selectedConversationId = c.conversationId;
                await loadScopedData();
                updateWideHub();
              });
              s.nav.appendChild(cBtn);
            }
          }
        }
      }
      s.nav.scrollTop = prevNavScroll;

      s.kindBtns.all.textContent = L.tabAll;
      s.kindBtns.comments.textContent = L.tabComments;
      s.kindBtns.highlights.textContent = L.tabHighlights;
      s.kindBtns.unresolved.textContent = L.tabOpen;
      for (const [id, tb] of Object.entries(s.kindBtns)) {
        tb.setAttribute('data-active', activeKind === id ? '1' : '0');
      }
      s.colorChips[''].textContent = L.chipAllShort;
      for (const [cid, chip] of Object.entries(s.colorChips)) {
        chip.setAttribute('data-active', activeColorFilter === cid ? '1' : '0');
        if (cid && s.colorChipLabels[cid]) s.colorChipLabels[cid].textContent = colorLabel(cid);
      }
      s.search.placeholder = L.searchGlobalPh;
      if (s.search.value !== searchQuery) s.search.value = searchQuery;

      const list = activeScope === 'conv' ? getFilteredLocalAnnotations() : scopedHits;
      s.expBtn.textContent = '';
      s.expBtn.appendChild(svgIcon('copy', 12));
      s.expBtn.appendChild(el('span', null, L.btnExportMdN(list.length)));
      s.expBtn.disabled = list.length === 0;
      s.expBtn.onclick = () => copyScopedMarkdown(getEffectiveQueryParams());

      s.sendBtn.textContent = '';
      s.sendBtn.appendChild(svgIcon('send', 12));
      s.sendBtn.appendChild(el('span', null, L.btnQuoteBatch(list.length)));
      s.sendBtn.disabled = list.length === 0;
      s.sendBtn.onclick = () => {
        closeWideHub();
        sendVisibleListToAgent(list);
      };

      const prevListScroll = s.listEl.scrollTop;
      s.listEl.textContent = '';
      if (list.length === 0) {
        s.listEl.appendChild(el('div', { class: 'ag-ann-empty' }, L.emptyScoped));
      } else {
        renderGroupedCards(s.listEl, list, {
          groupByConv: activeScope !== 'conv' && !selectedConversationId,
          onToggleGroup: updateWideHub,
        });
      }
      s.listEl.scrollTop = prevListScroll;
    }

    async function openWideHub(initialScope = null) {
      if (drawerOpen) toggleDrawer(false, { suppressHoverMs: 300 });
      closeToolbar();
      closePopover();
      clearHoverFocus();
      if (initialScope) {
        activeScope = initialScope;
        if (initialScope === 'all') {
          selectedProjectId = '';
          selectedConversationId = '';
        } else if (initialScope === 'project') {
          selectedProjectId = currentProjectId || '__unassigned__';
          selectedConversationId = '';
        }
      } else if (activeScope === 'conv') {
        selectedProjectId = '';
        selectedConversationId = '';
        activeScope = 'all';
      }
      hubOpen = true;
      await loadScopedData();
      if (hubOpen) updateWideHub();
    }

    function closeWideHub() {
      hubOpen = false;
      if (hubBackdropEl) {
        hubBackdropEl.remove();
        hubBackdropEl = null;
        hubSlots = null;
      }
    }

    function captureCurrentSelection() {
      const sel = win.getSelection?.();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
      const text = String(sel.toString() || '').trim();
      if (text.length < 2) return null;
      const range = sel.getRangeAt(0);
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      const endEl = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
      if (!startEl || !endEl) return null;

      let pane = findPaneForNode(startEl);
      if (!pane || !pane.convEl) {
        const fallbackConv = getConversationRoot(activePaneEl);
        if (!fallbackConv || !fallbackConv.contains(startEl) || !fallbackConv.contains(endEl)) return null;
        pane = { convEl: fallbackConv, conversationId: getConversationId(fallbackConv) };
      } else if (!pane.convEl.contains(startEl) || !pane.convEl.contains(endEl)) {
        return null;
      }

      if (startEl.closest?.(EDITABLE_SEL) || endEl.closest?.(EDITABLE_SEL)) return null;
      if (startEl.closest?.(QUOTE_PILL_SEL) || endEl.closest?.(QUOTE_PILL_SEL)) return null;
      if (isInsideOwnUi(startEl) || isInsideOwnUi(endEl)) return null;

      const anchor = Anchor.captureAnchorFromRange(range, pane.convEl);
      if (!anchor) return null;
      const rect = pickBestSelectionRect(range);
      if (!rect || (rect.width === 0 && rect.height === 0)) return null;
      return {
        range: range.cloneRange(),
        anchor,
        rect,
        conversationId: pane.conversationId || currentConvId,
        convEl: pane.convEl,
      };
    }

    async function handleSelectionSettled(fromKeyboard = false, fromMultiClick = false) {
      if (destroyed || hubOpen) return;
      const captured = captureCurrentSelection();
      if (!captured) {
        closeToolbar();
        return;
      }
      const targetPane = visiblePanes.find((p) => p.convEl === captured.convEl);
      if (targetPane) activatePane(targetPane);
      const targetCid = captured.conversationId || currentConvId;

      if (settings.autoHighlight && !fromKeyboard && !fromMultiClick) {
        // Avoid duplicating an already-highlighted exact span; open its Popover instead!
        const dup = getAnnotationsForConv(targetCid).find(
          (a) =>
            a.anchor?.exact === captured.anchor.exact &&
            Math.abs((a.anchor?.textOffset ?? -1) - (captured.anchor.textOffset ?? -1)) <= 4
        );
        if (dup) {
          try {
            win.getSelection?.()?.removeAllRanges?.();
          } catch {}
          openExistingPopover(dup, captured.rect, { conversationId: targetCid, convEl: captured.convEl });
          return;
        }
        pendingSelection = captured;
        lastAutoHighlightTs = Date.now();
        cancelInFlightAuto = false;
        await createFromPending(settings.defaultColor, '', { style: settings.defaultStyle, autoMode: true });
        return;
      }
      openToolbarForSelection(captured);
    }

    // Passive, non-intrusive fallback jump when clicking a Quote pill whose native scroll didn't move
    function handleQuotePillFallbackJump(pillEl) {
      const pane = findPaneForNode(pillEl) || getActivePane();
      const conv = pane?.convEl || getConversationRoot(activePaneEl);
      if (!conv) return;
      const beforeSnaps = collectScrollSnapshot(conv);
      const beforeWinY = win.scrollY || 0;
      const pillText = extractQuotePillContent(pillEl);
      if (!pillText || pillText.length < 2) return;

      // Strip legacy `[重点]` / `[Key]` prefix and optional fenced code wrapper so both old & code pills jump cleanly!
      let cleaned = pillText.replace(/^\[(?:重点|确认|待查|问题|Key|OK|Check|Issue)(?:\s*·[^\]]+)?\]\s*\n?/, '').trim();
      cleaned = cleaned.replace(/^```[a-zA-Z0-9_+-]*\n([\s\S]*?)\n```$/, '$1').trim();
      if (!cleaned) return;

      const paneEntries = pane?.resolvedEntries || resolvedEntries;

      setTimeout(() => {
        if (destroyed) return;
        // If Antigravity's native Quote jump ALREADY scrolled ANY container or window, do NOTHING!
        if (Math.abs((win.scrollY || 0) - beforeWinY) > 12) return;
        for (const s of beforeSnaps) {
          if (Math.abs((s.node.scrollTop ?? 0) - s.top) > 12) return;
        }

        // 1. Prefer matching an already-anchored annotation in this pane
        const matchedEntry = paneEntries.find(
          (e) =>
            e.annotation.anchor?.exact === cleaned ||
            (cleaned.length >= 6 && e.annotation.anchor?.exact?.includes(cleaned)) ||
            (e.annotation.anchor?.exact?.length >= 6 && cleaned.includes(e.annotation.anchor.exact))
        );
        if (matchedEntry?.range) {
          jumpToRange(matchedEntry.range);
          return;
        }

        // 2. Fallback: search this pane's DOM top-down (skipping text inside the clicked pill itself!)
        const idx = Anchor.buildTextIndex(conv);
        const range = Anchor.resolveAnchorToRange({ exact: cleaned, prefix: '', suffix: '', textOffset: -1 }, idx, doc);
        if (range) {
          const holder = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
          if (holder && !pillEl.contains(holder) && !holder.closest?.(QUOTE_PILL_SEL)) {
            jumpToRange(range);
          }
        }
      }, 160);
    }

    async function syncConversation(force = false) {
      if (destroyed) return;
      const roots = getVisibleConversationRoots();
      const prevByEl = new Map(visiblePanes.map((p) => [p.convEl, p]));

      // Determine active pane: respect explicit host focus change; otherwise preserve user's last interacted pane
      let nextActiveEl = activePaneEl && roots.includes(activePaneEl) ? activePaneEl : null;
      const focusedConv = doc.querySelector('[data-tiling-pane][data-focused="true"] [data-testid="conversation-view"]');
      if (focusedConv && roots.includes(focusedConv) && (focusedConv !== lastFocusedConvEl || !nextActiveEl)) {
        nextActiveEl = focusedConv;
      }
      lastFocusedConvEl = focusedConv && roots.includes(focusedConv) ? focusedConv : null;
      if (!nextActiveEl) {
        nextActiveEl = getConversationRoot(null);
      }

      const nextPanes = roots.map((convEl) => {
        const cid = getConversationIdForRoot(convEl, roots.length);
        const proj = getProjectMetaForRoot(convEl);
        const prev = prevByEl.get(convEl);
        return {
          convEl,
          paneEl: getPaneContainer(convEl),
          conversationId: cid,
          title: getConversationTitleForRoot(convEl, cid),
          projectId: proj.projectId,
          projectName: proj.projectName,
          resolvedEntries: prev && prev.conversationId === cid ? prev.resolvedEntries : [],
          lastFullReanchorTs: prev && prev.conversationId === cid ? prev.lastFullReanchorTs || 0 : 0,
          lastChildCount: prev && prev.conversationId === cid ? prev.lastChildCount ?? -1 : -1,
        };
      });

      const activePane = nextPanes.find((p) => p.convEl === nextActiveEl) || nextPanes[0] || null;
      const nextCid = activePane?.conversationId || '';
      const layoutSig = `${nextPanes.map((p) => p.conversationId).join('|')}::${nextCid}::${nextPanes.length}`;
      const mountedCids = Array.from(new Set(nextPanes.map((p) => p.conversationId).filter(Boolean)));
      const needsFetchCids = force
        ? mountedCids
        : mountedCids.filter(
            (cid) =>
              !convAnnotationsById.has(cid) ||
              (pendingJump &&
                pendingJump.conversationId === cid &&
                !getAnnotationsForConv(cid).some((a) => a.id === pendingJump.annotation.id))
          );

      const domChanged =
        nextPanes.length !== visiblePanes.length ||
        nextPanes.some((p, idx) => visiblePanes[idx]?.convEl !== p.convEl || visiblePanes[idx]?.conversationId !== p.conversationId);

      visiblePanes = nextPanes;
      activePaneEl = activePane?.convEl || null;
      currentProjectId = activePane?.projectId || '';
      currentProjectName = activePane?.projectName || '';

      if (!force && !domChanged && layoutSig === lastLayoutSig && needsFetchCids.length === 0) {
        return;
      }

      const activeChanged = nextCid !== currentConvId;
      currentConvId = nextCid;
      lastLayoutSig = layoutSig;

      if (activeChanged) {
        closeToolbar();
        closePopover();
        clearHoverFocus();
      }
      observeConversationDom();

      if (mountedCids.length === 0) {
        annotations = [];
        resolvedEntries = [];
        allResolvedEntries = [];
        clearHighlightBuckets();
        if (paintLayerEl) {
          paintLayerEl.textContent = '';
          paintLayerEl.style.display = 'none';
        }
        renderFab();
        renderMarginBadges();
        if (drawerOpen) updateDrawer();
        return;
      }

      if (needsFetchCids.length > 0) {
        const reqId = ++syncSeq;
        await Promise.all(
          needsFetchCids.map(async (cid) => {
            try {
              const res = await rpc.call('list', { conversationId: cid });
              if (destroyed || reqId !== syncSeq) return;
              const list = Array.isArray(res?.annotations) ? res.annotations : [];
              setAnnotationsForConv(cid, list, res);
              const pInfo = visiblePanes.find((p) => p.conversationId === cid);
              const freshTitle = pInfo ? pInfo.title || getConversationTitleForRoot(pInfo.convEl, cid) : '';
              const needsProjHeal = Boolean(
                pInfo?.projectId &&
                  (!res?.projectId ||
                    (pInfo.projectName &&
                      !isUuidLike(pInfo.projectName) &&
                      (!res?.projectName || isUuidLike(res.projectName))))
              );
              const needsTitleHeal = Boolean(
                freshTitle &&
                  (!res?.conversationTitle ||
                    (res.conversationTitle !== freshTitle && /\n|\s[⌘⌃]\d+$/.test(res.conversationTitle)))
              );
              if (list.length > 0 && (needsProjHeal || needsTitleHeal)) {
                rpc
                  .call('syncMeta', {
                    conversationId: cid,
                    conversationTitle: freshTitle,
                    projectId: pInfo?.projectId || '',
                    projectName: pInfo?.projectName || '',
                  })
                  .catch(() => {});
              }
            } catch {
              if (!convAnnotationsById.has(cid)) convAnnotationsById.set(cid, []);
            }
          })
        );
        if (destroyed || reqId !== syncSeq) return;
      }

      annotations = getAnnotationsForConv(currentConvId);
      renderFab();
      reanchorAll(true);
      await refreshOpenViews();
    }

    function observeConversationDom() {
      if (typeof MutationObserver !== 'function') return;
      const liveSet = new Set(visiblePanes.map((p) => p.convEl).filter(Boolean));
      for (const [node, obs] of paneObservers.entries()) {
        if (!liveSet.has(node)) {
          try {
            obs.disconnect();
          } catch {}
          paneObservers.delete(node);
        }
      }
      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        if (!conv || paneObservers.has(conv)) continue;
        const obs = new MutationObserver((mutations) => {
          const hasAnyAnns = visiblePanes.some((p) => getAnnotationsForConv(p.conversationId).length > 0);
          if (!hasAnyAnns && !pendingJump) return;
          let hasExternal = false;
          for (let i = 0; i < mutations.length; i++) {
            if (!isInsideOwnUi(mutations[i].target)) {
              hasExternal = true;
              break;
            }
          }
          if (!hasExternal) return;
          const now = Date.now();
          const burst = now - lastMutationTs < 140;
          lastMutationTs = now;
          scheduleReanchor(burst ? 420 : 180);
        });
        obs.observe(conv, { childList: true, subtree: true, characterData: true });
        paneObservers.set(conv, obs);
      }

      // Track split-pane divider resizes smoothly without relying only on window resize
      if (typeof ResizeObserver === 'function') {
        if (paneResizeObserver) {
          try {
            paneResizeObserver.disconnect();
          } catch {}
        }
        paneResizeObserver = new ResizeObserver(() => scheduleOverlays(true));
        for (const pane of visiblePanes) {
          if (pane.convEl) paneResizeObserver.observe(pane.convEl);
        }
      }

      // Immediately detect adding/removing horizontal or vertical split panes under [data-split-root]
      // Filter mutations tightly so streaming chat tokens & tooltips inside panes NEVER trigger syncConversation!
      const splitRoot = doc.querySelector('[data-split-root]') || visiblePanes[0]?.paneEl?.parentElement || null;
      if (splitRoot && splitRoot !== observedSplitRoot) {
        if (splitRootObserver) {
          try {
            splitRootObserver.disconnect();
          } catch {}
        }
        observedSplitRoot = splitRoot;
        const isPaneStructuralNode = (node) => {
          if (!node || node.nodeType !== 1) return false;
          const tid = node.getAttribute?.('data-testid');
          if (tid === 'conversation-view' || node.hasAttribute?.('data-tiling-pane')) return true;
          return Boolean(node.querySelector?.('[data-testid="conversation-view"], [data-tiling-pane]'));
        };
        splitRootObserver = new MutationObserver((mutations) => {
          let relevant = false;
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            if (m.type === 'attributes') {
              relevant = true;
              break;
            }
            if (m.type === 'childList') {
              for (let j = 0; j < m.addedNodes.length; j++) {
                if (isPaneStructuralNode(m.addedNodes[j])) {
                  relevant = true;
                  break;
                }
              }
              if (relevant) break;
              for (let j = 0; j < m.removedNodes.length; j++) {
                if (isPaneStructuralNode(m.removedNodes[j])) {
                  relevant = true;
                  break;
                }
              }
              if (relevant) break;
            }
          }
          if (!relevant) return;
          if (splitSyncTimer) clearTimeout(splitSyncTimer);
          splitSyncTimer = setTimeout(() => {
            splitSyncTimer = null;
            syncConversation(false);
          }, 90);
        });
        splitRootObserver.observe(splitRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id', 'data-focused'] });
      }
    }

    function bindEvents() {
      listen(doc, 'mouseup', (ev) => {
        if (hubOpen || isInsideOwnUi(ev.target)) return;
        if (detectNativeSelectionAction(ev)) return;
        if (ev.target?.closest?.(QUOTE_PILL_SEL)) return;
        const pane = findPaneForNode(ev.target);
        if (pane) activatePane(pane);
        const isMultiClick = Number(ev.detail || 0) >= 2;
        if (selectionTimer) clearTimeout(selectionTimer);
        selectionTimer = setTimeout(() => handleSelectionSettled(false, isMultiClick), 55);
      });

      // Dismiss Quick-Mark badge silently when user copies (⌘C) or collapses selection
      listen(doc, 'copy', () => {
        if (toolbarEl) closeToolbar();
      });

      listen(doc, 'selectionchange', () => {
        if (!toolbarEl) return;
        if (pointerOnToolbar || Date.now() < quickActionGuardUntil) return;
        const sel = win.getSelection?.();
        if (!sel || sel.isCollapsed || String(sel.toString() || '').trim().length < 2) {
          if (selectionCloseTimer) clearTimeout(selectionCloseTimer);
          selectionCloseTimer = setTimeout(() => {
            selectionCloseTimer = null;
            if (!toolbarEl || pointerOnToolbar || Date.now() < quickActionGuardUntil) return;
            const cur = win.getSelection?.();
            if (!cur || cur.isCollapsed || String(cur.toString() || '').trim().length < 2) {
              closeToolbar();
            }
          }, 70);
        }
      });

      listen(doc, 'keyup', (ev) => {
        if (hubOpen) return;
        if (ev.key === 'Shift' || ev.key.startsWith('Arrow')) {
          if (selectionTimer) clearTimeout(selectionTimer);
          selectionTimer = setTimeout(() => handleSelectionSettled(true), 60);
        }
      });

      listen(doc, 'focusin', (ev) => {
        if (hubOpen || isInsideOwnUi(ev.target)) return;
        const pane = findPaneForNode(ev.target);
        if (pane) activatePane(pane);
      }, true);

      // Layer 1: Observe native Quote ⌘L & Side Question ⌘E on window capture across pointerdown, mousedown & click
      const onNativeActionEvent = (ev) => {
        const nativeAction = detectNativeSelectionAction(ev);
        if (!nativeAction) return false;
        const cap = captureCurrentSelection() || pendingSelection;
        const snap = cap?.anchor ? { ...cap.anchor } : null;
        scheduleCancelAutoForNativeAction(nativeAction, snap, cap?.conversationId || currentConvId, cap?.convEl || null);
        return true;
      };

      const handleQuickBadgeDown = (ev) => {
        const quickTarget = ev.target?.closest?.('.ag-ann-quick-pin, .ag-ann-quick-mark, .ag-ann-quick-del, .ag-ann-pop-pin');
        if (!quickTarget || (ev.button !== 0 && ev.button !== undefined)) return false;
        quickActionGuardUntil = Date.now() + 450;
        ev.preventDefault();
        ev.stopPropagation();
        if (quickTarget.classList.contains('ag-ann-quick-pin') && typeof quickPinAction === 'function') {
          quickPinAction();
        } else if (quickTarget.classList.contains('ag-ann-quick-mark') && typeof quickMarkAction === 'function') {
          quickMarkAction();
        } else if (quickTarget.classList.contains('ag-ann-quick-del') && typeof quickDelAction === 'function') {
          quickDelAction();
        } else if (quickTarget.classList.contains('ag-ann-pop-pin') && typeof popPinAction === 'function') {
          popPinAction();
        }
        return true;
      };

      listen(win, 'pointerdown', (ev) => {
        // Intercept our floating quick badges at window-capture BEFORE host's 16 capture listeners can collapse selection!
        if (handleQuickBadgeDown(ev)) return;
        if (onNativeActionEvent(ev)) return;
        if (!isInsideOwnUi(ev.target)) {
          const pane = findPaneForNode(ev.target);
          if (pane) activatePane(pane);
        }
      }, true);

      listen(win, 'mousedown', (ev) => {
        if (handleQuickBadgeDown(ev)) return;
        if (onNativeActionEvent(ev)) return;
        if (isInsideOwnUi(ev.target)) return;
        const pane = findPaneForNode(ev.target);
        if (pane) activatePane(pane);
        clearHoverFocus();
        closeToolbar();
        if (popoverEl && !popoverEl.contains(ev.target)) {
          closePopover();
        }
        if (clearMenuOpen) {
          clearMenuOpen = false;
          updateClearMenuDom();
        }
        if (drawerOpen) {
          toggleDrawer(false, { suppressHoverMs: 350 });
        }
      }, true);

      // Capture-phase passive snapshot BEFORE target native Quote onClick runs,
      // so both synchronous AND async native Quote scrolls are accurately detected and NEVER overridden!
      listen(win, 'click', (ev) => {
        if (hubOpen || isInsideOwnUi(ev.target)) return;
        if (onNativeActionEvent(ev)) return;
        const quotePill = findClickedQuotePill(ev.target);
        if (quotePill) {
          handleQuotePillFallbackJump(quotePill);
        }
      }, true);

      function deleteActiveHoverHighlight() {
        if (!activeHoverId) return false;
        const targetCid = activeHoverEntry?.conversationId || currentConvId;
        const targetAnn =
          getAnnotationsForConv(targetCid).find((a) => a.id === activeHoverId) || activeHoverEntry?.annotation;
        if (!targetAnn) return false;
        clearHoverFocus();
        deleteWithUndo(targetAnn, targetCid);
        return true;
      }

      // Window-capture keydown for:
      // 1) Global Option+D (macOS) / Alt+D (Win/Linux) hover delete — works even while cursor is focused inside the composer!
      // 2) Native ⌘L / ⌘E so even stopPropagation() inside host React cannot hide it!
      listen(win, 'keydown', (ev) => {
        if (
          activeHoverId &&
          !hubOpen &&
          !popoverEl &&
          !toolbarEl &&
          ev.altKey &&
          !ev.metaKey &&
          !ev.ctrlKey &&
          !ev.shiftKey &&
          !ev.isComposing &&
          ev.keyCode !== 229 &&
          (ev.code === 'KeyD' || ev.key === '∂' || ev.key.toLowerCase() === 'd')
        ) {
          if (deleteActiveHoverHighlight()) {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
            return;
          }
        }

        if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey) {
          const lk = ev.key.toLowerCase();
          if (lk === 'f') {
            scheduleFabDodgeCheck();
          }
          if (lk === 'l' || lk === 'e') {
            const cap = captureCurrentSelection() || pendingSelection;
            const snap = cap?.anchor ? { ...cap.anchor } : null;
            scheduleCancelAutoForNativeAction(
              lk === 'e' ? 'side' : 'quote',
              snap,
              cap?.conversationId || currentConvId,
              cap?.convEl || null
            );
          }
        } else if (ev.key === 'Escape') {
          scheduleFabDodgeCheck();
        }
      }, true);

      // Instant zero-polling Find-bar detection when host focuses/unfocuses any floating search input
      listen(doc, 'focusin', (ev) => {
        const tgt = ev.target;
        if (!tgt || tgt.tagName !== 'INPUT') return;
        if (tgt.closest?.(`${OWN_UI_SEL}, [data-testid="agent-input-box"], [data-testid="composer-editor"], aside`)) return;
        scheduleFabDodgeCheck();
      }, true);
      listen(doc, 'focusout', (ev) => {
        const tgt = ev.target;
        if (!tgt || tgt.tagName !== 'INPUT') return;
        if (tgt.closest?.(`${OWN_UI_SEL}, [data-testid="agent-input-box"], [data-testid="composer-editor"], aside`)) return;
        scheduleFabDodgeCheck();
      }, true);

      listen(doc, 'click', (ev) => {
        if (activeObstructionEl) scheduleFabDodgeCheck();
        if (hubOpen || isInsideOwnUi(ev.target)) return;
        if (detectNativeSelectionAction(ev)) return;
        if (findClickedQuotePill(ev.target)) return;

        if (Date.now() - lastAutoHighlightTs < 60) return;

        const pane = findPaneForNode(ev.target);
        if (!pane || !pane.convEl || !pane.convEl.contains(ev.target)) return;
        if (ev.target.closest?.(INTERACTIVE_SKIP_SEL)) return;
        const sel = win.getSelection?.();
        if (sel && !sel.isCollapsed && String(sel.toString() || '').trim().length > 0) return;

        const hit = Anchor.hitTestPoint(ev.clientX, ev.clientY, pane.resolvedEntries || []);
        if (hit) {
          activatePane(pane);
          if (ev.altKey && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
            ev.preventDefault();
            ev.stopPropagation();
            clearHoverFocus();
            deleteWithUndo(hit.annotation, pane.conversationId);
            return;
          }
          openExistingPopover(hit.annotation, hit.rect, { conversationId: pane.conversationId, convEl: pane.convEl });
        }
      });

      listen(doc, 'mousemove', (ev) => {
        // Plan B drag bridge unlock: once cursor moves >16px from hover-open anchor, immediately unlock Drawer controls
        if (fabDragBridgeActive && !fabDragState) {
          if (Math.hypot(ev.clientX - fabHoverOriginX, ev.clientY - fabHoverOriginY) > FAB_BRIDGE_UNLOCK_PX) {
            disarmFabDragBridge();
          }
        }
        // Safety net for hover-opened Drawer: collapse smoothly if fast mouse flick moved cursor outside drawer/FAB without firing mouseleave
        if (drawerOpen && drawerHoverMode) {
          const inD = isPointInsideDrawer(ev.clientX, ev.clientY, 4);
          const inF = fabDragBridgeActive && isPointInsideEl(fabEl, ev.clientX, ev.clientY, 4);
          if (inD || inF) {
            pointerInDrawer = inD;
            clearDrawerHoverCloseTimer();
          } else {
            blurDrawerSelectIfFocused();
            if (!isDrawerFormControlFocused()) {
              pointerInDrawer = false;
              pointerInFab = false;
              if (!drawerHoverCloseTimer) scheduleDrawerHoverClose(240);
            }
          }
        }
        // CRITICAL: Never clear quickDelEl while cursor is on/clicking × (even when ev.buttons === 1 during mouse press!)
        if (pointerOnQuickDel || ev.target?.closest?.('.ag-ann-quick-del') || Date.now() < quickDelGuardUntil) return;
        if (hubOpen || popoverEl || toolbarEl || ev.buttons !== 0 || allResolvedEntries.length === 0) {
          if (activeHoverId || hoverTipEl) clearHoverFocus();
          return;
        }
        if (isInsideOwnUi(ev.target)) return;
        const hoveredPane = findPaneForNode(ev.target);
        if (!hoveredPane || !hoveredPane.convEl?.contains(ev.target) || (hoveredPane.resolvedEntries?.length || 0) === 0) {
          if (activeHoverId && !quickDelAutoTimer) scheduleClearHoverFocus(200);
          else if (hoverTipEl) closeHoverTip();
          return;
        }
        lastMouseX = ev.clientX;
        lastMouseY = ev.clientY;

        // Fast hover highlight emphasis + outer top-right × button (50ms throttle using latest pointer coords)
        if (!hoverMoveTimer) {
          hoverMoveTimer = setTimeout(() => {
            hoverMoveTimer = null;
            if (hubOpen || popoverEl || toolbarEl || pointerOnQuickDel || Date.now() < quickDelGuardUntil) return;
            const pane = findPaneForPoint(lastMouseX, lastMouseY) || hoveredPane;
            const paneEntries = pane?.resolvedEntries || [];
            if (paneEntries.length === 0) {
              if (activeHoverId && !pointerOnQuickDel) scheduleClearHoverFocus(180);
              return;
            }
            const hit = Anchor.hitTestPoint(lastMouseX, lastMouseY, paneEntries);
            if (hit) {
              setHoverFocus(hit.annotation, hit.rect, {
                conversationId: pane?.conversationId || hit.conversationId,
                convEl: pane?.convEl || hit.convEl,
              });
            } else if (activeHoverId && !pointerOnQuickDel) {
              const qRect = quickDelEl?.getBoundingClientRect?.();
              const nearBtn = qRect && Math.hypot(lastMouseX - (qRect.left + 13), lastMouseY - (qRect.top + 13)) <= 46;
              if (!nearBtn) scheduleClearHoverFocus(220);
            }
          }, 50);
        }

        // Comment preview tooltip after gentle 280ms hover dwell (only when pane actually has comments!)
        if (hoveredPane.resolvedEntries.some((it) => (it.annotation.comments?.length || 0) > 0)) {
          if (hoverTimer) clearTimeout(hoverTimer);
          hoverTimer = setTimeout(() => {
            hoverTimer = null;
            if (hubOpen || popoverEl || toolbarEl) return;
            const pane = findPaneForPoint(lastMouseX, lastMouseY) || hoveredPane;
            const hit = Anchor.hitTestPoint(lastMouseX, lastMouseY, pane?.resolvedEntries || []);
            if (hit && hit.annotation.comments?.length > 0) {
              showHoverTip(hit.annotation, hit.rect);
            } else if (hoverTipEl) {
              closeHoverTip();
            }
          }, 280);
        }
      }, { passive: true });

      listen(doc.documentElement, 'mouseleave', () => {
        pointerInFab = false;
        pointerInDrawer = false;
        clearDrawerHoverOpenTimer();
        if (drawerOpen && drawerHoverMode && !isDrawerFormControlFocused()) {
          scheduleDrawerHoverClose(240);
        }
      });

      listen(win, 'blur', () => {
        pointerInFab = false;
        pointerInDrawer = false;
        clearDrawerHoverOpenTimer();
        if (drawerOpen && drawerHoverMode && !isDrawerFormControlFocused()) {
          scheduleDrawerHoverClose(180);
        }
      });

      listen(doc, 'keydown', (ev) => {
        if (ev.key === 'Escape') {
          if (cancelActiveJump(true)) return;
          if (clearMenuOpen) {
            clearMenuOpen = false;
            updateClearMenuDom();
            return;
          }
          if (hubOpen) {
            closeWideHub();
            return;
          }
          if (popoverEl) {
            closePopover();
            return;
          }
          if (toolbarEl) {
            closeToolbar();
            return;
          }
          if (drawerOpen) toggleDrawer(false, { suppressHoverMs: 550 });
          return;
        }

        if (toolbarEl && pendingSelection && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !isEditableTarget(ev.target)) {
          const k = ev.key.toLowerCase();
          const colorHit = COLORS.find((c) => c.key === k);
          if (colorHit) {
            ev.preventDefault();
            createFromPending(colorHit.id, '');
            return;
          }
          if (k === 'c') {
            ev.preventDefault();
            const saved = pendingSelection;
            closeToolbar();
            openNewCommentPopover(saved);
            return;
          }
          if (k === 'p') {
            ev.preventDefault();
            const saved = pendingSelection;
            pinRangeToDesktop({
              range: saved.range,
              convEl: saved.convEl,
              exact: saved.anchor?.exact || '',
              color: settings.defaultColor,
            });
            return;
          }
        }

        // Instant keyboard delete (D / Backspace / Delete) while hovering a highlight in ANY pane or right after auto-highlighting!
        if (
          activeHoverId &&
          !hubOpen &&
          !popoverEl &&
          !toolbarEl &&
          !ev.metaKey &&
          !ev.ctrlKey &&
          !ev.altKey &&
          !isEditableTarget(ev.target)
        ) {
          const k = ev.key.toLowerCase();
          if (k === 'd' || ev.key === 'Backspace' || ev.key === 'Delete') {
            if (deleteActiveHoverHighlight()) {
              ev.preventDefault();
              return;
            }
          }
        }

        if (ev.altKey && ev.shiftKey && (ev.code === 'KeyM' || ev.key.toLowerCase() === 'm')) {
          ev.preventDefault();
          toggleDrawer();
          return;
        }
        if (ev.altKey && ev.shiftKey && (ev.code === 'KeyO' || ev.key.toLowerCase() === 'o')) {
          ev.preventDefault();
          if (hubOpen) closeWideHub();
          else openWideHub();
          return;
        }
        if (ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code === 'KeyH') {
          const cap = captureCurrentSelection();
          if (cap) {
            ev.preventDefault();
            pendingSelection = cap;
            createFromPending(settings.defaultColor, '');
          }
          return;
        }
        if (ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code === 'KeyC') {
          const cap = captureCurrentSelection();
          if (cap) {
            ev.preventDefault();
            closeToolbar();
            openNewCommentPopover(cap);
          }
        }
      });

      listen(doc, 'scroll', () => {
        const guarded = Date.now() < quickActionGuardUntil;
        if (toolbarEl && !pointerOnToolbar && !guarded) closeToolbar();
        if ((activeHoverId || hoverTipEl) && !pointerOnQuickDel && !guarded) clearHoverFocus();
        if (hasVisualOverlaysToDraw()) scheduleOverlays(false);
      }, { capture: true, passive: true });

      listen(win, 'resize', () => {
        if (toolbarEl) positionToolbar();
        if (hoverTipEl) closeHoverTip();
        if (drawerEl) positionDrawer();
        if (activeHoverId && quickDelEl) {
          const entry = activeHoverEntry || allResolvedEntries.find((e) => e.annotation.id === activeHoverId);
          const rect = entry ? pickFirstLineRect(entry.range) : null;
          if (rect) {
            const pos = clampPosition(rect.right + 4, rect.top - 12, 26, 26);
            quickDelEl.style.left = `${pos.left}px`;
            quickDelEl.style.top = `${pos.top}px`;
          }
        }
        scheduleOverlays(true);
      });

      listen(win, 'popstate', () => {
        setTimeout(() => syncConversation(false), 120);
      });

      if (typeof MutationObserver === 'function') {
        themeObserver = new MutationObserver(() => syncTheme());
        themeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
        themeObserver.observe(doc.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
      }

      convPollTimer = setInterval(() => {
        syncConversation(false);
      }, 2500);
    }

    function onExternalState(convId, state) {
      if (destroyed) return;
      if (convId && state) {
        const list = Array.isArray(state.annotations) ? state.annotations : [];
        setAnnotationsForConv(convId, list, state);
        if (isConvMounted(convId)) {
          reanchorAll(true);
          renderFab();
        }
      }
      refreshOpenViews().catch(() => {});
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      closeWideHub();
      clearHoverFocus();
      closeToolbar();
      closePopover();
      while (inPagePins.length) {
        try { inPagePins.pop()?.remove?.(); } catch {}
      }
      clearDrawerHoverTimers();
      clearPendingJump();
      clearCrossConvSyncTimers();
      if (drawerEl) drawerEl.remove();
      if (toastEl) toastEl.remove();
      if (paintLayerEl) paintLayerEl.remove();
      if (marginLayerEl) marginLayerEl.remove();
      if (portalEl) portalEl.remove();
      if (styleEl) styleEl.remove();
      clearHighlightBuckets();
      for (const obs of paneObservers.values()) {
        try {
          obs.disconnect();
        } catch {}
      }
      paneObservers.clear();
      if (paneResizeObserver) paneResizeObserver.disconnect();
      if (splitRootObserver) splitRootObserver.disconnect();
      if (splitSyncTimer) clearTimeout(splitSyncTimer);
      if (themeObserver) themeObserver.disconnect();
      setActiveObstruction(null);
      clearDockPreview();
      if (fabGlideTimer) clearTimeout(fabGlideTimer);
      while (fabDodgeTimers.length) clearTimeout(fabDodgeTimers.pop());
      stopAutoCancelDomWatch();
      if (convPollTimer) clearInterval(convPollTimer);
      if (reanchorTimer) clearTimeout(reanchorTimer);
      if (selectionTimer) clearTimeout(selectionTimer);
      if (selectionCloseTimer) clearTimeout(selectionCloseTimer);
      if (hoverTimer) clearTimeout(hoverTimer);
      if (hoverMoveTimer) clearTimeout(hoverMoveTimer);
      if (hoverLeaveTimer) clearTimeout(hoverLeaveTimer);
      if (quickDelAutoTimer) clearTimeout(quickDelAutoTimer);
      if (flashTimer) clearTimeout(flashTimer);
      if (toastTimer) clearTimeout(toastTimer);
      if (rafOverlayId) win.cancelAnimationFrame?.(rafOverlayId);
      rpc.dispose?.();
      convAnnotationsById.clear();
      convMetaById.clear();
      collapsedGroups.clear();
      pendingMirrorKeys.clear();
      visiblePanes = [];
      resolvedEntries = [];
      allResolvedEntries = [];
      while (cleanups.length) {
        try {
          cleanups.pop()();
        } catch {}
      }
    }

    mountBaseDom();
    bindEvents();
    hydratePersistedSettings();
    syncConversation(true);

    return {
      version: BOOT.version || '2.7.4',
      destroy,
      syncConversation,
      reanchorAll,
      toggleDrawer,
      openWideHub,
      closeWideHub,
      updateSettings,
      insertQuoteItemsIntoComposer,
      getState: () => ({
        conversationId: currentConvId,
        projectId: currentProjectId,
        projectName: currentProjectName,
        visiblePaneCount: visiblePanes.length,
        visibleConversationIds: visiblePanes.map((p) => p.conversationId),
        cachedConvCount: convAnnotationsById.size,
        count: annotations.length,
        resolvedCount: resolvedEntries.length,
        allResolvedCount: allResolvedEntries.length,
        reanchorRuns,
        drawerOpen,
        drawerHoverMode,
        drawerSettingsOpen,
        fabDock: normalizeFabDock(settings.fabDock),
        fabDragBridgeActive,
        fabDodging,
        archiveFoldOpen,
        hubOpen,
        activeScope,
        activeKind,
        activeHoverId,
        lastCancelReason,
        lastPinDebug,
        language: langCode(),
        settings: { ...settings },
      }),
      _onRpcResponse: rpc.onResponse,
      _onExternalState: onExternalState,
    };
  }

  const runtime = createAnnotatorRuntime();
  G.__agChatAnnotator = runtime;
  if (win && win !== G) win.__agChatAnnotator = runtime;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
