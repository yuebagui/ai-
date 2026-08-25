const keywords = ["调整节奏", "温柔推进", "清理旧事", "贵人靠近", "边界感", "稳住内心", "主动表达"];
const colors = ["松石绿", "月白", "胭脂红", "琥珀金", "墨蓝", "竹青", "暖灰"];
const focusOptions = ["感情", "事业", "财务", "学业", "人际", "自我成长"];
const relations = ["暧昧", "恋人", "前任", "朋友", "同事", "家人"];
const birthTimes = ["出生时间：不知道", "子时 23:00-01:00", "丑时 01:00-03:00", "寅时 03:00-05:00", "卯时 05:00-07:00", "辰时 07:00-09:00", "巳时 09:00-11:00", "午时 11:00-13:00", "未时 13:00-15:00", "申时 15:00-17:00", "酉时 17:00-19:00", "戌时 19:00-21:00", "亥时 21:00-23:00"];
const tarotDeck = [
  { name: "星星", image: "/assets/tarot/star.jpg", meaning: "希望、修复、慢慢看见答案", score: 2, upright: "有希望，但需要时间恢复和验证", reversed: "希望感变弱，容易把期待投到不够确定的人或事上" },
  { name: "女祭司", image: "/assets/tarot/priestess.jpg", meaning: "直觉、秘密、保持观察", score: 0, upright: "信息还没完全公开，适合观察，不适合逼问", reversed: "有隐瞒、误判或自己想太多的可能" },
  { name: "节制", image: "/assets/tarot/temperance.jpg", meaning: "磨合、平衡、不要急", score: 1, upright: "可以慢慢磨合，靠沟通和节奏调整推进", reversed: "节奏不合，双方都不太愿意迁就" },
  { name: "恋人", image: "/assets/tarot/lovers.jpg", meaning: "选择、吸引、关系课题", score: 2, upright: "有吸引和选择机会，但需要明确立场", reversed: "选择摇摆，关系或合作容易卡在不确定里" },
  { name: "太阳", image: "/assets/tarot/sun.jpg", meaning: "清晰、显化、正向能量", score: 3, upright: "结果偏正向，事情有机会明朗和推进", reversed: "不是没机会，但热度不足，结果会打折" },
  { name: "隐士", image: "/assets/tarot/hermit.jpg", meaning: "独处、复盘、向内寻找", score: -1, upright: "需要冷静和独处，不宜急着推进", reversed: "过度封闭或逃避，让事情停滞" },
  { name: "命运之轮", image: "/assets/tarot/wheel.jpg", meaning: "转折、机会、周期变化", score: 1, upright: "会有变化和转机，但节奏不完全由你控制", reversed: "短期反复较多，容易遇到计划外阻力" },
  { name: "力量", image: "/assets/tarot/strength.jpg", meaning: "耐心、勇气、柔软的控制感", score: 2, upright: "靠耐心和稳定行动能把局面拉回来", reversed: "内耗或控制欲会拖累结果，需要先稳住自己" }
];
const tarotRoles = ["现状", "阻碍", "建议"];
const aiTarotEndpoint = "https://lingxi-fortune.yuebagui.chatgpt.site/api/tarot-reading";

function daySeed(profile) {
  const now = new Date();
  const base = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${profile.birthDate || "guest"}`;
  return Array.from(base).reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function archetype(profile) {
  if (!profile.birthDate) return "月光观察者";
  const month = Number(profile.birthDate.split("-")[1]);
  if ([3, 4, 5].includes(month)) return "春木生发型";
  if ([6, 7, 8].includes(month)) return "盛夏行动型";
  if ([9, 10, 11].includes(month)) return "秋金判断型";
  return "冬水沉思型";
}

function buildProfileReportText(profile) {
  const type = archetype(profile);
  const name = profile.nickname || "你";
  return {
    title: `${name}的关键词：${type}`,
    content: [
      `性格底色：${name}属于${type}，直觉敏锐，遇到重要关系和选择时，会先在心里反复推演。你的优势不是立刻冲出去，而是能从细节里判断局势。`,
      "情感模式：你在关系里重视稳定回应。若对方忽冷忽热，你容易反复确认对方怎么想，这会放大消耗。更适合你的关系，是有明确表达、节奏稳定、行动持续的人。",
      "事业优势：你适合做需要判断、审美、沟通或长期积累的事情。近期不宜一次推翻所有计划，先从一个可见成果开始，会比等待完美时机更有帮助。",
      `近期提醒：围绕${profile.focus}的问题，答案不会只来自外部信号。你需要把“我真正想要什么”和“我害怕失去什么”分开看。接下来三天，给自己设置一个能完成的小行动；遇到含糊的人或事，先看行动稳定性。`
    ].join("\n\n")
  };
}

function buildChatReply(question, profile, daily) {
  const focus = profile.focus || "你最在意的方向";
  const type = archetype(profile);
  const lower = question.toLowerCase();
  let topic = "这件事";
  if (/感情|关系|复合|喜欢|恋爱|他|她|ta/i.test(question)) topic = "这段关系";
  if (/工作|事业|离职|跳槽|offer|面试|项目/i.test(question)) topic = "事业选择";
  if (/财|钱|收入|支出|投资/i.test(question)) topic = "财务状态";
  if (lower.includes("死") || /生病|投资/.test(question)) {
    return "这个问题更适合交给现实里的专业支持来判断。我可以陪你整理情绪和决策思路，但不会对健康、生命或投资结果做断言。先把能确认的信息列出来，再找可信任的人一起看。";
  }
  return [
    `我听见你真正想确认的是“${topic}接下来有没有更清晰的方向”。结合你的${type}特质，你容易在不确定时反复寻找信号，但答案更适合从行动稳定性里看。`,
    `从${focus}角度看，近期关键词是“${daily.keyword}”。这不是让你等待外界给答案，而是提醒你先做一个小验证：看对方或环境是否愿意给出明确回应、具体时间和持续行动。`,
    "建议你接下来三天做一件事：把最想确认的问题用一句话表达出来。若对方回避、拖延或只给情绪价值，你就先把重心收回自己。"
  ].join("\n\n");
}

function normalizeAiTarotText(value) {
  if (!value) return "";
  return String(value)
    .replace(/#+\s*/g, "")
    .replace(/^\s*大师解读[:：]\s*/g, "")
    .trim();
}

Page({
  data: {
    active: "home",
    maxDate: "2026-12-31",
    todayLabel: "",
    daily: {},
    profile: { nickname: "", birthDate: "", birthTime: birthTimes[0], focus: "感情" },
    focusOptions,
    focusIndex: 0,
    birthTimes,
    birthTimeIndex: 0,
    profileReport: null,
    chat: [],
    chatInput: "",
    tarotQuestion: "",
    tarotStatus: "默念问题，点击后洗牌并抽出三张牌。",
    tarotButton: "洗牌并抽三张",
    tarotSlots: [0, 1, 2],
    isShuffling: false,
    tarotRevealed: false,
    tarotResult: [],
    tarotSummary: null,
    match: { targetName: "", targetBirth: "", relation: "暧昧" },
    relations,
    relationIndex: 0,
    matchReport: null,
    history: []
  },

  onLoad() {
    const profile = wx.getStorageSync("profile") || this.data.profile;
    const history = wx.getStorageSync("history") || [];
    const chat = wx.getStorageSync("chat") || [{ role: "ai", content: "我是心向日签。你可以问感情、事业、财务或最近的状态，我会给你偏陪伴和自我觉察向的分析。" }];
    this.setData({ profile, history, chat });
    this.renderDaily();
  },

  renderDaily() {
    const seed = daySeed(this.data.profile);
    const focus = this.data.profile.focus;
    const summary = {
      感情: "今天适合把期待说清楚，但不必用试探换安全感。",
      事业: "今天适合推进具体任务，先完成一个小闭环再谈更大计划。",
      财务: "今天适合复盘支出和资源，不适合因为情绪做决定。",
      学业: "今天适合回到基础，越是焦虑越要拆小目标。",
      人际: "今天适合筛掉消耗你的对话，把精力留给真正在意的人。",
      自我成长: "今天适合整理心绪，给自己一个清晰但不苛刻的安排。"
    }[focus] || "今天适合把复杂的心事拆开来看，先处理能落地的部分。";
    this.setData({
      todayLabel: new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" }),
      daily: {
        keyword: keywords[seed % keywords.length],
        summary,
        score: 68 + ((seed + 11) % 25),
        love: 68 + ((seed + 22) % 25),
        work: 68 + ((seed + 33) % 25),
        wealth: 68 + ((seed + 44) % 25),
        energy: 68 + ((seed + 55) % 25),
        do: `整理计划、真诚沟通、使用${colors[(seed + 1) % colors.length]}系小物`,
        dont: "冲动承诺、反复试探、把短暂情绪当成最终答案"
      }
    });
  },

  switchTab(event) {
    this.setData({ active: event.currentTarget.dataset.target });
  },
  goHome() {
    this.setData({ active: "home" });
  },
  updateProfile(event) {
    this.setData({ [`profile.${event.currentTarget.dataset.field}`]: event.detail.value });
  },
  changeBirthDate(event) {
    this.setData({ "profile.birthDate": event.detail.value });
  },
  changeBirthTime(event) {
    const index = Number(event.detail.value);
    this.setData({ birthTimeIndex: index, "profile.birthTime": birthTimes[index] });
  },
  changeFocus(event) {
    const index = Number(event.detail.value);
    this.setData({ focusIndex: index, "profile.focus": focusOptions[index] });
  },
  generateProfile() {
    if (!this.data.profile.birthDate) {
      wx.showToast({ title: "请选择生日", icon: "none" });
      return;
    }
    const report = buildProfileReportText(this.data.profile);
    wx.setStorageSync("profile", this.data.profile);
    this.setData({ profileReport: report });
    this.renderDaily();
  },
  resetProfile() {
    const profile = { nickname: "", birthDate: "", birthTime: birthTimes[0], focus: "感情" };
    wx.setStorageSync("profile", profile);
    this.setData({ profile, profileReport: null, birthTimeIndex: 0, focusIndex: 0 });
    this.renderDaily();
  },
  saveHistory(type, title, content) {
    const history = [{ id: Date.now(), type, title, content, createdAt: new Date().toLocaleString("zh-CN") }, ...this.data.history].slice(0, 30);
    wx.setStorageSync("history", history);
    this.setData({ history });
    wx.showToast({ title: "已保存", icon: "success" });
  },
  saveDaily() {
    this.saveHistory("今日心向", this.data.daily.keyword, this.data.daily.summary);
  },
  saveProfile() {
    if (this.data.profileReport) this.saveHistory("自我小记", this.data.profileReport.title, this.data.profileReport.content);
  },
  askDaily() {
    this.setData({ active: "chat", chatInput: "请帮我详细解读一下今日心向。" });
  },
  usePrompt(event) {
    this.setData({ chatInput: event.currentTarget.dataset.prompt });
  },
  updateChatInput(event) {
    this.setData({ chatInput: event.detail.value });
  },
  sendChat() {
    const question = this.data.chatInput.trim();
    if (!question) return;
    const reply = buildChatReply(question, this.data.profile, this.data.daily);
    const chat = [...this.data.chat, { role: "user", content: question }, { role: "ai", content: reply }];
    wx.setStorageSync("chat", chat);
    this.setData({ chat, chatInput: "" });
    this.saveHistory("AI 咨询", question, reply);
  },
  clearChat() {
    wx.removeStorageSync("chat");
    this.setData({ chat: [{ role: "ai", content: "我是心向日签。你可以问感情、事业、财务或最近的状态，我会给你偏陪伴和自我觉察向的分析，也会尽量把建议落到现实行动上。" }] });
  },
  updateTarotQuestion(event) {
    this.setData({ tarotQuestion: event.detail.value });
  },
  drawTarot() {
    const question = this.data.tarotQuestion || "我现在最需要看见什么？";
    const seed = Date.now() + question.length * 17;
    this.setData({ isShuffling: true, tarotRevealed: false, tarotResult: [], tarotSummary: null, tarotButton: "正在洗牌...", tarotStatus: "请在心里把问题说完整，牌阵正在成形。" });
    setTimeout(() => {
      const picked = [...tarotDeck]
        .sort((a, b) => ((seed + a.name.charCodeAt(0)) % 13) - ((seed + b.name.charCodeAt(0)) % 13))
        .slice(0, 3)
        .map((card, index) => ({
          ...card,
          role: tarotRoles[index],
          reversed: (seed + index) % 2 === 0
        }));
      this.setData({ tarotStatus: "三张牌已经落位，AI 正在综合解读。" });
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        this.setData({ tarotStatus: `牌已经落位，AI 正在解读中，已等待 ${seconds} 秒。` });
      }, 1000);
      this.requestAiTarotReading(question, picked)
        .then((reading) => {
          clearInterval(timer);
          const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          this.setData({ isShuffling: false, tarotRevealed: true, tarotResult: picked, tarotSummary: { reading }, tarotButton: "重新洗牌", tarotStatus: `三张牌已经落位，大模型用时 ${seconds} 秒完成解读。` });
        })
        .catch((error) => {
          clearInterval(timer);
          const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          const message = (error && error.message) || "大模型连接失败";
          this.setData({ isShuffling: false, tarotRevealed: true, tarotResult: picked, tarotSummary: { reading: `大模型暂时没有返回结果，本次等待 ${seconds} 秒后失败。错误信息：${message}` }, tarotButton: "重新洗牌", tarotStatus: `大模型请求失败，用时 ${seconds} 秒。` });
        });
    }, 1100);
  },
  requestAiTarotReading(question, cards) {
    return new Promise((resolve, reject) => {
      wx.request({
        url: aiTarotEndpoint,
        method: "POST",
        header: { "content-type": "application/json" },
        data: {
          question,
          spread: cards.map((card) => ({
            role: card.role,
            name: card.name,
            direction: card.reversed ? "逆位" : "正位",
            keyword: card.meaning
          }))
        },
        success: (res) => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const error = res.data || {};
            reject(new Error(error.detail || error.error || `AI tarot request failed: ${res.statusCode}`));
            return;
          }
          const reading = normalizeAiTarotText(res.data && res.data.reading);
          if (!reading) {
            reject(new Error("大模型没有返回有效解读"));
            return;
          }
          resolve(reading);
        },
        fail: reject
      });
    });
  },
  saveTarot() {
    if (!this.data.tarotResult.length) return;
    const summary = this.data.tarotSummary;
    this.saveHistory("三张心向卡", this.data.tarotResult.map((item) => item.name).join(" · "), summary.reading);
  },
  updateMatch(event) {
    this.setData({ [`match.${event.currentTarget.dataset.field}`]: event.detail.value });
  },
  changeTargetBirth(event) {
    this.setData({ "match.targetBirth": event.detail.value });
  },
  changeRelation(event) {
    const index = Number(event.detail.value);
    this.setData({ relationIndex: index, "match.relation": relations[index] });
  },
  generateMatch() {
    if (!this.data.match.targetBirth) {
      wx.showToast({ title: "请选择生日", icon: "none" });
      return;
    }
    const name = this.data.match.targetName || "TA";
    const seed = this.data.match.targetBirth.replace(/-/g, "").split("").reduce((sum, num) => sum + Number(num), 0) + daySeed(this.data.profile);
    const score = 62 + (seed % 31);
    const report = {
      title: `你和${name}的关系温度：${score}`,
      content: `你们之间容易被彼此的不同点吸引，初期会有新鲜感，也容易因为表达节奏不同而产生误会。${this.data.match.relation}关系里最关键的是明确边界。先看三件事：是否主动沟通、是否兑现承诺、是否愿意一起解决问题。`
    };
    this.setData({ matchReport: report });
  },
  saveMatch() {
    if (this.data.matchReport) this.saveHistory("关系小记", this.data.matchReport.title, this.data.matchReport.content);
  },
  clearHistory() {
    wx.removeStorageSync("history");
    this.setData({ history: [] });
  }
});
